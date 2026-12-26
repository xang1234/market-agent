// Finviz analyst consensus, captured for the day into consensus_captures: every
// US-listed issuer by capture:consensus (consensus-capture-cli.ts,
// captureConsensus), or one issuer a chat turn names that has none within the
// dossier's window (hydrateIssuerConsensus, #876). Dev only: Finviz is read
// through the dev-providers sidecar.
//
// A ticker that two issuers list is never fetched. An issuer with more than one
// active US listing captures on its single canonical primary US listing. A
// capture is dated by the UTC day of its retrieval, and a second one the same
// day inserts nothing.

import type { QueryExecutor } from "../../shared/src/http.ts";
import { US_EQUITY_MICS } from "../../shared/src/identifiers.ts";
import { FROZEN_ISSUER_IDS } from "../../shared/src/golden-issuers.ts";
import { failed, isNonEmpty, type Outcome } from "../../shared/src/outcome.ts";
import { FundamentalsDataUnavailableError } from "./availability.ts";
import { consensusFiscalPeriod, type ConsensusPeriod, type ReportedPeriods } from "./consensus-fiscal-period.ts";
import { providerPayloadError, sidecarUnavailableError, type SidecarEnvelope } from "./dev-provider-sidecar.ts";
import { FINVIZ_DEV_CONSENSUS_SOURCE_ID } from "./provider-sources.ts";
import type { FiscalPeriod } from "./statement.ts";

export const FINVIZ_PACE_MS = 500;
const ALREADY_CAPTURED = "already_captured";
const PERIODS: ReadonlyArray<ConsensusPeriod> = ["next_q", "this_y", "next_y"];

export type ConsensusSidecar = (listing: { ticker: string; mic: string }) => Promise<SidecarEnvelope>;

export type CaptureOutcome = { inserted: number; failures: number; blocked: boolean };

type Listing = {
  issuer_id: string;
  listing_id: string;
  ticker: string;
  mic: string;
  asset_type?: string;
  share_class?: string | null;
  is_target?: boolean;
};

type Cell = {
  field_key: string;
  raw_label: string;
  raw_value: string;
  value: string | null;
  unit: string;
  period: ConsensusPeriod | null;
};

