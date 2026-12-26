// Fetches what a turn's companies lack before the turn reads them: SEC
// filings for a company with none on file, its latest 8-Ks and its latest
// 10-K's segment figures when none recent are (#853), daily bars for one whose
// listing lacks a bar from the last completed regular session or two years of
// them (#940), and the split history of a listing not checked through the cutoff
// (#851), so a ticker named in chat is answered and valued from its own data
// without first opening its page. A turn that charts a YTD window has every company's bars fetched to the
// window's cutoff (#232). With unofficial dev providers on, a company with no
// analyst consensus captured in the dossier's window has Finviz's fetched
// (#876). The fetches run together inside one budget per turn;
// one still running past it keeps running and stores what it gets, and the turn
// answers from what is stored by then. With a company's prices, SPY's are fetched
// the same way when stale, for beta and the market-adjusted earnings reactions
// (loadMarketBars), and SPY is resolved first when no listing of it is on file. A frozen data mode fetches nothing
// (ytd-hydration.ts), SEC is fetched only with a user agent, splits only
// with a Polygon key, and consensus only with the dev-providers sidecar.

import { PUBLIC_SOURCE_SQL } from "../../evidence/src/financial-input-repo.ts";
import { devProvidersBaseUrlFromEnv } from "../../fundamentals/src/dev-providers.ts";
import { secFaceRetryDueSql } from "../../fundamentals/src/sec-balance-absence.ts";
import { splitHistoryCovers, splitReferenceDate } from "../../financial-core/src/split-adjustment.ts";
import { MISLABELED_POLYGON_RANGE_SQL } from "../../market/src/cache-repository.ts";
import { completedSessionsEnd, dailyBarSessionDate, isCompletedSession, lastRegularSessionDate } from "../../market/src/ytd-window.ts";
import { FROZEN_ISSUER_IDS } from "../../shared/src/golden-issuers.ts";
import type { QueryExecutor } from "../../shared/src/http.ts";
import { failed, type Outcome } from "../../shared/src/outcome.ts";
import { labelList, MAX_TURN_SUBJECTS, type ChatTurnEmit } from "./coordinator.ts";
import { benchmarkListing, CONSENSUS_DAYS } from "./dossier-loaders.ts";
import { BENCHMARK_SYMBOL } from "./market-structure-section.ts";
import { companyListings, listingsForComparison, listingTimeZones } from "./perf-block.ts";
import { BAR_HISTORY_YEARS, barsRequestRange, frozenDataMode, marketHydrationOrigin, type HydrationListing } from "./ytd-hydration.ts";

// `listing_id` is the listing the turn named the company by, when it named
// one. A company with no label (an auto-selected peer) is named by its listing.
export type TurnCompany = Readonly<{ issuer_id: string; label?: string; listing_id?: string }>;

// The listing whose split history a company's dossier reads (split-history.ts).
export type SplitListing = Readonly<{ listing_id: string; ticker: string; issuer_id: string }>;

/**
 * Returns the issuers, lowercased, whose filings are still loading (with
 * `pricesOnly`, whose prices are): a fetch still running at the budget, or
 * one that failed within the last minute. What is stored so far is answered
 * from; the answer says the rest is loading.
 */
export type TurnHydrator = (
  companies: ReadonlyArray<TurnCompany>,
  // `ytdCutoff`: the cutoff of the YTD window the turn charts, if it charts one.
  // `pricesOnly`: fetch no filings or split history, as for a price read (#678).
  turn: { emit: ChatTurnEmit; turnId: string; ytdCutoff?: string; pricesOnly?: boolean },
) => Promise<ReadonlySet<string>>;

const BUDGET_MS = 15_000;
const COOLDOWN_MS = 60_000;
// ponytail: an empty answer changes when the market next closes (prices) or
// the company next files (filings) at the earliest; six hours stands in for either.
const EMPTY_COOLDOWN_MS = 6 * 60 * 60_000;
export const DEFAULT_HYDRATION_CACHE_MAX_ENTRIES = 2_048;
export const SEC_FILINGS_MAX_AGE_DAYS = 95;
const NONE: ReadonlySet<string> = new Set();

// One fetch, shared by every key it covers. `outcomes` holds, once it
// settles, each subject's status: the company's for filings, each listing's
// for prices. Only the status: the process keeps every entry, and the rows a
// fetch stored are read back from the database, not from here.
type Fetch = { at: number; settled: Promise<void>; outcomes?: ReadonlyMap<string, Outcome<unknown>["status"]> };

