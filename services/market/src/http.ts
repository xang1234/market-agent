import { createServer, type Server } from "node:http";
import { type MarketDataAdapter } from "./adapter.ts";
import { isAvailable, unavailable, type MarketDataOutcome, type UnavailableEnvelope } from "./availability.ts";
import type { NormalizedBars } from "./bar.ts";
import { ListingNotFoundError, type ListingQueryExecutor, type ListingRepository, type ListingRecord } from "./listings.ts";
import type { NormalizedQuote } from "./quote.ts";
import { providerNameForMarketSource } from "./provider-sources.ts";
import { loadSubjectSplitHistory, type SubjectSplitHistory } from "./split-history.ts";
import { sessionDate } from "./ytd-window.ts";
import { canonicalizeProviderBarRange } from "./range-canonicalization.ts";
import {
  assertSeriesQueryContract,
  buildSeriesCacheAuditDashboard,
  seriesCacheIdentity,
  seriesCacheKey,
  type NormalizedSeriesQuery,
  type SeriesCacheAuditDashboard,
  type SeriesCacheAuditEvent,
} from "./series-query.ts";
import type { ListingSubjectRef } from "./subject-ref.ts";
import { isUuidV4 } from "./validators.ts";
import { errorMessageOr, readJsonBody, respondJson } from "../../shared/src/http.ts";

export type MarketServerDeps = {
  adapter: MarketDataAdapter;
  listings: ListingRepository;
  // Read for a listing's stored split history.
  db: ListingQueryExecutor;
  // Fetches and stores a listing's splits checked at `at` (syncListingSplits).
  // Without it, a split history is answered as stored.
  refreshSplits?: (listing: ListingRecord, at: Date) => Promise<void>;
  // Optional clock used when synthesizing per-listing unavailable envelopes
  // (e.g., basis mismatch, missing listing). Defaults to wall-clock; tests
  // pin a fixed clock for deterministic envelopes.
  clock?: () => Date;
  seriesCacheAuditMaxEvents?: number;
  seriesCacheMaxEntries?: number;
};

// HTTP shape for /v1/market/quote — the spec NormalizedQuote (provider-neutral
// market data) plus the listing display context the row/landing surfaces need
// to render without a separate hydration call.
export type GetQuoteResponse = {
  quote: NormalizedQuote;
  provenance: MarketDataProvenance;
  // When the route answered, so at or after the price was fetched (a cached
  // quote earlier still). Polygon's bar fallback serves a close on the split
  // basis of its fetch, and its as_of can date the session before (#983).
  served_at: string;
  listing_context: {
    ticker: string;
    mic: string;
    timezone: string;
  };
};

export type MarketDataProvenance = {
  provider: string;
  source_id: string;
  delay_class: NormalizedQuote["delay_class"];
  as_of: string;
};

// HTTP shape for /v1/market/series. Per-listing outcome envelopes ride inside
// a 200 because a multi-subject query can have mixed availability — collapsing
// N outcomes into one HTTP status would lose information. Top-level HTTP
// status reflects query-level validity (200 / 400 / 404), not the success of
// any one fan-out leg.
export type SeriesResultEntry = {
  listing: ListingSubjectRef;
  outcome: MarketDataOutcome<NormalizedBars>;
};

export type GetSeriesResponse = {
  query: NormalizedSeriesQuery;
  results: ReadonlyArray<SeriesResultEntry>;
};

export type GetCacheAuditResponse = {
  dashboard: SeriesCacheAuditDashboard;
};

const MAX_SERIES_BODY_BYTES = 64 * 1024;
const SPLIT_RETRY_MS = 10 * 60_000;
const DEFAULT_SERIES_CACHE_AUDIT_MAX_EVENTS = 1_000;
const DEFAULT_SERIES_CACHE_MAX_ENTRIES = 256;

