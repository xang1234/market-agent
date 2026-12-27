import type {
  BarsRequest,
  MarketDataAdapter,
  MarketDataOutcome,
  NormalizedBar,
  NormalizedBars,
  NormalizedQuote,
  QuoteRequest,
} from "../adapter.ts";
import { available, unavailable, type AvailabilityReason } from "../availability.ts";
import { assertBarRange, normalizedBars, type AdjustmentBasis, type BarInterval } from "../bar.ts";
import { DELAY_CLASSES, normalizedQuote, type DelayClass, type SessionState } from "../quote.ts";
import { zonedDateStartUtcIso } from "../range-canonicalization.ts";
import type { ListingSplit } from "../split-repository.ts";
import { assertListingRef, type ListingSubjectRef, type UUID } from "../subject-ref.ts";
import { assertFinitePositive, assertOneOf } from "../validators.ts";
import { dailyBarSessionDate } from "../ytd-window.ts";
import { errorMessageOr } from "../../../shared/src/http.ts";

export type PolygonListingContext = {
  ticker: string;
  mic: string;
  currency: string;
  timezone?: string;
};

export type PolygonFetcher = (path: string) => Promise<unknown>;

export type PolygonHttpFetcherOptions = {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  /** Retries on HTTP 429 before throwing PolygonFetchError (default 3). */
  maxRetries429?: number;
  /** Base backoff in ms when a 429 response has no Retry-After header (default 400). */
  retryDelayMs?: number;
  /** Minimum spacing in ms between outbound requests on this fetcher (default 0). */
  minIntervalMs?: number;
  /** Abandons an attempt, body included, after this many ms (default 15 000; undici's own is 300 s). */
  timeoutMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

export type PolygonAdapterDeps = {
  sourceId: UUID;
  delayClass: DelayClass;
  fetcher: PolygonFetcher;
  resolveListing: (listing: ListingSubjectRef) => Promise<PolygonListingContext>;
  // Optional clock for the `as_of` timestamp on unavailable envelopes; defaults
  // to wall-clock time. Tests inject a fixed clock for deterministic outputs.
  clock?: () => Date;
};

// Fetcher implementations should throw a PolygonFetchError when an HTTP-layer
// failure occurs so the adapter can classify the outcome by status code rather
// than guessing from a generic Error message.
export class PolygonFetchError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "PolygonFetchError";
    this.status = status;
  }
}

type PolygonSnapshotPayload = {
  status?: string;
  ticker?: {
    lastTrade?: {
      p?: number;
      t?: number; // nanoseconds since epoch
    };
    day?: {
      c?: number;
    };
    prevDay?: {
      c?: number;
    };
    market_status?: string;
    updated?: number;
  };
};

type PolygonAggsPayload = {
  results?: Array<{
    t?: number;
    o?: number;
    h?: number;
    l?: number;
    c?: number;
    v?: number;
  }>;
  resultsCount?: number;
  adjusted?: boolean;
  next_url?: string;
};

type PolygonSplitsPayload = {
  status?: unknown;
  results?: unknown;
  next_url?: unknown;
};

const INTERVAL_TO_POLYGON: Record<BarInterval, { multiplier: number; timespan: string }> = {
  "1m": { multiplier: 1, timespan: "minute" },
  "5m": { multiplier: 5, timespan: "minute" },
  "15m": { multiplier: 15, timespan: "minute" },
  "1h": { multiplier: 1, timespan: "hour" },
  "1d": { multiplier: 1, timespan: "day" },
};

const DEFAULT_POLYGON_BASE_URL = "https://api.polygon.io";

export function createPolygonHttpFetcher(options: PolygonHttpFetcherOptions): PolygonFetcher {
  const request = polygonRequester(options);
  return async (path: string): Promise<unknown> => (await request(path)).json();
}

/** A response's exact bytes, and when the last of them arrived. */
export type PolygonCapture = Readonly<{ body: Uint8Array; completed_at: string }>;

export type PolygonCaptureFetcher = (path: string) => Promise<PolygonCapture>;

// For evidence (#444): the caller hashes and parses the bytes losslessly.
export function createPolygonCaptureFetcher(options: PolygonHttpFetcherOptions & { clock?: () => Date }): PolygonCaptureFetcher {
  const request = polygonRequester(options);
  const clock = options.clock ?? (() => new Date());
  return async (path: string): Promise<PolygonCapture> => {
    const body = new Uint8Array(await (await request(path)).arrayBuffer());
    // Taken after the whole body has arrived: the fetch proves its content
    // was public by this instant, never by an earlier one.
    return { body, completed_at: clock().toISOString() };
  };
}