// A settled fetch failed when it failed for any subject: it is retried whole.
function state(entry: Fetch): "running" | "failed" | "done" {
  if (entry.outcomes === undefined) return "running";
  return [...entry.outcomes.values()].includes("failed") ? "failed" : "done";
}

export function createTurnHydrator(deps: {
  db: QueryExecutor;
  env: NodeJS.ProcessEnv;
  fetchFilings(issuerId: string): Promise<Outcome<unknown>>;
  // A company's latest 8-Ks, and its latest 10-K's segment revenue; neither is fetched without its fetch.
  fetchEvents?(issuerId: string): Promise<Outcome<unknown>>;
  fetchSegments?(issuerId: string): Promise<Outcome<unknown>>;
  // A company's analyst consensus for the day (hydrateIssuerConsensus); none is fetched without it.
  fetchConsensus?(issuerId: string): Promise<Outcome<unknown>>;
  // Each listing's outcome.
  fetchBars(origin: string, listings: ReadonlyArray<HydrationListing>, cutoff: string): Promise<ReadonlyMap<string, Outcome<unknown>>>;
  // Records the listing's split history as checked now; none is fetched without it.
  fetchSplits?(listing: SplitListing): Promise<Outcome<unknown>>;
  // Resolves SPY as chat resolves a ticker it names (preResolveSubject, under its discovery cooldown),
  // so resolver discovery stores its listing; SPY only, for beta. None is resolved without it.
  resolveBenchmark?(): Promise<Readonly<{ status: string }>>;
  budgetMs?: number;
  maxCacheEntries?: number;
  now?: () => number;
  logger?: Pick<Console, "warn">;
}): TurnHydrator {
  const now = deps.now ?? Date.now;
  const logger = deps.logger ?? console;
  const maxEntries = Math.max(1, deps.maxCacheEntries ?? DEFAULT_HYDRATION_CACHE_MAX_ENTRIES);
  const fetches = new Map<string, Fetch>();
  const noBarsAt = new Map<string, number>();

  const pruneNoBars = () => {
    const at = now();
    for (const [k, ts] of noBarsAt) {
      if (at - ts >= EMPTY_COOLDOWN_MS) noBarsAt.delete(k);
    }
    for (const k of noBarsAt.keys()) {
      if (noBarsAt.size <= maxEntries) break;
      noBarsAt.delete(k);
    }
  };
  const setNoBars = (key: string, ts: number) => {
    noBarsAt.delete(key);
    noBarsAt.set(key, ts);
    pruneNoBars();
  };

  const pruneFetches = () => {
    const at = now();
    // A failed entry is what retries a fetch that stored only part (`single`), so age never sweeps it.
    for (const [k, entry] of fetches) {
      if (state(entry) === "done" && at - entry.at >= EMPTY_COOLDOWN_MS) {
        fetches.delete(k);
      }
    }
    if (fetches.size <= maxEntries) return;
    const settledKeys = [...fetches.entries()]
      .filter(([, entry]) => state(entry) !== "running")
      .sort((a, b) => a[1].at - b[1].at);
    for (const [k] of settledKeys) {
      if (fetches.size <= maxEntries) break;
      fetches.delete(k);
    }
  };
  const setFetch = (key: string, entry: Fetch) => {
    fetches.delete(key);
    fetches.set(key, entry);
    pruneFetches();
  };

  // A fetch that rejects failed for each of its subjects.
  const start = (keys: ReadonlyArray<string>, subjects: ReadonlyArray<string>, fetch: () => Promise<ReadonlyMap<string, Outcome<unknown>>>): Fetch => {
    const entry: Fetch = { at: now(), settled: Promise.resolve() };
    // The minute runs from when a fetch settles, so one that fails late still cools down.
    entry.settled = fetch().catch((error: unknown) => new Map(subjects.map((id) => [id, failed(error)] as const))).then((outcomes) => {
      const causes = new Set([...outcomes.values()].flatMap((outcome) => (outcome.status === "failed" ? [outcome.cause] : [])));
      if (causes.size > 0) logger.warn("[chat] a fetch for the turn's companies failed; the answer names the gap", ...causes);
      entry.outcomes = new Map([...outcomes].map(([id, outcome]) => [id, outcome.status]));
      entry.at = now();
      pruneFetches();
    });
    for (const key of keys) setFetch(key, entry);
    return entry;
  };
  // The fetch a turn reads for a key: one running, or one a minute ago.
  const current = (key: string): Fetch | undefined => {
    const entry = fetches.get(key);
    return entry && (state(entry) === "running" || now() - entry.at < COOLDOWN_MS) ? entry : undefined;
  };
  // A one-subject fetch is started when `due` or its last fetch failed (it may
  // have stored only part), and one that is running is waited on. One that
  // already settled without satisfying `due` (empty, or a stale-filings refresh
  // with no newer filing on SEC) is not started again for EMPTY_COOLDOWN_MS (#688).
  const single = (key: string, subject: string, due: boolean, fetch: () => Promise<Outcome<unknown>>): Fetch | undefined => {
    const entry = current(key);
    if (entry) return entry;
    const last = fetches.get(key);
    if (last !== undefined && state(last) === "done" && now() - last.at < EMPTY_COOLDOWN_MS) return undefined;
    return due || (last !== undefined && state(last) === "failed")
      ? start([key], [subject], async () => new Map([[subject, await fetch()]]))
      : undefined;
  };

  return async (companies, turn) => {
    pruneFetches();
    pruneNoBars();
    const capped = companies.slice(0, MAX_TURN_SUBJECTS).map((company) => ({ ...company, issuer_id: company.issuer_id.toLowerCase() }));
    const origin = marketHydrationOrigin(deps.env);
    const live = !turn.pricesOnly && !frozenDataMode(deps.env);
    const enabled = { sec: live && Boolean(deps.env.SEC_EDGAR_USER_AGENT?.trim()), dev_providers: live && devProvidersBaseUrlFromEnv(deps.env) !== null };
    const fetchSplits = live && deps.env.POLYGON_API_KEY?.trim() ? deps.fetchSplits : undefined;
    const reads = TURN_READS.flatMap((read) => {
      const fetch = deps[read.dep];
      return fetch && enabled[read.provider] ? [{ ...read, fetch }] : [];
    });
    if (capped.length === 0 || (reads.length === 0 && origin === null && !fetchSplits)) return NONE;
    const ids = capped.map((company) => company.issuer_id);
    const cutoff = turn.ytdCutoff ?? new Date().toISOString();
    const [lacking, listed, unsplit, benchmark] = await Promise.all([
      Promise.all(reads.map((read) => read.lacking(deps.db, ids, cutoff))),
      origin === null ? [] : listingsToPrice(deps.db, capped, cutoff, turn.ytdCutoff === undefined),
      fetchSplits ? listingsWithoutSplits(deps.db, capped, cutoff) : [],
      origin === null || turn.pricesOnly ? [] : benchmarkToPrice(deps.db, cutoff),
    ]);
    // No SPY listing on file: SPY is resolved off the stream, so a later turn fetches its bars.
    const resolveBenchmark = deps.resolveBenchmark;
    if (benchmark === null && resolveBenchmark) {
      single(`resolve:${BENCHMARK_SYMBOL}`, BENCHMARK_SYMBOL, true, async () => {
        const resolution = await resolveBenchmark();
        return resolution.status === "resolved" ? { status: "stored", rows: [resolution] } : { status: "empty", reason: resolution.status };
      });
    }
    const benchmarks = benchmark ?? [];
    // The range a listing is requested over (barsRequestRange).
    const rangeKey = (listing: HydrationListing) => {
      const range = barsRequestRange(cutoff, listing.timeZone);
      return `${listing.id}@${range.start}/${range.end}`;
    };
    const ytdKey = (listings: ReadonlyArray<HydrationListing>) => `ytd:${listings.map(rangeKey).sort((a, b) => a.localeCompare(b)).join(",")}`;
    // A listing the market answered empty for is not asked again for EMPTY_COOLDOWN_MS.
    const held = (listing: HydrationListing) => now() - (noBarsAt.get(rangeKey(listing)) ?? -Infinity) < EMPTY_COOLDOWN_MS;
    const unpriced = listed.filter((listing) => !held(listing));

    // A company is fetched what it lacks on file; one with a fetch running is
    // waited on even once some of what it fetches is stored.
    const filed = reads.map((read, index) => ({
      ...read,
      started: capped.flatMap((company) => {
        const entry = single(`${read.key}:${company.issuer_id}`, company.issuer_id, lacking[index]!.has(company.issuer_id), () => read.fetch(company.issuer_id));
        return entry ? [{ company, entry }] : [];
      }),
    }));
    const splits = unsplit.flatMap((listing) => {
      const entry = single(`splits:${listing.listing_id}`, listing.listing_id, true, () => fetchSplits!(listing));
      return entry ? [{ listing, entry }] : [];
    });
    // A charted YTD window is one fetch of the whole comparison, keyed by the
    // range each listing is requested over: the chart needs every listing's
    // window on one basis, and hydrateYtdBars falls back to the next basis
    // only for the listings it is given. Otherwise each bare listing is its own.
    const units = turn.ytdCutoff === undefined
      ? unpriced.map((listing) => ({ key: `bars:${listing.id}`, listings: [listing] }))
      : unpriced.length === 0 ? [] : [{ key: ytdKey(unpriced), listings: unpriced }];
    const toPrice = (candidates: ReadonlyArray<{ key: string; listings: typeof unpriced }>) => candidates.flatMap((unit) => {
      const entry = current(unit.key);
      return entry === undefined || state(entry) === "running" ? [{ ...unit, entry }] : [];
    });
    // One fetch for every unit due, each listing's empty answer held for EMPTY_COOLDOWN_MS.
    const fetchUnits = (due: ReadonlyArray<{ key: string; listings: typeof unpriced }>) => {
      const dueListings = due.flatMap((unit) => unit.listings);
      return due.length === 0 ? [] : [start(due.map(({ key }) => key), dueListings.map((listing) => listing.id), async () => {
        const outcomes = await deps.fetchBars(origin!, dueListings.map(({ id, timeZone }) => ({ id, timeZone })), cutoff);
        const noBars = dueListings.filter((listing) => outcomes.get(listing.id)?.status === "empty");
        const anyFailed = [...outcomes.values()].some((outcome) => outcome.status === "failed");
        // The listings answered empty are held though another failed. The
        // comparison's next turn leaves them out, so it is the failed rest's
        // key that must still cool down for the minute.
        for (const listing of dueListings) {
          if (noBars.includes(listing)) setNoBars(rangeKey(listing), now());
          else if (!anyFailed) noBarsAt.delete(rangeKey(listing));
        }
        if (anyFailed && turn.ytdCutoff !== undefined && noBars.length > 0) {
          const existing = fetches.get(due[0]!.key);
          if (existing) setFetch(ytdKey(dueListings.filter((listing) => !noBars.includes(listing))), existing);
        }
        return outcomes;
      })];
    };
    const priced = toPrice(units);
    const batch = fetchUnits(priced.filter(({ entry }) => !entry));
    // SPY's own fetch, so one that fails never fails a company's prices. SPY named as a company is fetched as one.
    const benchmarked = toPrice(benchmarks.filter((spy) => !held(spy) && !unpriced.some((listing) => listing.id === spy.id)).map((spy) => ({ key: `bars:${spy.id}`, listings: [spy] })));
    const benchmarkBatch = fetchUnits(benchmarked.filter(({ entry }) => !entry));
    const listingLabel = new Map([...unsplit.map((listing) => [listing.issuer_id, listing.ticker] as const), ...unpriced.map((listing) => [listing.issuer_id, listing.label] as const)]);
    const labelOf = new Map([
      ...capped.map((company) => [company.issuer_id, company.label ?? listingLabel.get(company.issuer_id) ?? company.issuer_id] as const),
      ...benchmarks.map((spy) => [spy.issuer_id, BENCHMARK_SYMBOL] as const),
    ]);
    const splitting = splits.filter(({ entry }) => state(entry) === "running");

    const pricedListings = priced.flatMap(({ listings }) => listings);
    const benchmarkListings = benchmarked.flatMap(({ listings }) => listings);
    const steps = [
      ...filed.map(({ tool_name, noun, label, started }) => {
        const running = started.filter(({ entry }) => state(entry) === "running");
        return { tool_name, noun, label: `${label} ${labelList(running.map(({ company }) => labelOf.get(company.issuer_id)!))}`, fetches: running.map(({ entry }) => entry), subjects: running.map(({ company }) => ({ id: company.issuer_id, issuer_id: company.issuer_id })) };
      }),
      { tool_name: "load_prices", noun: "prices", label: `Loading prices for ${labelList(pricedListings.map((listing) => labelOf.get(listing.issuer_id)!))}`, fetches: [...priced.flatMap(({ entry }) => entry ?? []), ...batch], subjects: pricedListings },
      { tool_name: "load_benchmark", noun: "benchmark prices", label: `Loading ${BENCHMARK_SYMBOL} prices for beta`, fetches: [...benchmarked.flatMap(({ entry }) => entry ?? []), ...benchmarkBatch], subjects: benchmarkListings },
      { tool_name: "load_splits", noun: "split history", label: `Checking split history for ${labelList(splitting.map(({ listing }) => labelOf.get(listing.issuer_id)!))}`, fetches: splitting.map(({ entry }) => entry), subjects: splitting.map(({ listing }) => ({ id: listing.listing_id, issuer_id: listing.issuer_id })) },
    ].filter((step) => step.fetches.length > 0).map((step) => ({ ...step, tool_call_id: `${step.tool_name}-${turn.turnId}` }));
    for (const { tool_call_id, tool_name, label } of steps) turn.emit("tool.started", { tool_call_id, tool_name, label });

    if (steps.length > 0) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        Promise.all(steps.flatMap((step) => step.fetches.map((fetch) => fetch.settled))),
        new Promise<void>((resolve) => { timer = setTimeout(resolve, deps.budgetMs ?? BUDGET_MS); }),
      ]);
      clearTimeout(timer);
    }

    for (const { tool_call_id, tool_name, noun, label, fetches: done, subjects } of steps) {
      // A fetch that stored nothing for a company failed for it, and says which
      // (#665, #688); one that failed in part names none, as it is retried whole.
      const empty = subjects.filter((subject) => done.some((fetch) => state(fetch) === "done" && fetch.outcomes?.get(subject.id) === "empty"));
      const status = done.some((fetch) => state(fetch) === "running") ? "still_loading" : done.every((fetch) => state(fetch) === "done") && empty.length === 0 ? "ok" : "failed";
      const shown = status !== "still_loading" && empty.length > 0 ? `No ${noun} found for ${labelList(empty.map((subject) => labelOf.get(subject.issuer_id)!))}` : label;
      turn.emit("tool.completed", { tool_call_id, tool_name, label: shown, status });
    }
    if (turn.pricesOnly) {
      return new Set(units.filter(({ key }) => fetches.has(key) && state(fetches.get(key)!) !== "done").flatMap(({ listings }) => listings.map((listing) => listing.issuer_id)));
    }
    // Only filings count toward the "Filings for X are still loading" note;
    // 8-K, segment and consensus fetches show their own status on the stream steps.
    return new Set(filed.filter(({ dep }) => dep === "fetchFilings").flatMap(({ started }) => started.filter(({ entry }) => state(entry) !== "done").map(({ company }) => company.issuer_id)));
  };
}