export function createMarketServer(deps: MarketServerDeps): Server {
  const clock = deps.clock ?? (() => new Date());
  const seriesCacheAuditMaxEvents =
    deps.seriesCacheAuditMaxEvents ?? DEFAULT_SERIES_CACHE_AUDIT_MAX_EVENTS;
  const seriesCacheMaxEntries =
    deps.seriesCacheMaxEntries ?? DEFAULT_SERIES_CACHE_MAX_ENTRIES;
  const seriesCacheAuditEvents: SeriesCacheAuditEvent[] = [];
  const seriesResponseCache = new Map<string, GetSeriesResponse>();
  // The refresh of each listing's splits for the listing's current date: at
  // most one a day once it succeeds, shared by concurrent requests. A failed
  // one (a Polygon 502, a 429 burst) is retried after SPLIT_RETRY_MS, so it
  // does not blank the prefill until midnight. ponytail: one entry per
  // listing ever asked about, which the listings table bounds.
  const splitRefreshes = new Map<string, { day: string; done: Promise<void>; failedAt?: number }>();

  // A history checked before the listing's current date may lack a split since,
  // so it is refreshed first. A refresh that fails leaves the stored history
  // (or gap) as the answer: only a check that ran stamps a new checked_at.
  async function splitHistory(listingId: string): Promise<SubjectSplitHistory> {
    const subject = { kind: "listing", id: listingId } as const;
    const now = clock();
    const stored = await loadSubjectSplitHistory(deps.db, subject, now.toISOString());
    const refresh = deps.refreshSplits;
    const stale = stored.status === "ok"
      ? sessionDate(stored.checked_at, stored.timezone) < sessionDate(now.toISOString(), stored.timezone)
      : stored.reason_code === "split_history_missing";
    if (!refresh || !stale) return stored;
    const record = await deps.listings.find(listingId);
    if (!record) return stored;
    const day = sessionDate(now.toISOString(), record.timezone);
    let attempt = splitRefreshes.get(listingId);
    const retry = attempt?.failedAt !== undefined && now.getTime() - attempt.failedAt >= SPLIT_RETRY_MS;
    if (attempt?.day !== day || retry) {
      const next: { day: string; done: Promise<void>; failedAt?: number } = { day, done: Promise.resolve() };
      next.done = refresh(record, now).catch((error: unknown) => {
        next.failedAt = now.getTime();
        console.error(`split refresh failed for listing ${listingId}`, error);
      });
      attempt = next;
      splitRefreshes.set(listingId, attempt);
    }
    await attempt.done;
    return loadSubjectSplitHistory(deps.db, subject, now.toISOString());
  }

  return createServer(async (req, res) => {
    try {
      const route = matchRoute(req.method ?? "GET", req.url ?? "/");
      if (!route) {
        respondJson(res, 404, { error: "not found" });
        return;
      }

      switch (route.action) {
        case "healthz":
          respondJson(res, 200, { status: "ok", service: "market" });
          return;
        case "get_cache_audit":
          respondJson(res, 200, {
            dashboard: buildSeriesCacheAuditDashboard(seriesCacheAuditEvents),
          } satisfies GetCacheAuditResponse);
          return;
        case "get_quote": {
          const record = await deps.listings.find(route.subject_id);
          if (!record) {
            respondJson(res, 404, { error: `listing not found: ${route.subject_id}` });
            return;
          }
          const quote = await deps.adapter.getQuote({
            listing: { kind: "listing", id: route.subject_id },
          });
          if (!isAvailable(quote)) {
            respondJson(res, statusForUnavailable(quote), {
              error: "market quote unavailable",
              unavailable: quote,
              listing_context: listingContext(record),
            });
            return;
          }
          const response: GetQuoteResponse = {
            quote: quote.data,
            provenance: quoteProvenance(deps.adapter.providerName, quote.data),
            served_at: clock().toISOString(),
            listing_context: listingContext(record),
          };
          respondJson(res, 200, response);
          return;
        }
        case "get_splits":
          // A gap (no one common-stock listing, or no history stored) is an answer, not an error.
          respondJson(res, 200, await splitHistory(route.subject_id));
          return;
        case "get_series": {
          const body = await readJsonBody(req, { maxBytes: MAX_SERIES_BODY_BYTES });
          if (body.kind === "error") {
            respondJson(res, body.status, { error: body.error });
            return;
          }
          let query: NormalizedSeriesQuery;
          try {
            assertSeriesQueryContract(body.value);
            query = body.value;
          } catch (err) {
            respondJson(res, 400, { error: errorMessageOr(err, "invalid series query") });
            return;
          }
          if (query.normalization !== "raw") {
            respondJson(res, 400, {
              error:
                `unsupported normalization "${query.normalization}": only "raw" is wired in this service today. ` +
                `The in-snapshot transform gate covers the others.`,
            });
            return;
          }
          const observedAt = clock().toISOString();
          const freshnessBoundary = seriesCacheFreshnessBoundary(query);
          const identity = seriesCacheIdentity(query, freshnessBoundary);
          const cacheKey = seriesCacheKey(query, freshnessBoundary);
          const cachedResponse = seriesResponseCache.get(cacheKey);
          if (cachedResponse) {
            promoteSeriesResponse(seriesResponseCache, cacheKey, cachedResponse);
            recordSeriesCacheAuditEvent(seriesCacheAuditEvents, seriesCacheAuditMaxEvents, {
              cacheName: "series",
              result: "hit",
              identity,
              observedAt,
            });
            respondJson(res, 200, cachedResponse);
            return;
          }

          recordSeriesCacheAuditEvent(seriesCacheAuditEvents, seriesCacheAuditMaxEvents, {
            cacheName: "series",
            result: "miss",
            identity,
            observedAt,
          });

          const results = await Promise.all(
            query.subject_refs.map((listing) =>
              fanOutOne(deps, clock, query, listing),
            ),
          );
          const response: GetSeriesResponse = { query, results };
          // A range that ends after now still gains bars, so its response is
          // not final; the adapter's bar cache bounds how often it refetches.
          if (
            !seriesResponseHasRetryableUnavailable(response) &&
            Date.parse(query.range.end) <= Date.parse(observedAt)
          ) {
            rememberSeriesResponse(seriesResponseCache, seriesCacheMaxEntries, cacheKey, response);
          }
          respondJson(res, 200, response);
          return;
        }
        default: {
          // Exhaustiveness: adding a Route variant without a handler is a
          // compile-time error here, not a silent hang at runtime.
          const _exhaustive: never = route;
          void _exhaustive;
          respondJson(res, 500, { error: "unhandled route" });
          return;
        }
      }
    } catch (error) {
      if (error instanceof ListingNotFoundError) {
        if (!res.headersSent) respondJson(res, 404, { error: error.message });
        return;
      }
      console.error("market request failed", error);
      if (!res.headersSent) respondJson(res, 502, { error: "upstream market data unavailable" });
    }
  });
}