const DEFAULT_MAX_RETRIES_429 = 3;
const DEFAULT_RETRY_DELAY_MS = 400;
const MAX_RETRY_DELAY_MS = 10_000;
const DEFAULT_TIMEOUT_MS = 15_000;

function parseRetryAfterMs(header: string | null, fallbackMs: number, nowMs: number): number {
  if (!header) return fallbackMs;
  const trimmed = header.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(Math.max(Math.round(seconds * 1000), fallbackMs), MAX_RETRY_DELAY_MS);
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs) && dateMs > nowMs) {
    return Math.min(Math.max(dateMs - nowMs, fallbackMs), MAX_RETRY_DELAY_MS);
  }
  return fallbackMs;
}

function polygonRequester(options: PolygonHttpFetcherOptions): (path: string) => Promise<Response> {
  const apiKey = options.apiKey.trim();
  const baseUrl = options.baseUrl ?? DEFAULT_POLYGON_BASE_URL;
  const fetchImpl = options.fetchImpl ?? fetch;
  const maxRetries429 = Math.max(0, options.maxRetries429 ?? DEFAULT_MAX_RETRIES_429);
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS);
  const minIntervalMs = Math.max(0, options.minIntervalMs ?? 0);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let gate: Promise<void> = Promise.resolve();
  let lastRequestAt = -Infinity;
  const acquirePace = async (): Promise<void> => {
    if (minIntervalMs <= 0) return;
    let release!: () => void;
    const next = new Promise<void>((resolve) => { release = resolve; });
    const prev = gate;
    gate = next;
    await prev;
    try {
      const waitMs = lastRequestAt + minIntervalMs - now();
      if (waitMs > 0) await sleep(waitMs);
      lastRequestAt = now();
    } finally {
      release();
    }
  };

  return async (path: string): Promise<Response> => {
    const url = new URL(path, baseUrl);
    if (!url.searchParams.has("apiKey")) {
      url.searchParams.set("apiKey", apiKey);
    }
    for (let attempt = 0; ; attempt += 1) {
      await acquirePace();
      // A timeout rejects with a TimeoutError, which callers read as a
      // retryable provider_error, never as a response.
      const response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (response.ok) return response;
      if (response.status === 429 && attempt < maxRetries429) {
        void response.body?.cancel();
        const backoff = Math.min(retryDelayMs * (2 ** attempt), MAX_RETRY_DELAY_MS);
        const delayMs = parseRetryAfterMs(response.headers.get("retry-after"), backoff, now());
        await sleep(delayMs);
        continue;
      }
      throw new PolygonFetchError(response.status, `polygon: HTTP ${response.status}`);
    }
  };
}