type Lacking = (db: QueryExecutor, issuerIds: ReadonlyArray<string>, cutoff: string) => Promise<ReadonlySet<string>>;

// What a turn fetches for a company, each when the company lacks it on file
// and its provider is enabled, in the order the stream shows them; `dep` names its fetch.
const TURN_READS: ReadonlyArray<Readonly<{
  dep: "fetchFilings" | "fetchEvents" | "fetchSegments" | "fetchConsensus";
  provider: "sec" | "dev_providers";
  key: string;
  tool_name: string;
  noun: string;
  label: string;
  lacking: Lacking;
}>> = [
  { dep: "fetchFilings", provider: "sec", key: "sec", tool_name: "fetch_filings", noun: "filings", label: "Fetching filings for", lacking: issuersWithoutFilings },
  { dep: "fetchEvents", provider: "sec", key: "8k", tool_name: "fetch_events", noun: "recent 8-K filings", label: "Fetching recent 8-K filings for", lacking: issuersWithoutRecent8k },
  // A 10-K read again may hold nothing new, so its empty answer says no new figures, not none.
  { dep: "fetchSegments", provider: "sec", key: "segments", tool_name: "fetch_segments", noun: "new segment figures", label: "Fetching segment figures for", lacking: issuersWithoutSegments },
  { dep: "fetchConsensus", provider: "dev_providers", key: "consensus", tool_name: "fetch_consensus", noun: "analyst consensus", label: "Fetching analyst consensus for", lacking: issuersWithoutConsensus },
];