export async function captureConsensus(
  db: QueryExecutor,
  sidecar: ConsensusSidecar,
  options: {
    tickers: ReadonlyArray<string> | null;
    now: () => Date;
    sleep: (ms: number) => Promise<void>;
    log: Pick<Console, "log" | "warn" | "error">;
  },
): Promise<CaptureOutcome> {
  const { log } = options;
  const all = await usListings(db);
  const outcome: CaptureOutcome = { inserted: 0, failures: 0, blocked: false };
  for (const ticker of options.tickers ?? []) {
    if (all.some((listing) => listing.ticker === ticker)) continue;
    outcome.failures += 1;
    log.error(`${ticker}: no active US common stock or ADR listing on file`);
  }
  const { listings, ambiguous } = canonicalListings(all, options.tickers);
  for (const message of ambiguous) {
    outcome.failures += 1;
    log.error(message);
  }

  for (const [index, listing] of listings.entries()) {
    if (index > 0) await options.sleep(FINVIZ_PACE_MS);
    let captured: Outcome<string>;
    try {
      captured = await captureListing(db, sidecar, listing, options.now);
    } catch (error) {
      outcome.failures += 1;
      log.error(`${listing.ticker}: capture failed: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    if (captured.status === "failed") {
      if (isRateLimited(captured.cause)) {
        log.error(`${listing.ticker}: Finviz refused the request (${captured.cause.message}); stopping the run`);
        return { ...outcome, blocked: true };
      }
      outcome.failures += 1;
      log.error(`${listing.ticker}: ${captured.cause.message}`);
      continue;
    }
    if (captured.status === "empty" && captured.reason !== ALREADY_CAPTURED) {
      outcome.failures += 1;
      log.error(`${listing.ticker}: ${captured.reason}`);
      continue;
    }
    const inserted = captured.status === "stored" ? captured.rows.length : 0;
    outcome.inserted += inserted;
    log.log(`${listing.ticker}: ${inserted} new field(s)`);
  }
  return outcome;
}

export function captureExitCode(outcome: CaptureOutcome): number {
  if (outcome.blocked) return 2;
  return outcome.failures > 0 ? 1 : 0;
}


/**
 * One issuer's consensus for the day, as a turn that names it fetches it
 * (#876): empty for a frozen golden issuer, one with no active US common stock
 * or ADR listing, or an ambiguous one (above), and for a ticker Finviz has no
 * page for. Finviz refusing the request (403 or 429) is a failure with its cause.
 */
export async function hydrateIssuerConsensus(
  db: QueryExecutor,
  sidecar: ConsensusSidecar,
  input: Readonly<{ issuerId: string; now: () => Date }>,
): Promise<Outcome<string>> {
  const issuerId = input.issuerId.toLowerCase();
  if (FROZEN_ISSUER_IDS.has(issuerId)) return { status: "empty", reason: "frozen_issuer" };
  const all = await usListings(db, issuerId);
  const own = all.filter((listing) => listing.is_target ?? listing.issuer_id === issuerId);
  if (own.length === 0) return { status: "empty", reason: "no_us_listing" };
  const issuersByTicker = groupIssuersByTicker(all);
  const candidates = own.filter((listing) => (issuersByTicker.get(listing.ticker)?.size ?? 0) === 1);
  if (candidates.length > 0) {
    const canonical = [...candidates].sort(compareCanonicalListing)[0]!;
    return captureListing(db, sidecar, canonical, input.now);
  }
  const sharedTickers = [...new Set(own.map((listing) => listing.ticker))].sort((a, b) => a.localeCompare(b));
  const reasons = sharedTickers.map((ticker) => multiIssuerMessage(ticker, issuersByTicker.get(ticker)!));
  return { status: "empty", reason: reasons.join("; ") };
}

// The capture ids written; empty when Finviz has no page for the ticker or the
// day's capture is already on file. A payload or database failure throws.
async function captureListing(db: QueryExecutor, sidecar: ConsensusSidecar, listing: Listing, now: () => Date): Promise<Outcome<string>> {
  let envelope: SidecarEnvelope;
  try {
    envelope = await sidecar({ ticker: listing.ticker, mic: listing.mic });
  } catch (error) {
    return failed(error);
  }
  if (envelope.status === "unavailable") {
    const cause = sidecarUnavailableError(envelope, "finviz consensus");
    return cause.reason === "missing_coverage" ? { status: "empty", reason: `missing_coverage: ${cause.message}` } : failed(cause);
  }
  const cells = parseCells(envelope.data);
  const retrievedAt = now();
  const ids = await writeCells(db, listing, cells, retrievedAt.toISOString().slice(0, 10), retrievedAt);
  return isNonEmpty(ids) ? { status: "stored", rows: ids } : { status: "empty", reason: ALREADY_CAPTURED };
}

function isRateLimited(error: unknown): error is FundamentalsDataUnavailableError {
  return error instanceof FundamentalsDataUnavailableError && error.reason === "rate_limited";
}

// ponytail: a refusal holds every request for 15 minutes; the sidecar has
// already waited out finvizfinance's own retries by the time it answers one.
const FINVIZ_HOLD_MS = 15 * 60_000;

/**
 * One Finviz request at a time across a process's turns, FINVIZ_PACE_MS apart,
 * as capture:consensus paces its run. Once Finviz refuses one (403 or 429), none
 * is sent for FINVIZ_HOLD_MS: each answers rate_limited at once.
 */
export function pacedConsensusSidecar(
  sidecar: ConsensusSidecar,
  clock: Readonly<{ now: () => number; sleep: (ms: number) => Promise<void> }>,
): ConsensusSidecar {
  let queue: Promise<unknown> = Promise.resolve();
  let nextAt = -Infinity;
  let heldUntil = -Infinity;
  return (listing) => {
    const request = queue.then(async () => {
      if (clock.now() < heldUntil) {
        throw new FundamentalsDataUnavailableError("rate_limited", "finviz consensus: held after Finviz refused a request", true);
      }
      const wait = nextAt - clock.now();
      if (wait > 0) await clock.sleep(wait);
      try {
        const envelope = await sidecar(listing);
        if (envelope.status === "unavailable" && envelope.reason === "rate_limited") heldUntil = clock.now() + FINVIZ_HOLD_MS;
        return envelope;
      } catch (error) {
        if (isRateLimited(error)) heldUntil = clock.now() + FINVIZ_HOLD_MS;
        throw error;
      } finally {
        nextAt = clock.now() + FINVIZ_PACE_MS;
      }
    });
    queue = request.catch(() => {});
    return request;
  };
}

// Every active US common stock and ADR listing; with an issuer, its own and
// every other one with one of its tickers, all its ambiguity check reads.
async function usListings(db: QueryExecutor, issuerId: string | null = null): Promise<Listing[]> {
  const { rows } = await db.query<Listing>(
    `with us as (
       select ins.issuer_id::text as issuer_id,
              l.listing_id::text as listing_id,
              l.ticker,
              l.mic,
              ins.asset_type::text as asset_type,
              ins.share_class,
              ($2::uuid is not null and ins.issuer_id = current_issuer_id($2::uuid)) as is_target
         from listings l
         join instruments ins on ins.instrument_id = l.instrument_id
        where l.mic = any($1::text[])
          and l.active_to is null
          and ins.asset_type in ('common_stock', 'adr')
     )
     select * from us
      where $2::uuid is null
         or is_target
         or ticker in (select ticker from us where is_target)
      order by ticker, issuer_id, listing_id`,
    [US_EQUITY_MICS, issuerId],
  );
  return rows;
}

function groupIssuersByTicker(all: ReadonlyArray<Listing>): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const listing of all) {
    const issuers = map.get(listing.ticker);
    if (issuers) issuers.add(listing.issuer_id);
    else map.set(listing.ticker, new Set([listing.issuer_id]));
  }
  return map;
}

function multiIssuerMessage(ticker: string, issuers: ReadonlySet<string>): string {
  const sorted = [...issuers].sort((a, b) => a.localeCompare(b));
  return `${ticker}: active US listings belong to more than one issuer (${sorted.join(", ")}); captured for none`;
}

function shareClassRank(shareClass: string | null | undefined): number {
  const trimmed = shareClass?.trim() ?? "";
  if (trimmed.length === 0) return 1;
  return /^(?:common(?:\s+stock)?|ordinary(?:\s+shares)?|class\s+a)\b/iu.test(trimmed) ? 0 : 2;
}

function micRank(mic: string): number {
  if (mic === "XNYS" || mic === "XNAS") return 0;
  if (mic === "XASE" || mic === "ARCX") return 1;
  return 2;
}

function compareCanonicalListing(a: Listing, b: Listing): number {
  const assetDiff = (a.asset_type === "adr" ? 1 : 0) - (b.asset_type === "adr" ? 1 : 0);
  if (assetDiff !== 0) return assetDiff;
  const classDiff = shareClassRank(a.share_class) - shareClassRank(b.share_class);
  if (classDiff !== 0) return classDiff;
  const micDiff = micRank(a.mic) - micRank(b.mic);
  if (micDiff !== 0) return micDiff;
  return (
    a.ticker.localeCompare(b.ticker) ||
    a.mic.localeCompare(b.mic) ||
    a.listing_id.localeCompare(b.listing_id)
  );
}

// Finviz keys its page by ticker alone and consensus_captures keys a day's
// capture by issuer, so a ticker two issuers list cannot be attributed to one,
// while an issuer with multiple active US listings resolves deterministically
// to one canonical primary listing.
function canonicalListings(
  all: ReadonlyArray<Listing>,
  requestedTickers: ReadonlyArray<string> | null,
): { listings: Listing[]; ambiguous: string[] } {
  const issuersByTicker = groupIssuersByTicker(all);
  const byIssuer = Map.groupBy(all, (listing) => listing.issuer_id);
  const targetIssuers = new Set<string>();
  const ambiguous = new Set<string>();

  if (requestedTickers !== null) {
    for (const ticker of requestedTickers) {
      const issuers = issuersByTicker.get(ticker);
      if (!issuers) continue;
      if (issuers.size > 1) ambiguous.add(multiIssuerMessage(ticker, issuers));
      else for (const issuerId of issuers) targetIssuers.add(issuerId);
    }
  } else {
    const tickers = [...issuersByTicker.keys()].sort((a, b) => a.localeCompare(b));
    for (const ticker of tickers) {
      const issuers = issuersByTicker.get(ticker)!;
      if (issuers.size > 1) ambiguous.add(multiIssuerMessage(ticker, issuers));
    }
    for (const issuerId of byIssuer.keys()) targetIssuers.add(issuerId);
  }

  const listings: Listing[] = [];
  for (const issuerId of targetIssuers) {
    const candidates = (byIssuer.get(issuerId) ?? []).filter(
      (listing) => (issuersByTicker.get(listing.ticker)?.size ?? 0) === 1,
    );
    if (candidates.length > 0) {
      listings.push([...candidates].sort(compareCanonicalListing)[0]!);
    }
  }
  listings.sort((a, b) => a.ticker.localeCompare(b.ticker) || a.issuer_id.localeCompare(b.issuer_id));
  return { listings, ambiguous: [...ambiguous] };
}

async function writeCells(db: QueryExecutor, listing: Listing, cells: ReadonlyArray<Cell>, capturedOn: string, retrievedAt: Date): Promise<string[]> {
  const reported = await reportedPeriods(db, listing.issuer_id);
  const labels = cells.map((cell) => (cell.period ? consensusFiscalPeriod(cell.period, reported, capturedOn) : null));
  const { rows } = await db.query<{ capture_id: string }>(
    `insert into consensus_captures (issuer_id, listing_id, source_id, captured_on, retrieved_at,
                                     field_key, raw_label, raw_value, value, unit, fiscal_period, fiscal_period_basis)
     select $1::uuid, $2::uuid, $3::uuid, $4::date, $5::timestamptz, c.*
       from unnest($6::text[], $7::text[], $8::text[], $9::numeric[], $10::text[], $11::text[], $12::text[]) as c
     on conflict (issuer_id, source_id, captured_on, field_key) do nothing
     returning capture_id::text as capture_id`,
    [
      listing.issuer_id,
      listing.listing_id,
      FINVIZ_DEV_CONSENSUS_SOURCE_ID,
      capturedOn,
      retrievedAt.toISOString(),
      cells.map((cell) => cell.field_key),
      cells.map((cell) => cell.raw_label),
      cells.map((cell) => cell.raw_value),
      cells.map((cell) => cell.value),
      cells.map((cell) => cell.unit),
      labels.map((label) => label?.fiscal_period ?? null),
      labels.map((label) => label?.fiscal_period_basis ?? null),
    ],
  );
  return rows.map((row) => row.capture_id);
}

async function reportedPeriods(db: QueryExecutor, issuerId: string): Promise<ReportedPeriods> {
  const { rows } = await db.query<{ period_kind: string; fiscal_year: number; fiscal_period: FiscalPeriod; period_end: string }>(
    `select distinct on (f.period_kind) f.period_kind, f.fiscal_year, f.fiscal_period, f.period_end::text as period_end
       from facts f join sources s on s.source_id = f.source_id
      where f.subject_kind = 'issuer' and f.subject_id = $1 and s.provider = 'sec_edgar'
        and f.period_kind in ('fiscal_y', 'fiscal_q') and f.fiscal_year is not null and f.fiscal_period is not null and f.period_end is not null
        and f.invalidated_at is null and f.superseded_by is null
      order by f.period_kind, f.period_end desc`,
    [issuerId],
  );
  const latest = (kind: string) => {
    const row = rows.find((candidate) => candidate.period_kind === kind);
    return row ? { fiscal_year: row.fiscal_year, fiscal_period: row.fiscal_period, period_end: row.period_end } : null;
  };
  return { annual: latest("fiscal_y"), quarter: latest("fiscal_q") };
}

function parseCells(data: unknown): Cell[] {
  const cells = (data as { cells?: unknown } | null)?.cells;
  if (!Array.isArray(cells) || cells.length === 0) throw providerPayloadError("finviz consensus", "cells");
  return cells.map((cell: Record<string, unknown>) => {
    const text = (key: string) => {
      if (typeof cell[key] !== "string") throw providerPayloadError("finviz consensus", `cell ${key}`);
      return cell[key] as string;
    };
    const period = cell.period ?? null;
    if (period !== null && !PERIODS.includes(period as ConsensusPeriod)) throw providerPayloadError("finviz consensus", "cell period");
    return {
      field_key: text("field_key"),
      raw_label: text("raw_label"),
      raw_value: text("raw_value"),
      value: cell.value === null ? null : text("value"),
      unit: text("unit"),
      period: period as ConsensusPeriod | null,
    };
  });
}