export function createPolygonAdapter(deps: PolygonAdapterDeps): MarketDataAdapter {
  assertOneOf(deps.delayClass, DELAY_CLASSES, "polygon.delayClass");
  const clock = deps.clock ?? (() => new Date());

  const wrapUnavailable = (
    listing: ListingSubjectRef,
    err: unknown,
  ): MarketDataOutcome<never> => {
    const classified = classifyError(err);
    return unavailable({
      reason: classified.reason,
      listing,
      source_id: deps.sourceId,
      as_of: clock().toISOString(),
      retryable: classified.retryable,
      detail: classified.detail,
    });
  };

  return {
    providerName: "polygon",
    sourceId: deps.sourceId,

    async getQuote(request: QuoteRequest): Promise<MarketDataOutcome<NormalizedQuote>> {
      assertListingRef(request.listing, "getQuote.request.listing");

      try {
        const ctx = await resolveListing(deps, request.listing);
        try {
          return await getSnapshotQuote(deps, request, ctx);
        } catch (err) {
          if (!shouldTryAggregateQuoteFallback(err)) throw err;
          try {
            return await getAggregateQuoteFallback(deps, clock, request, ctx);
          } catch {
            throw err;
          }
        }
      } catch (err) {
        return wrapUnavailable(request.listing, err);
      }
    },

    async getBars(request: BarsRequest): Promise<MarketDataOutcome<NormalizedBars>> {
      // Pre-fetch validation runs before the try/catch so caller-side bugs
      // (malformed listing/range) surface as exceptions rather than
      // masquerading as provider unavailability.
      assertListingRef(request.listing, "getBars.request.listing");
      assertBarRange(request.range, "getBars.request.range");
      // Polygon's aggregates are split-adjusted (adjusted=true) or raw
      // (adjusted=false); they are never dividend-adjusted (#191).
      if (request.adjustment_basis === "split_and_div_adjusted") {
        return unavailable({
          reason: "missing_coverage",
          listing: request.listing,
          source_id: deps.sourceId,
          as_of: clock().toISOString(),
          retryable: false,
          detail: "polygon: aggregates are split-adjusted only; dividend-adjusted bars are unsupported",
        });
      }

      try {
        const ctx = await resolveListing(deps, request.listing);
        const tspec = INTERVAL_TO_POLYGON[request.interval];
        const startMs = Date.parse(request.range.start);
        const endMs = Date.parse(request.range.end);

        const path =
          `/v2/aggs/ticker/${encodeURIComponent(ctx.ticker)}/range/` +
          `${tspec.multiplier}/${tspec.timespan}/${startMs}/${endMs}` +
          `?adjusted=${request.adjustment_basis === "split_adjusted"}&sort=asc&limit=50000`;
        const pages = await fetchPages<PolygonAggsPayload>(deps.fetcher, path);

        const rawBars = pages.flatMap((page) => page.results ?? []);
        const mappedBars: NormalizedBar[] = rawBars
          .map((row, i) => {
            const { t, o, h, l, c, v } = row;
            if (
              typeof t !== "number" ||
              typeof o !== "number" ||
              typeof h !== "number" ||
              typeof l !== "number" ||
              typeof c !== "number" ||
              typeof v !== "number"
            ) {
              throw new MalformedPayloadError(`aggs row ${i} missing OHLCV field`);
            }
            const rawTs = new Date(t).toISOString();
            const ts =
              request.interval === "1d" && ctx.timezone
                ? zonedDateStartUtcIso(dailyBarSessionDate(rawTs, ctx.timezone), ctx.timezone)
                : rawTs;
            return {
              ts,
              open: o,
              high: h,
              low: l,
              close: c,
              volume: v,
            };
          })
          .filter((bar) => {
            const barMs = Date.parse(bar.ts);
            return barMs >= startMs && barMs < endMs;
          });
        // Keep the latest row if two provider aggregates normalize to the same daily session start.
        const bars: NormalizedBar[] = [];
        for (const bar of mappedBars) {
          if (bars.length > 0 && bars[bars.length - 1]!.ts === bar.ts) {
            bars[bars.length - 1] = bar;
          } else {
            bars.push(bar);
          }
        }

        const adjustment_basis = aggregateAdjustmentBasis(pages);
        const asOf = bars.length > 0 ? bars[bars.length - 1].ts : request.range.end;

        return available(
          normalizedBars({
            listing: request.listing,
            interval: request.interval,
            range: request.range,
            bars,
            as_of: asOf,
            delay_class: deps.delayClass,
            currency: ctx.currency,
            source_id: deps.sourceId,
            adjustment_basis,
          }),
        );
      } catch (err) {
        return wrapUnavailable(request.listing, err);
      }
    },
  };
}

async function getSnapshotQuote(
  deps: PolygonAdapterDeps,
  request: QuoteRequest,
  ctx: PolygonListingContext,
): Promise<MarketDataOutcome<NormalizedQuote>> {
  const path = `/v2/snapshot/locale/us/markets/stocks/tickers/${encodeURIComponent(ctx.ticker)}`;
  const raw = (await deps.fetcher(path)) as PolygonSnapshotPayload;

  const price = raw?.ticker?.lastTrade?.p;
  const tNs = raw?.ticker?.lastTrade?.t;
  const prevClose = raw?.ticker?.prevDay?.c;

  if (typeof price !== "number" || typeof tNs !== "number") {
    throw new MalformedPayloadError("snapshot.lastTrade missing price or timestamp");
  }
  if (typeof prevClose !== "number") {
    throw new MalformedPayloadError("snapshot.prevDay.c missing — cannot compute change");
  }

  const as_of = new Date(Math.floor(tNs / 1_000_000)).toISOString();

  return available(
    normalizedQuote({
      listing: request.listing,
      price,
      prev_close: prevClose,
      session_state: classifySession(raw?.ticker?.market_status, as_of),
      as_of,
      delay_class: deps.delayClass,
      currency: ctx.currency,
      source_id: deps.sourceId,
    }),
  );
}