// Each company's listing the chart and dossier price read (perf-block.ts
// priceListingsForTurn): the one the turn named, else its first active by
// ticker at the cutoff; with `staleOnly`, only a listing without a usable daily
// bar on or after the last completed regular session (matching loadLatestPrice)
// in a range that starts BAR_HISTORY_YEARS back, as barsRequestRange's do. A
// range that starts later, as one-year fetches did, is fetched once more for
// two years of bars; one that starts two years back but holds fewer bars, as a
// recent listing's does, was already asked for them and is not.
async function listingsToPrice(
  db: QueryExecutor,
  companies: ReadonlyArray<TurnCompany>,
  cutoff: string,
  staleOnly: boolean,
): Promise<Array<HydrationListing & { issuer_id: string; label: string }>> {
  const ids = companies.map((company) => company.issuer_id);
  const named = new Map(companies.flatMap((company) => (company.listing_id ? [[company.issuer_id, { listing_id: company.listing_id.toLowerCase(), label: company.label ?? company.listing_id }] as const] : [])));
  const listed = [...listingsForComparison(ids, named, await companyListings(db, ids, cutoff))]
    .flatMap(([issuer_id, listing]) => (listing.listing_id ? [{ issuer_id, id: listing.listing_id, label: listing.label, timezone: listing.timezone }] : []));
  if (listed.length === 0) return [];
  // An active listing came with its time zone; only a named one is read for it.
  const unzoned = listed.filter((listing) => listing.timezone === undefined);
  const zones = unzoned.length === 0 ? new Map<string, string>() : await listingTimeZones(db, unzoned);
  const withZones = listed.map(({ timezone, ...listing }) => ({ ...listing, timeZone: timezone ?? zones.get(listing.id) ?? "UTC" }));
  return staleOnly ? staleListings(db, withZones, cutoff) : withZones;
}

