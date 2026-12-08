// Finviz analyst consensus, captured for the day into consensus_captures: every
// US-listed issuer by capture:consensus (consensus-capture-cli.ts,
// captureConsensus), or one issuer a chat turn names that has none within the
// dossier's window (hydrateIssuerConsensus, #876). Dev only: Finviz is read
// through the dev-providers sidecar.
//
// A ticker that two issuers list, or an issuer with more than one active US
// listing, is never fetched. A capture is dated by the UTC day of its retrieval,
// and a second one the same day inserts nothing.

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

type Listing = { issuer_id: string; listing_id: string; ticker: string; mic: string };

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
  const requested = options.tickers ? all.filter((listing) => options.tickers!.includes(listing.ticker)) : all;
  const { listings, ambiguous } = unambiguousListings(all, requested);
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
  const requested = all.filter((listing) => listing.issuer_id === issuerId);
  if (requested.length === 0) return { status: "empty", reason: "no_us_listing" };
  const { listings: [listing], ambiguous } = unambiguousListings(all, requested);
  return listing ? captureListing(db, sidecar, listing, input.now) : { status: "empty", reason: ambiguous.join("; ") };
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
       select ins.issuer_id::text as issuer_id, l.listing_id::text as listing_id, l.ticker, l.mic
         from listings l join instruments ins on ins.instrument_id = l.instrument_id
        where l.mic = any($1::text[]) and l.active_to is null and ins.asset_type in ('common_stock', 'adr')
     )
     select * from us
      where $2::uuid is null
         or issuer_id = $2::uuid::text
         or ticker in (select ticker from us where issuer_id = $2::uuid::text)
      order by ticker, issuer_id`,
    [US_EQUITY_MICS, issuerId],
  );
  return rows;
}

// Finviz keys its page by ticker alone and the table keys a day's capture by
// issuer, so a ticker two issuers list would write one page under both, and an
// issuer with two listings (share classes with different per-share figures)
// would record whichever one the run asked for that day.
function unambiguousListings(all: ReadonlyArray<Listing>, requested: ReadonlyArray<Listing>): { listings: Listing[]; ambiguous: string[] } {
  const byTicker = Map.groupBy(all, (listing) => listing.ticker);
  const byIssuer = Map.groupBy(all, (listing) => listing.issuer_id);
  const listings: Listing[] = [];
  const ambiguous = new Set<string>();
  for (const listing of requested) {
    const issuers = [...new Set(byTicker.get(listing.ticker)!.map((other) => other.issuer_id))].sort();
    const tickers = [...new Set(byIssuer.get(listing.issuer_id)!.map((other) => other.ticker))].sort();
    if (issuers.length > 1) ambiguous.add(`${listing.ticker}: active US listings belong to more than one issuer (${issuers.join(", ")}); captured for none`);
    else if (byIssuer.get(listing.issuer_id)!.length > 1) ambiguous.add(`${tickers.join(", ")}: issuer ${listing.issuer_id} has more than one active US listing; captured for none`);
    else listings.push(listing);
  }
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