async function getAggregateQuoteFallback(
  deps: PolygonAdapterDeps,
  clock: () => Date,
  request: QuoteRequest,
  ctx: PolygonListingContext,
): Promise<MarketDataOutcome<NormalizedQuote>> {
  const endMs = clock().getTime();
  const startMs = endMs - 14 * 24 * 60 * 60 * 1000;
  const path =
    `/v2/aggs/ticker/${encodeURIComponent(ctx.ticker)}/range/` +
    `1/day/${startMs}/${endMs}?adjusted=true&sort=asc&limit=50000`;
  const pages = await fetchPages<PolygonAggsPayload>(deps.fetcher, path);
  const rows = pages.flatMap((page) => page.results ?? [])
    .filter((row) =>
      typeof row.t === "number" &&
      typeof row.o === "number" &&
      typeof row.h === "number" &&
      typeof row.l === "number" &&
      typeof row.c === "number" &&
      typeof row.v === "number"
    )
    .sort((left, right) => (left.t as number) - (right.t as number));
  if (rows.length < 2) {
    throw new MalformedPayloadError("aggregate quote fallback needs at least two daily bars");
  }
  const latest = rows[rows.length - 1];
  const previous = rows[rows.length - 2];
  return available(
    normalizedQuote({
      listing: request.listing,
      price: latest.c as number,
      prev_close: previous.c as number,
      session_state: "closed",
      as_of: new Date(latest.t as number).toISOString(),
      delay_class: deps.delayClass,
      currency: ctx.currency,
      source_id: deps.sourceId,
    }),
  );
}

function shouldTryAggregateQuoteFallback(err: unknown): boolean {
  if (err instanceof PolygonFetchError) return err.status === 403;
  return err instanceof MalformedPayloadError;
}

// Internal sentinel for "200 OK but the payload is missing required fields."
// Classified as a non-retryable provider_error since retrying produces the
// same broken response.
class MalformedPayloadError extends Error {
  constructor(message: string) {
    super(`polygon: ${message}`);
    this.name = "MalformedPayloadError";
  }
}

class ListingResolutionError extends Error {
  constructor(err: unknown) {
    super(errorMessageOr(err, "listing context lookup failed"));
    this.name = "ListingResolutionError";
  }
}

type ClassifiedError = {
  reason: AvailabilityReason;
  retryable: boolean;
  detail: string;
};

function classifyError(err: unknown): ClassifiedError {
  if (err instanceof ListingResolutionError) {
    return { reason: "provider_error", retryable: false, detail: `polygon: ${err.message}` };
  }
  if (err instanceof PolygonFetchError) {
    if (err.status === 404) {
      return { reason: "missing_coverage", retryable: false, detail: polygonHttpDetail(err.status) };
    }
    if (err.status === 429) {
      return { reason: "rate_limited", retryable: true, detail: polygonHttpDetail(err.status) };
    }
    if (err.status >= 500 && err.status < 600) {
      return { reason: "provider_error", retryable: true, detail: polygonHttpDetail(err.status) };
    }
    // Other 4xx responses are caller misconfiguration (auth, bad request).
    // Surface as provider_error but mark non-retryable so we don't loop on
    // a deterministic failure.
    return { reason: "provider_error", retryable: false, detail: polygonHttpDetail(err.status) };
  }
  if (err instanceof MalformedPayloadError) {
    return { reason: "provider_error", retryable: false, detail: err.message };
  }
  if (err instanceof Error) {
    // Unknown provider-side or fetcher errors (e.g., network failure thrown
    // without a status). Allow retry — caller can decide whether to backoff.
    return { reason: "provider_error", retryable: true, detail: `polygon: ${err.message}` };
  }
  return { reason: "provider_error", retryable: false, detail: "polygon: unknown error" };
}

async function resolveListing(
  deps: PolygonAdapterDeps,
  listing: ListingSubjectRef,
): Promise<PolygonListingContext> {
  try {
    return await deps.resolveListing(listing);
  } catch (err) {
    throw new ListingResolutionError(err);
  }
}

function polygonHttpDetail(status: number): string {
  return `polygon: HTTP ${status}`;
}

// Polygon also lists announced splits dated in the future, and they are kept.
export async function fetchPolygonSplits(fetcher: PolygonFetcher, ticker: string): Promise<ListingSplit[]> {
  const pages = await fetchPages<PolygonSplitsPayload>(
    fetcher,
    `/v3/reference/splits?ticker=${encodeURIComponent(ticker)}&limit=1000`,
  );
  const byDate = new Map<string, ListingSplit>();
  for (const page of pages) {
    if (page.status !== "OK" || !Array.isArray(page.results)) {
      throw new MalformedPayloadError(`splits page for ${ticker} is not an OK page of results`);
    }
    for (const row of page.results) {
      const split = parsePolygonSplit(row, ticker);
      const seen = byDate.get(split.execution_date);
      if (seen && (seen.split_from !== split.split_from || seen.split_to !== split.split_to)) {
        throw new MalformedPayloadError(`conflicting ${ticker} splits on ${split.execution_date}`);
      }
      byDate.set(split.execution_date, seen ?? split);
    }
  }
  return [...byDate.values()].sort((a, b) => a.execution_date.localeCompare(b.execution_date));
}