// SPY's listing when its bars are stale as a company's are (staleListings), labelled by its own id; null with none on file.
async function benchmarkToPrice(db: QueryExecutor, cutoff: string): Promise<Array<HydrationListing & { issuer_id: string; label: string }> | null> {
  const spy = await benchmarkListing(db, cutoff);
  return spy === undefined ? null : staleListings(db, [{ id: spy.id, timeZone: spy.timezone, issuer_id: spy.id, label: BENCHMARK_SYMBOL }], cutoff);
}

// The listings without a usable daily bar on or after the last completed regular session (listingsToPrice). Only
// split-adjusted ranges count: every two-year read (market structure, beta, reactions, window closes) reads that basis.
async function staleListings<T extends HydrationListing>(db: QueryExecutor, withZones: ReadonlyArray<T>, cutoff: string): Promise<T[]> {
  const { rows } = await db.query<{ listing_id: string; ts: Date | string; fetched_at: Date | string }>(
    `select listing_id, ts, fetched_at
       from (
         select listing.id::text as listing_id, b.ts, r.fetched_at,
                row_number() over (partition by listing.id, r.bar_range_id order by b.ts desc) as rn
           from unnest($1::uuid[], $2::timestamptz[]) as listing(id, completed_end)
           join market_bar_ranges r on r.listing_id = listing.id
           join market_bars b on b.bar_range_id = r.bar_range_id
           join sources s on s.source_id = r.source_id
          where r.interval = '1d'
            and r.adjustment_basis = 'split_adjusted'
            and not ${MISLABELED_POLYGON_RANGE_SQL.replaceAll("source_id", "r.source_id").replaceAll("adjustment_basis", "r.adjustment_basis")}
            and r.range_start <= $3::timestamptz - interval '${BAR_HISTORY_YEARS} years'
            and r.as_of <= $3::timestamptz
            and b.ts <= $3::timestamptz
            and b.ts < listing.completed_end
            and s.user_id is null
       ) ranked
      where rn <= 2`,
    [
      withZones.map((listing) => listing.id),
      withZones.map((listing) => completedSessionsEnd(cutoff, listing.timeZone)),
      cutoff,
    ],
  );
  const zoneByListing = new Map(withZones.map((listing) => [listing.id, listing.timeZone]));
  const latestDateByListing = new Map<string, string>();
  for (const row of rows) {
    const timeZone = zoneByListing.get(row.listing_id);
    if (timeZone === undefined) continue;
    const barIso = row.ts instanceof Date ? row.ts.toISOString() : String(row.ts);
    const fetchedIso = row.fetched_at instanceof Date ? row.fetched_at.toISOString() : String(row.fetched_at);
    const tradeDate = dailyBarSessionDate(barIso, timeZone);
    // A bar fetched while its session was open was still forming: an intraday chart fetch stores today's.
    if (!isCompletedSession(barIso, cutoff, timeZone) || !isCompletedSession(barIso, fetchedIso, timeZone)) continue;
    const prev = latestDateByListing.get(row.listing_id);
    if (prev === undefined || tradeDate > prev) latestDateByListing.set(row.listing_id, tradeDate);
  }
  return withZones.filter((listing) => {
    const latest = latestDateByListing.get(listing.id);
    if (latest === undefined) return true;
    return latest < lastRegularSessionDate(cutoff, listing.timeZone);
  });
}