function quoteProvenance(
  providerName: string,
  quote: NormalizedQuote,
): MarketDataProvenance {
  return {
    provider: providerNameForMarketSource(quote.source_id, providerName),
    source_id: quote.source_id,
    delay_class: quote.delay_class,
    as_of: quote.as_of,
  };
}

function seriesCacheFreshnessBoundary(query: NormalizedSeriesQuery): string {
  return query.range.end;
}

function recordSeriesCacheAuditEvent(
  events: SeriesCacheAuditEvent[],
  maxEvents: number,
  event: SeriesCacheAuditEvent,
): void {
  if (maxEvents <= 0) return;
  events.push(event);
  const overflow = events.length - maxEvents;
  if (overflow > 0) events.splice(0, overflow);
}

function rememberSeriesResponse(
  cache: Map<string, GetSeriesResponse>,
  maxEntries: number,
  key: string,
  response: GetSeriesResponse,
): void {
  if (maxEntries <= 0) return;
  if (cache.has(key)) cache.delete(key);
  cache.set(key, response);
  while (cache.size > maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

function promoteSeriesResponse(
  cache: Map<string, GetSeriesResponse>,
  key: string,
  response: GetSeriesResponse,
): void {
  cache.delete(key);
  cache.set(key, response);
}

function seriesResponseHasRetryableUnavailable(response: GetSeriesResponse): boolean {
  return response.results.some((entry) =>
    !isAvailable(entry.outcome) && entry.outcome.retryable,
  );
}

type Route =
  | { action: "healthz" }
  | { action: "get_cache_audit" }
  | { action: "get_quote"; subject_id: string }
  | { action: "get_splits"; subject_id: string }
  | { action: "get_series" };

function matchRoute(method: string, rawUrl: string): Route | null {
  const url = new URL(rawUrl, "http://localhost");
  const { pathname, searchParams } = url;

  if (method === "GET" && pathname === "/healthz") return { action: "healthz" };
  if (method === "GET" && pathname === "/v1/market/cache-audit") return { action: "get_cache_audit" };

  if (method === "GET" && (pathname === "/v1/market/quote" || pathname === "/v1/market/splits")) {
    const subjectKind = searchParams.get("subject_kind");
    const subjectId = searchParams.get("subject_id");
    if (subjectKind !== "listing") return null;
    if (!isUuidV4(subjectId)) return null;
    return { action: pathname === "/v1/market/quote" ? "get_quote" : "get_splits", subject_id: subjectId };
  }

  if (method === "POST" && pathname === "/v1/market/series") {
    return { action: "get_series" };
  }

  return null;
}

function listingContext(record: ListingRecord): GetQuoteResponse["listing_context"] {
  return {
    ticker: record.ticker,
    mic: record.mic,
    timezone: record.timezone,
  };
}

function statusForUnavailable(unavailable: UnavailableEnvelope): number {
  switch (unavailable.reason) {
    case "missing_coverage":
      return 404;
    case "rate_limited":
      return 429;
    case "provider_error":
      return 502;
    case "stale_data":
      return 503;
  }
}

// One fan-out leg of the series request: validate listing identity against the
// repo (so a typo yields `missing_coverage`, not a generic provider_error from
// the adapter), call getBars, then enforce the basis-binding rule. A bars
// response whose adjustment_basis disagrees with the requested binding is
// reclassified as missing_coverage rather than returned under the wrong label.
async function fanOutOne(
  deps: MarketServerDeps,
  clock: () => Date,
  query: NormalizedSeriesQuery,
  listing: ListingSubjectRef,
): Promise<SeriesResultEntry> {
  // The per-listing envelope contract requires every leg to resolve to an
  // outcome — a thrown error here would propagate through Promise.all and
  // collapse the entire batch into a single 502, dropping envelopes for
  // siblings that succeeded. So unhandled failures synthesize a
  // provider_error envelope instead, and ListingNotFoundError specifically
  // maps to missing_coverage to mirror the explicit not-found branch.
  try {
    const record = await deps.listings.find(listing.id);
    if (!record) {
      return {
        listing,
        outcome: unavailable({
          reason: "missing_coverage",
          listing,
          source_id: deps.adapter.sourceId,
          as_of: clock().toISOString(),
          retryable: false,
          detail: `listing not found: ${listing.id}`,
        }),
      };
    }

    const outcome = await deps.adapter.getBars({
      listing,
      interval: query.interval,
      range: canonicalizeProviderBarRange(query.range, query.interval, record.timezone),
      adjustment_basis: query.basis,
    });

    if (isAvailable(outcome) && outcome.data.adjustment_basis !== query.basis) {
      return {
        listing,
        outcome: unavailable({
          reason: "missing_coverage",
          listing,
          source_id: outcome.data.source_id,
          as_of: outcome.data.as_of,
          retryable: false,
          detail:
            `adapter returned adjustment_basis="${outcome.data.adjustment_basis}" but query bound basis="${query.basis}"`,
        }),
      };
    }

    return { listing, outcome };
  } catch (err) {
    const reason = err instanceof ListingNotFoundError ? "missing_coverage" : "provider_error";
    return {
      listing,
      outcome: unavailable({
        reason,
        listing,
        source_id: deps.adapter.sourceId,
        as_of: clock().toISOString(),
        retryable: reason === "provider_error",
        detail: errorMessageOr(err, "fan-out leg failed"),
      }),
    };
  }
}