function parsePolygonSplit(row: unknown, ticker: string): ListingSplit {
  const { execution_date, split_from, split_to, id, ticker: rowTicker } = (row ?? {}) as Record<string, unknown>;
  const label = `polygon: ${ticker} split ${String(execution_date)}`;
  if (rowTicker !== ticker) {
    throw new MalformedPayloadError(`splits for ${ticker} include a row for ${String(rowTicker)}`);
  }
  if (typeof execution_date !== "string" || !isCalendarDate(execution_date)) {
    throw new MalformedPayloadError(`${ticker} split has execution_date ${String(execution_date)}`);
  }
  assertFinitePositive(split_from, `${label} split_from`);
  assertFinitePositive(split_to, `${label} split_to`);
  if (typeof id !== "string" || id.length === 0) {
    throw new MalformedPayloadError(`${ticker} split ${execution_date} has no id`);
  }
  return Object.freeze({ execution_date, split_from, split_to, provider_ref: id });
}

function isCalendarDate(value: string): boolean {
  const ms = Date.parse(`${value}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(ms) && new Date(ms).toISOString().startsWith(value);
}

async function fetchPages<Page extends { next_url?: unknown }>(fetcher: PolygonFetcher, firstPath: string): Promise<Page[]> {
  const pages: Page[] = [];
  const seen = new Set<string>();
  let nextPath: string | undefined = firstPath;

  while (nextPath) {
    if (seen.has(nextPath)) {
      throw new MalformedPayloadError(`pagination loop detected for ${nextPath}`);
    }
    seen.add(nextPath);

    const page = (await fetcher(nextPath)) as Page;
    pages.push(page);
    // A malformed next_url must not end the list early, as if it were complete.
    if (page.next_url !== undefined && page.next_url !== null && typeof page.next_url !== "string") {
      throw new MalformedPayloadError(`next_url is not a string: ${String(page.next_url)}`);
    }
    nextPath = page.next_url || undefined;
  }

  return pages;
}

function aggregateAdjustmentBasis(pages: PolygonAggsPayload[]): AdjustmentBasis {
  let first: boolean | undefined;
  for (const page of pages) {
    if (typeof page.adjusted !== "boolean") continue;
    if (first === undefined) {
      first = page.adjusted;
    } else if (page.adjusted !== first) {
      throw new MalformedPayloadError("inconsistent aggregate adjusted flags across pages");
    }
  }
  if (first === undefined) {
    // We always send `?adjusted=`, so a missing flag in the response means
    // we can't confirm whether values were adjusted. Surfacing as malformed
    // (vs. silently defaulting to "unadjusted") prevents misclassified series.
    throw new MalformedPayloadError("aggregate response missing adjusted flag");
  }
  // Split adjustment only: Polygon does not adjust aggregates for dividends (#191).
  return first ? "split_adjusted" : "unadjusted";
}

// Polygon's `market_status` values: open, closed, early_hours, late_hours, extended-hours.
function classifySession(status: string | undefined, asOf: string): SessionState {
  switch (status) {
    case "open":
      return "regular";
    case "early_hours":
      return "pre_market";
    case "late_hours":
    case "extended-hours":
      return "post_market";
    case "closed":
      return "closed";
    default:
      return classifyUsEquitySession(asOf);
  }
}

function classifyUsEquitySession(asOf: string): SessionState {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(asOf));
  const byType = new Map(parts.map((part) => [part.type, part.value]));
  const weekday = byType.get("weekday");
  const hour = Number(byType.get("hour"));
  const minute = Number(byType.get("minute"));

  if (weekday === "Sat" || weekday === "Sun" || !Number.isFinite(hour) || !Number.isFinite(minute)) {
    return "closed";
  }

  const minutes = hour * 60 + minute;
  if (minutes >= 4 * 60 && minutes < 9 * 60 + 30) return "pre_market";
  if (minutes >= 9 * 60 + 30 && minutes < 16 * 60) return "regular";
  if (minutes >= 16 * 60 && minutes < 20 * 60) return "post_market";
  return "closed";
}