// Each company's one common-stock listing active at the cutoff (the named one,
// when the turn named one) whose split history was not checked through it, as
// the dossier reads it (loadSubjectSplitHistory, splitHistoryCovers). A
// company with more than one has no split history the dossier can read.
async function listingsWithoutSplits(
  db: QueryExecutor,
  companies: ReadonlyArray<TurnCompany>,
  cutoff: string,
): Promise<SplitListing[]> {
  const { rows } = await db.query<SplitListing & { timezone: string; checked_at: Date | null }>(
    `select issuer_id, listing_id, ticker, timezone, checked_at
       from (select r.issuer_id::text as issuer_id, l.listing_id::text as listing_id, l.ticker, l.timezone, c.checked_at,
                    count(*) over (partition by r.issuer_id) as listings
               from unnest($1::uuid[], $2::uuid[]) as r(issuer_id, listing_id)
               join instruments i on i.issuer_id = current_issuer_id(r.issuer_id) and i.asset_type = 'common_stock'
               join listings l on l.instrument_id = i.instrument_id and (r.listing_id is null or l.listing_id = r.listing_id)
               left join listing_split_coverage c on c.listing_id = l.listing_id
              where (l.active_from is null or l.active_from <= $3::timestamptz)
                and (l.active_to is null or l.active_to > $3::timestamptz)) split_listing
      where listings = 1`,
    [companies.map((company) => company.issuer_id), companies.map((company) => company.listing_id?.toLowerCase() ?? null), cutoff],
  );
  return rows
    .filter((row) => row.checked_at === null || !splitHistoryCovers(row.checked_at.toISOString(), splitReferenceDate(cutoff, row.timezone), row.timezone))
    .map(({ listing_id, ticker, issuer_id }) => ({ listing_id, ticker, issuer_id }));
}

const SEC_REFRESH_COOLDOWN_HOURS = 6;

export async function issuersWithoutFilings(
  db: Pick<QueryExecutor, "query">,
  issuerIds: ReadonlyArray<string>,
  cutoff: string,
): Promise<Set<string>> {
  if (issuerIds.length === 0) return new Set();
  const staleCutoffDate = new Date(Date.parse(cutoff) - SEC_FILINGS_MAX_AGE_DAYS * 86_400_000).toISOString().slice(0, 10);
  const { rows } = await db.query<{ issuer_id: string }>(
    `select issuer.id::text as issuer_id
       from unnest($1::uuid[]) as issuer(id)
      where not exists (
              select 1 from facts f join sources s on s.source_id = f.source_id
               where f.subject_kind = 'issuer'
                 and f.subject_id = any(issuer_family_ids(issuer.id))
                 and f.fiscal_year is not null
                 and ${PUBLIC_SOURCE_SQL}
            )
         or (
              not (lower(issuer.id::text) = any($4::text[]))
              and exists (
                select 1
                  from facts f
                  join metrics m on m.metric_id = f.metric_id
                  join sources s on s.source_id = f.source_id
                 where f.subject_kind = 'issuer'
                   and f.subject_id = any(issuer_family_ids(issuer.id))
                   and m.metric_key = 'shares_outstanding'
                   and f.period_end is not null
                   and ${PUBLIC_SOURCE_SQL}
                having max(f.period_end) < $3::date
                   and max(f.as_of) <= $2::timestamptz - interval '${SEC_REFRESH_COOLDOWN_HOURS} hours'
              )
            )
         -- An outage kept the newest 10-K's balance sheet unread, so its total debt is withheld (#886).
         or (not (lower(issuer.id::text) = any($4::text[])) and ${secFaceRetryDueSql("issuer.id", "$2::timestamptz")})`,
    [issuerIds, cutoff, staleCutoffDate, [...FROZEN_ISSUER_IDS]],
  );
  return new Set(rows.map((row) => row.issuer_id.toLowerCase()));
}

// The companies with no 8-K filed in the 100 days to the cutoff on file: a
// listed company files one at least with each quarter's results. Frozen golden
// issuers are never hydrated from live SEC, so skip them here.
async function issuersWithoutRecent8k(db: Pick<QueryExecutor, "query">, issuerIds: ReadonlyArray<string>, cutoff: string): Promise<Set<string>> {
  const live = issuerIds.filter((id) => !FROZEN_ISSUER_IDS.has(id));
  if (live.length === 0) return new Set();
  const { rows } = await db.query<{ issuer_id: string }>(
    `select issuer.id::text as issuer_id
       from unnest($1::uuid[]) as issuer(id)
      where not exists (select 1 from mentions m join documents d on d.document_id = m.document_id
                         where m.subject_kind = 'issuer' and m.subject_id = any(issuer_family_ids(issuer.id))
                           and d.kind = 'filing' and d.title in ('8-K', '8-K/A') and d.deleted_at is null
                           and d.published_at > $2::timestamptz - interval '100 days')`,
    [live, cutoff],
  );
  return new Set(rows.map((row) => row.issuer_id.toLowerCase()));
}

// The companies whose segment figures from a 10-K that defined its segments in
// the 15 months to the cutoff lack business revenue, or both segment operating
// income and geographic revenue, as a 10-K read before those two were read
// does: after 15 months a newer 10-K is due, and before it the same 10-K is
// read again (hydrateSecIssuerSegments stores what it lacks). Either newer
// kind on file shows the 10-K was read for both. Frozen golden issuers are
// skipped, as above.
// ponytail: a 10-K that states neither is read again each EMPTY_COOLDOWN_MS a
// turn names its company; recording which extraction read an accession is the
// upgrade if SEC load matters.
async function issuersWithoutSegments(db: Pick<QueryExecutor, "query">, issuerIds: ReadonlyArray<string>, cutoff: string): Promise<Set<string>> {
  const live = issuerIds.filter((id) => !FROZEN_ISSUER_IDS.has(id));
  if (live.length === 0) return new Set();
  const { rows } = await db.query<{ issuer_id: string }>(
    `with recent as (
       select issuer.id as issuer_id, sg.segment_id, sg.axis
         from unnest($1::uuid[]) as issuer(id)
         join segments sg on sg.issuer_id = any(issuer_family_ids(issuer.id))
        where sg.definition_as_of > $2::timestamptz - interval '15 months'
     )
     select issuer.id::text as issuer_id
       from unnest($1::uuid[]) as issuer(id)
      where not exists (select 1 from recent r where r.issuer_id = issuer.id and r.axis = 'business')
         or not exists (select 1 from recent r
                         where r.issuer_id = issuer.id
                           and (r.axis = 'geography'
                                or exists (select 1 from facts f join metrics m on m.metric_id = f.metric_id and m.metric_key = 'operating_income'
                                            where f.subject_kind = 'segment' and f.subject_id = r.segment_id)))`,
    [live, cutoff],
  );
  return new Set(rows.map((row) => row.issuer_id.toLowerCase()));
}

// The companies with no analyst consensus captured in the window the dossier
// reads (loadIssuerConsensus): on a UTC day from CONSENSUS_DAYS before the
// cutoff to the cutoff's, retrieved by it. Frozen golden issuers are skipped.
async function issuersWithoutConsensus(db: Pick<QueryExecutor, "query">, issuerIds: ReadonlyArray<string>, cutoff: string): Promise<Set<string>> {
  const live = issuerIds.filter((id) => !FROZEN_ISSUER_IDS.has(id));
  if (live.length === 0) return new Set();
  const { rows } = await db.query<{ issuer_id: string }>(
    `select issuer.id::text as issuer_id
       from unnest($1::uuid[]) as issuer(id)
      where not exists (select 1 from consensus_captures c join sources s on s.source_id = c.source_id
                         where c.issuer_id = any(issuer_family_ids(issuer.id)) and s.user_id is null
                           and c.captured_on <= ($2::timestamptz at time zone 'UTC')::date
                           and c.captured_on >= ($2::timestamptz at time zone 'UTC')::date - $3::int
                           and c.retrieved_at <= $2::timestamptz)`,
    [live, cutoff, CONSENSUS_DAYS],
  );
  return new Set(rows.map((row) => row.issuer_id.toLowerCase()));
}
