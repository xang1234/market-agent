import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { bootstrapDatabase, connectedClient, connectedPool, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import { createDocument } from "../../evidence/src/document-repo.ts";
import { createMention } from "../../evidence/src/mention-repo.ts";
import { ephemeralRawBlobIdForSource } from "../../evidence/src/object-store.ts";
import { hydrateIssuerRecent8k } from "../../evidence/src/sec-8k-backfill.ts";
import { filingArchiveUrl, type FetchFilingInput } from "../../evidence/src/sec-edgar.ts";
import { createSource } from "../../evidence/src/source-repo.ts";
import type { QueryExecutor } from "../../evidence/src/types.ts";
import { FINVIZ_DEV_CONSENSUS_SOURCE_ID } from "../../fundamentals/src/provider-sources.ts";
import type { SecEdgarFetcher } from "../../fundamentals/src/sec-edgar.ts";
import { hydrateSecIssuerLatestYears } from "../../fundamentals/src/sec-facts-repository.ts";
import { hydrateSecIssuerSegments } from "../../fundamentals/src/sec-segment-revenue.ts";
import { secFetched } from "../../fundamentals/test/fakes.ts";
import { canonicalizeProviderBarRange, zonedDateStartUtcIso } from "../../market/src/range-canonicalization.ts";
import { syncListingSplits } from "../../market/src/split-repository.ts";
import { lastRegularSessionDate } from "../../market/src/ytd-window.ts";
import { GOLDEN_ISSUER_IDS } from "../../shared/src/golden-issuers.ts";
import { failed, type Outcome } from "../../shared/src/outcome.ts";
import { loadBalanceComponentPresence, loadBalanceFaceReads, loadIssuerEvents, loadIssuerFacts, loadIssuerSegments, loadMarketBars, loadRecentCatalysts, loadTurnDossier } from "../src/dossier-loaders.ts";
import { buildTurnDossier, renderDossierMarkdown, type DossierEntry } from "../src/dossier.ts";
import { marketStructure, reactionMarket } from "../src/market-structure-section.ts";
import { createTurnHydrator, issuersWithoutFilings, type SplitListing } from "../src/turn-hydration.ts";
import { barsRequestRange, hydrateYtdBars, type HydrationListing } from "../src/ytd-hydration.ts";
import { NVDA, OTHER_USER, seedNvdaRows, USER_ID, type Db } from "./dossier-db-fixtures.ts";
import { companyRead, LISTING as FIXTURE_LISTING, ok, PRICE_SOURCE } from "./dossier-fixtures.ts";
import { GOLDEN_AS_OF, seedGoldenDataset } from "./golden/dataset.ts";

const IDS = {
  issuerA: "4f000000-0000-4000-8000-0000000000a1",
  issuerB: "4f000000-0000-4000-8000-0000000000a2",
  grossProfit: "4f000000-0000-4000-8000-0000000000b2",
  sourceV1: "4f000000-0000-4000-8000-0000000000c1",
  grossProfit2023: "4f000000-0000-4000-8000-0000000000d4",
} as const;

// Two companies with filings on file: each has a fiscal-year fact from a public filing.
async function hydrationDatabase(t: TestContext, prefix: string) {
  const { databaseUrl } = await bootstrapDatabase(t, prefix);
  const db = await connectedClient(t, databaseUrl);
  const pool = await connectedPool(t, databaseUrl);
  await db.query(`
    insert into issuers (issuer_id, legal_name) values ('${IDS.issuerA}', 'Alpha Industries Inc.'), ('${IDS.issuerB}', 'Beta Holdings Corp.');
    insert into metrics (metric_id, metric_key, display_name, unit_class, aggregation, interpretation, canonical_source_class)
      values ('${IDS.grossProfit}', 'gross_profit', 'Gross profit', 'currency', 'sum', 'higher_is_better', 'gaap');
    insert into sources (source_id, provider, kind, trust_tier, license_class, retrieved_at, content_hash, user_id)
      values ('${IDS.sourceV1}', 'sec_edgar', 'filing', 'primary', 'public', '2024-02-01T00:00:00Z', 'sha256:${"1".repeat(64)}', null);
    insert into facts (fact_id, subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period,
                       value_num, unit, currency, scale, as_of, reported_at, observed_at, source_id, method, verification_status,
                       freshness_class, coverage_level, confidence)
      values ('${IDS.grossProfit2023}', 'issuer', '${IDS.issuerA}', '${IDS.grossProfit}', 'fiscal_y', '2023-01-01', '2023-12-31', 2023, 'FY',
              169148000000, 'currency', 'USD', 1, '2024-02-01T00:00:00Z', '2024-01-10T00:00:00Z', '2024-02-01T00:00:00Z', '${IDS.sourceV1}',
              'reported', 'authoritative', 'filing_time', 'full', 1);
  `);
  await db.query(
    `insert into facts
     select (jsonb_populate_record(null::facts, to_jsonb(f) || jsonb_build_object('fact_id', gen_random_uuid(), 'subject_id', $1::uuid))).*
       from facts f where f.fact_id = $2`,
    [IDS.issuerB, IDS.grossProfit2023],
  );
  return { db, pool };
}

const LIVE = { SEC_EDGAR_USER_AGENT: "test-agent", MARKET_ORIGIN: "http://market.test" };
// Unofficial dev providers on, as `npm run dev` with the sidecar (#876).
const DEV = { ENABLE_UNOFFICIAL_DEV_PROVIDERS: "true", DEV_PROVIDERS_ORIGIN: "http://dev-providers.test" };
// A listed company with no filings or bars on file.
const ZETA = "4f000000-0000-4000-8000-0000000000e0";
const LISTING = "4f000000-0000-4000-8000-0000000000e1";
const STORED: Outcome<unknown> = { status: "stored", rows: [{}] };
const EMPTY: Outcome<unknown> = { status: "empty", reason: "missing_coverage" };
// A price fetch's outcomes when the market has no bars for `noBars`.
const barsOutcomes = (listings: ReadonlyArray<HydrationListing>, noBars: ReadonlyArray<string> = []) =>
  new Map(listings.map((listing) => [listing.id, noBars.includes(listing.id) ? EMPTY : STORED]));

function recorder() {
  const events: Array<Record<string, unknown>> = [];
  return { events, turn: { turnId: "t1", emit: ((type: string, payload: Record<string, unknown> = {}) => { events.push({ type, ...payload }); return {} as never; }) } };
}

test("turn hydration", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for turn hydration coverage");
    return;
  }
  const { db, pool } = await hydrationDatabase(t, "turn-hydration");
  await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'Zeta Corp.', '9999001')`, [ZETA]);
  await db.query(`insert into instruments (instrument_id, issuer_id, asset_type) values ($1, $1, 'common_stock')`, [ZETA]);
  await db.query(`insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone) values ($1, $2, 'XNAS', 'ZETA', 'USD', 'America/New_York')`, [LISTING, ZETA]);
  await db.query(
    `insert into sources (source_id, provider, kind, canonical_url, trust_tier, license_class, retrieved_at)
     values ($1, 'finviz_dev_consensus', 'reference_data', 'https://finviz.com', 'tertiary', 'free_dev', '2000-01-01T00:00:00Z') on conflict do nothing`,
    [FINVIZ_DEV_CONSENSUS_SOURCE_ID],
  );

  const fakes = (options: { filings?: (issuerId: string) => Promise<Outcome<unknown>> } = {}) => {
    const sec: string[] = [];
    const bars: Array<{ origin: string; listings: ReadonlyArray<HydrationListing> }> = [];
    return {
      sec,
      bars,
      fetchFilings: async (issuerId: string) => {
        sec.push(issuerId);
        return (await options.filings?.(issuerId)) ?? EMPTY;
      },
      fetchBars: async (origin: string, listings: ReadonlyArray<HydrationListing>) => {
        bars.push({ origin, listings });
        return barsOutcomes(listings);
      },
    };
  };

  // Files a fiscal-year fact for ZETA, as a fetch that found its filings would; resolves to its removal.
  const fileZeta = async () => {
    const { rows } = await db.query(
      `insert into facts
       select (jsonb_populate_record(null::facts, to_jsonb(f) || jsonb_build_object('fact_id', gen_random_uuid(), 'subject_id', $1::uuid))).*
         from facts f where f.fact_id = $2
       returning fact_id::text`,
      [ZETA, IDS.grossProfit2023],
    );
    return async () => { await db.query(`delete from facts where fact_id = $1`, [rows[0].fact_id]); };
  };

  await t.test("fetches filings and prices only for the companies that lack them, and says so on the stream", async (st) => {
    const fetch = fakes({ filings: async () => { st.after(await fileZeta()); return STORED; } });
    const hydrate = createTurnHydrator({ db: pool, env: LIVE, ...fetch });
    const { events, turn } = recorder();
    const loading = await hydrate([{ issuer_id: IDS.issuerA, label: "AAA" }, { issuer_id: ZETA, label: "ZETA" }], turn);
    assert.deepEqual(fetch.sec, [ZETA]);
    assert.deepEqual(fetch.bars, [{ origin: "http://market.test", listings: [{ id: LISTING, timeZone: "America/New_York" }] }]);
    assert.deepEqual([...loading], []);
    assert.deepEqual(events, [
      { type: "tool.started", tool_call_id: "fetch_filings-t1", tool_name: "fetch_filings", label: "Fetching filings for ZETA" },
      { type: "tool.started", tool_call_id: "load_prices-t1", tool_name: "load_prices", label: "Loading prices for ZETA" },
      { type: "tool.completed", tool_call_id: "fetch_filings-t1", tool_name: "fetch_filings", label: "Fetching filings for ZETA", status: "ok" },
      { type: "tool.completed", tool_call_id: "load_prices-t1", tool_name: "load_prices", label: "Loading prices for ZETA", status: "ok" },
    ]);
  });

  await t.test("a company already on file is not fetched again, and the stream says nothing", async () => {
    const fetch = fakes();
    const { events, turn } = recorder();
    await createTurnHydrator({ db: pool, env: LIVE, ...fetch })([{ issuer_id: IDS.issuerA, label: "AAA" }, { issuer_id: IDS.issuerB, label: "BBB" }], turn);
    assert.deepEqual([fetch.sec, fetch.bars, events], [[], [], []]);
  });

  await t.test("fetches for at most five companies a turn", async () => {
    const fetch = fakes();
    const unknown = Array.from({ length: 7 }, () => randomUUID());
    await createTurnHydrator({ db: pool, env: LIVE, ...fetch })(unknown.map((issuer_id, index) => ({ issuer_id, label: `C${index}` })), recorder().turn);
    assert.deepEqual(fetch.sec, unknown.slice(0, 5));
  });

  await t.test("a fetch past the turn's budget leaves its company still loading, and a later turn waits on it rather than fetching again", async () => {
    let finish!: () => void;
    const fetch = fakes({ filings: () => new Promise((resolve) => { finish = () => resolve(STORED); }) });
    const hydrate = createTurnHydrator({ db: pool, env: { SEC_EDGAR_USER_AGENT: "test-agent" }, ...fetch, budgetMs: 30 });
    const first = recorder();
    const started = Date.now();
    assert.deepEqual([...await hydrate([{ issuer_id: ZETA, label: "ZETA" }], first.turn)], [ZETA]);
    assert.ok(Date.now() - started < 5_000);
    assert.deepEqual(first.events.at(-1), { type: "tool.completed", tool_call_id: "fetch_filings-t1", tool_name: "fetch_filings", label: "Fetching filings for ZETA", status: "still_loading" });
    assert.deepEqual([...await hydrate([{ issuer_id: ZETA.toUpperCase(), label: "ZETA" }], recorder().turn)], [ZETA]);
    finish();
    assert.deepEqual(fetch.sec, [ZETA]);
  });

  await t.test("a fetch still running reads still loading once some of its years are stored, and settles to filed", async () => {
    let finish!: () => void;
    const fetch = fakes({ filings: () => new Promise((resolve) => { finish = () => resolve(STORED); }) });
    const deps = { db: pool, env: { SEC_EDGAR_USER_AGENT: "test-agent" }, ...fetch, budgetMs: 30 };
    const hydrate = createTurnHydrator(deps);
    assert.deepEqual([...await hydrate([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn)], [ZETA]);
    const unfile = await fileZeta();
    try {
      const pending = recorder();
      assert.deepEqual([...await hydrate([{ issuer_id: ZETA, label: "ZETA" }], pending.turn)], [ZETA]);
      assert.equal(pending.events.at(-1)!.status, "still_loading");
      finish();
      // The fetch settles once it reads back what it stored; this turn waits for that.
      deps.budgetMs = 60_000;
      assert.deepEqual([...await hydrate([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn)], []);
      const settled = recorder();
      assert.deepEqual([...await hydrate([{ issuer_id: ZETA, label: "ZETA" }], settled.turn)], []);
      assert.deepEqual([fetch.sec, settled.events], [[ZETA], []]);
    } finally {
      await unfile();
    }
  });

  await t.test("a company whose fetch failed reads still loading, and is not fetched again within a minute", async () => {
    let clock = 1_000_000;
    const fetch = fakes({ filings: async () => { throw new Error("sec_edgar: HTTP 503"); } });
    const warnings: unknown[] = [];
    const hydrate = createTurnHydrator({ db: pool, env: { SEC_EDGAR_USER_AGENT: "test-agent" }, ...fetch, now: () => clock, logger: { warn: (message: unknown) => warnings.push(message) } });
    const first = recorder();
    assert.deepEqual([...await hydrate([{ issuer_id: ZETA, label: "ZETA" }], first.turn)], [ZETA]);
    assert.equal(first.events.at(-1)!.status, "failed");
    clock += 59_999;
    const cooling = recorder();
    assert.deepEqual([...await hydrate([{ issuer_id: ZETA, label: "ZETA" }], cooling.turn)], [ZETA]);
    assert.deepEqual([fetch.sec, cooling.events], [[ZETA], []]);
    clock += 1;
    await hydrate([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
    assert.deepEqual(fetch.sec, [ZETA, ZETA]);
    assert.deepEqual(warnings, ["[chat] a fetch for the turn's companies failed; the answer names the gap", "[chat] a fetch for the turn's companies failed; the answer names the gap"]);
  });

  await t.test("a fetch that fails late cools down for a minute from its failure, not its start", async () => {
    let clock = 2_000_000;
    let fail!: (error: Error) => void;
    const fetch = fakes({ filings: () => new Promise((_, reject) => { fail = reject; }) });
    const hydrate = createTurnHydrator({ db: pool, env: { SEC_EDGAR_USER_AGENT: "test-agent" }, ...fetch, now: () => clock, budgetMs: 1, logger: { warn: () => {} } });
    await hydrate([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
    clock += 50_000;
    fail(new Error("sec_edgar: HTTP 503"));
    await new Promise((resolve) => setImmediate(resolve));
    clock += 30_000;
    await hydrate([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
    assert.deepEqual(fetch.sec, [ZETA], "30s after a failure at 50s, the company is still cooling");
  });

  await t.test("a filings fetch that stores nothing reads failed and says so, and is not repeated for six hours (#688)", async () => {
    let clock = 3_000_000;
    const fetch = fakes();
    const hydrate = createTurnHydrator({ db: pool, env: { SEC_EDGAR_USER_AGENT: "test-agent" }, ...fetch, now: () => clock });
    const { events, turn } = recorder();
    assert.deepEqual([...await hydrate([{ issuer_id: ZETA, label: "ZETA" }], turn)], [], "not still loading: the answer says no filings are on file");
    assert.deepEqual(events, [
      { type: "tool.started", tool_call_id: "fetch_filings-t1", tool_name: "fetch_filings", label: "Fetching filings for ZETA" },
      { type: "tool.completed", tool_call_id: "fetch_filings-t1", tool_name: "fetch_filings", label: "No filings found for ZETA", status: "failed" },
    ]);
    clock += 61_000;
    const later = recorder();
    assert.deepEqual([...await hydrate([{ issuer_id: ZETA, label: "ZETA" }], later.turn)], []);
    assert.deepEqual([fetch.sec, later.events], [[ZETA], []], "a minute on, a company SEC had no filings for is not fetched again");
    clock += 6 * 60 * 60_000;
    await hydrate([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
    assert.deepEqual(fetch.sec, [ZETA, ZETA], "six hours on, it is");
  });

  await t.test("fetches prices for the listing the turn named, not the company's first by ticker, and the first for a company named without one", async () => {
    const named = randomUUID();
    await db.query(`insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone) values ($1, $2, 'XLON', 'ZZZZ', 'GBP', 'Europe/London')`, [named, ZETA]);
    try {
      const fetch = fakes();
      await createTurnHydrator({ db: pool, env: { MARKET_ORIGIN: "http://market.test" }, ...fetch })([{ issuer_id: ZETA, label: "ZZZZ", listing_id: named }], recorder().turn);
      assert.deepEqual(fetch.bars.map((call) => call.listings), [[{ id: named, timeZone: "Europe/London" }]]);
      const unnamed = fakes();
      await createTurnHydrator({ db: pool, env: { MARKET_ORIGIN: "http://market.test" }, ...unnamed })([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
      assert.deepEqual(unnamed.bars.map((call) => call.listings), [[{ id: LISTING, timeZone: "America/New_York" }]]);
    } finally {
      await db.query(`delete from listings where listing_id = $1`, [named]);
    }
  });

  await t.test("a price fetch that comes back with no bars reads failed and says so, and is not repeated for six hours (#665)", async () => {
    let clock = 1_000_000;
    const calls: string[][] = [];
    const hydrate = createTurnHydrator({
      db: pool,
      env: { MARKET_ORIGIN: "http://market.test" },
      now: () => clock,
      fetchFilings: async () => EMPTY,
      fetchBars: async (_origin, listings) => {
        calls.push(listings.map((listing) => listing.id));
        return barsOutcomes(listings, listings.map((listing) => listing.id));
      },
    });
    const { events, turn } = recorder();
    await hydrate([{ issuer_id: ZETA, label: "ZETA" }], turn);
    assert.deepEqual(events, [
      { type: "tool.started", tool_call_id: "load_prices-t1", tool_name: "load_prices", label: "Loading prices for ZETA" },
      { type: "tool.completed", tool_call_id: "load_prices-t1", tool_name: "load_prices", label: "No prices found for ZETA", status: "failed" },
    ]);
    clock += 61_000;
    const later = recorder();
    await hydrate([{ issuer_id: ZETA, label: "ZETA" }], later.turn);
    assert.deepEqual([calls, later.events], [[[LISTING]], []], "a minute on, a listing the market has no bars for is not fetched again");
    clock += 6 * 60 * 60_000;
    await hydrate([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
    assert.deepEqual(calls, [[LISTING], [LISTING]], "six hours on, it is");
    // The answer was for the range asked: a window to another cutoff is still fetched.
    await hydrate([{ issuer_id: ZETA, label: "ZETA" }], { ...recorder().turn, ytdCutoff: "2026-06-30T21:00:00.000Z" });
    assert.deepEqual(calls, [[LISTING], [LISTING], [LISTING]]);
  });

  await t.test("a price read fetches no filings, and names the companies whose prices could not be loaded just now (#678)", async () => {
    const fetch = fakes();
    const failing = createTurnHydrator({ db: pool, env: LIVE, ...fetch, fetchBars: async () => { throw new Error("the market could not answer for ZETA (rate_limited) just now"); }, logger: { warn: () => {} } });
    const loading = await failing([{ issuer_id: ZETA, label: "ZETA" }], { ...recorder().turn, ytdCutoff: "2026-11-17T05:51:00.000Z", pricesOnly: true });
    assert.deepEqual([fetch.sec, [...loading]], [[], [ZETA]]);
    const loaded = await createTurnHydrator({ db: pool, env: LIVE, ...fakes() })([{ issuer_id: ZETA, label: "ZETA" }], { ...recorder().turn, ytdCutoff: "2026-11-17T05:51:00.000Z", pricesOnly: true });
    assert.deepEqual([...loaded], []);
  });

  await t.test("a turn charting a YTD window fetches a listing with current bars stored, to the window's cutoff", async () => {
    const lastSession = zonedDateStartUtcIso(lastRegularSessionDate(new Date().toISOString(), "America/New_York"), "America/New_York");
    const { rows: [range] } = await db.query<{ bar_range_id: string }>(
      `insert into market_bar_ranges (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1, $2, 'polygon', '1d', 'split_adjusted', $3::timestamptz - interval '2 years 7 days', $3::timestamptz + interval '1 day', $3::timestamptz, 'eod', 'USD', $3::timestamptz + interval '16 hours', '2126-02-01')
       returning bar_range_id::text as bar_range_id`,
      [LISTING, IDS.sourceV1, lastSession],
    );
    await db.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       values ($1, $2::timestamptz, 100, 105, 99, 104, 1000)`,
      [range!.bar_range_id, lastSession],
    );
    try {
      const calls: Array<{ listings: ReadonlyArray<HydrationListing>; cutoff: string }> = [];
      const hydrate = createTurnHydrator({ db: pool, env: { MARKET_ORIGIN: "http://market.test" }, fetchFilings: async () => EMPTY, fetchBars: async (_origin, listings, cutoff) => { calls.push({ listings, cutoff }); return barsOutcomes(listings); } });
      await hydrate([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
      const { events, turn } = recorder();
      await hydrate([{ issuer_id: ZETA }], { ...turn, ytdCutoff: "2026-06-30T20:00:00.000Z" });
      assert.deepEqual(calls, [{ listings: [{ id: LISTING, timeZone: "America/New_York" }], cutoff: "2026-06-30T20:00:00.000Z" }]);
      assert.deepEqual(events.map((event) => event.label), ["Loading prices for ZETA", "Loading prices for ZETA"], "a company with no label is named by its listing");
    } finally {
      await db.query(`delete from market_bar_ranges where listing_id = $1`, [LISTING]);
    }
  });

  // SPY's listing as resolver discovery stores it (an ETF on NYSE Arca), removed when the subtest ends.
  const listSpy = async (st: TestContext) => {
    const { rows: [spy] } = await db.query<{ id: string; instrument_id: string; issuer_id: string }>(
      `with i as (insert into issuers (legal_name) values ('SPDR S&P 500 ETF Trust') returning issuer_id),
            n as (insert into instruments (issuer_id, asset_type) select issuer_id, 'etf' from i returning instrument_id, issuer_id)
       insert into listings (instrument_id, mic, ticker, trading_currency, timezone) select instrument_id, 'ARCX', 'SPY', 'USD', 'America/New_York' from n
       returning listing_id::text as id, instrument_id::text as instrument_id, (select issuer_id::text from n) as issuer_id`,
    );
    st.after(async () => {
      await db.query(`delete from listings where listing_id = $1`, [spy!.id]);
      await db.query(`delete from instruments where instrument_id = $1`, [spy!.instrument_id]);
      await db.query(`delete from issuers where issuer_id = $1`, [spy!.issuer_id]);
    });
    return spy!.id;
  };

  await t.test("a turn pricing a company fetches SPY's bars once beside them, on its own step; a turn within the cooldown or a price read fetches none", async (st) => {
    const spy = await listSpy(st);
    let clock = 1_000_000;
    const fetch = fakes();
    const hydrate = createTurnHydrator({ db: pool, env: LIVE, ...fetch, now: () => clock });
    const { events, turn } = recorder();
    await hydrate([{ issuer_id: ZETA, label: "ZETA" }], turn);
    assert.deepEqual(fetch.bars.map((call) => call.listings), [[{ id: LISTING, timeZone: "America/New_York" }], [{ id: spy, timeZone: "America/New_York" }]]);
    assert.deepEqual(events.filter((event) => event.tool_name !== "fetch_filings"), [
      { type: "tool.started", tool_call_id: "load_prices-t1", tool_name: "load_prices", label: "Loading prices for ZETA" },
      { type: "tool.started", tool_call_id: "load_benchmark-t1", tool_name: "load_benchmark", label: "Loading SPY prices for beta" },
      { type: "tool.completed", tool_call_id: "load_prices-t1", tool_name: "load_prices", label: "Loading prices for ZETA", status: "ok" },
      { type: "tool.completed", tool_call_id: "load_benchmark-t1", tool_name: "load_benchmark", label: "Loading SPY prices for beta", status: "ok" },
    ]);
    clock += 30_000;
    const later = recorder();
    await hydrate([{ issuer_id: ZETA, label: "ZETA" }], later.turn);
    assert.deepEqual([fetch.bars.length, fetch.sec, later.events], [2, [ZETA], []]);
    const priceRead = fakes();
    await createTurnHydrator({ db: pool, env: LIVE, ...priceRead })([{ issuer_id: ZETA, label: "ZETA" }], { ...recorder().turn, pricesOnly: true });
    assert.deepEqual(priceRead.bars.map((call) => call.listings), [[{ id: LISTING, timeZone: "America/New_York" }]]);
  });

  await t.test("with no SPY listing on file, a turn pricing a company resolves SPY once, as chat resolves a named ticker; a failed resolve is retried after a minute, an unresolved one after six hours, and a price read or a listed SPY resolves none", async (st) => {
    let clock = 1_000_000;
    const answers: Array<() => Promise<Readonly<{ status: string }>>> = [];
    let calls = 0;
    const hydrate = createTurnHydrator({
      db: pool, env: LIVE, ...fakes(), now: () => clock, logger: { warn: () => {} },
      resolveBenchmark: async () => { calls += 1; return answers.shift()!(); },
    });
    const turn = async () => {
      const { events, turn } = recorder();
      await hydrate([{ issuer_id: ZETA, label: "ZETA" }], turn);
      await new Promise((resolve) => setImmediate(resolve));
      return events.filter((event) => event.tool_name === "load_benchmark");
    };
    answers.push(async () => { throw new Error("discovery is down"); });
    assert.deepEqual([await turn(), calls], [[], 1], "resolved off the stream: SPY's bars are fetched on a later turn");
    clock += 30_000;
    await turn();
    assert.equal(calls, 1, "a failed resolve waits a minute");
    clock += 31_000;
    answers.push(async () => ({ status: "not_found" }));
    await turn();
    assert.equal(calls, 2);
    clock += 6 * 60 * 60_000 - 1;
    await turn();
    assert.equal(calls, 2, "an unresolved SPY waits six hours");
    clock += 1;
    answers.push(async () => ({ status: "not_found" }));
    await turn();
    assert.equal(calls, 3);

    let priceRead = 0;
    await createTurnHydrator({ db: pool, env: LIVE, ...fakes(), resolveBenchmark: async () => { priceRead += 1; return { status: "resolved" }; } })(
      [{ issuer_id: ZETA, label: "ZETA" }], { ...recorder().turn, pricesOnly: true });
    await listSpy(st);
    let listed = 0;
    await createTurnHydrator({ db: pool, env: LIVE, ...fakes(), resolveBenchmark: async () => { listed += 1; return { status: "resolved" }; } })([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
    assert.deepEqual([priceRead, listed], [0, 0]);
  });

  await t.test("SPY's bars failing to fetch never fail the company's prices, and beta then declines by its reason, never as zero", async (st) => {
    const spy = await listSpy(st);
    // ZETA's own stored bars, which the market structure section reads.
    const { rows: [range] } = await db.query<{ bar_range_id: string }>(
      `insert into market_bar_ranges (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1, $2, 'polygon', '1d', 'split_adjusted', '2026-01-01', '2026-02-03', '2026-02-04', 'eod', 'USD', '2026-02-04', '2126-02-01')
       returning bar_range_id::text as bar_range_id`,
      [LISTING, IDS.sourceV1],
    );
    st.after(async () => { await db.query(`delete from market_bar_ranges where listing_id = $1`, [LISTING]); });
    await db.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       values ($1, '2026-01-30T05:00:00Z', 100, 101, 99, 100, 1000), ($1, '2026-02-02T05:00:00Z', 100, 105, 99, 104, 1000)`,
      [range!.bar_range_id],
    );
    const hydrate = createTurnHydrator({
      db: pool,
      env: { MARKET_ORIGIN: "http://market.test" },
      fetchFilings: async () => EMPTY,
      fetchBars: async (_origin, listings) => new Map(listings.map((listing) => [listing.id, listing.id === spy ? failed(new Error("the market could not answer for SPY (rate_limited) just now")) : STORED])),
      logger: { warn: () => {} },
    });
    const { events, turn } = recorder();
    await hydrate([{ issuer_id: ZETA, label: "ZETA" }], turn);
    assert.deepEqual(events.filter((event) => event.type === "tool.completed").map((event) => [event.tool_name, event.status]), [["load_prices", "ok"], ["load_benchmark", "failed"]]);
    const bars = await loadMarketBars(pool, { issuer_id: ZETA, as_of: "2026-02-10T00:00:00.000Z", user_id: null }, { id: LISTING, label: "ZETA", timezone: "America/New_York" });
    assert.ok(bars.status === "ok");
    assert.deepEqual(bars.data.benchmark, { ok: false, reason: "benchmark_not_on_file", detail: "no SPY split-adjusted daily bars are stored by the cutoff" });
    assert.deepEqual(reactionMarket(marketStructure(bars)), { kind: "none", text: "beta to SPY is not computed (benchmark not on file): no SPY split-adjusted daily bars are stored by the cutoff" });
  });

  await t.test("a listing whose stored daily bars are older than the last completed session is refreshed on a non-YTD turn", async () => {
    const staleDate = "2026-02-02T05:00:00.000Z";
    const { rows: [range] } = await db.query<{ bar_range_id: string }>(
      `insert into market_bar_ranges (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1, $2, 'polygon', '1d', 'split_adjusted', '2026-01-01', '2026-02-03', $3::timestamptz, 'eod', 'USD', $3::timestamptz, '2126-02-01')
       returning bar_range_id::text as bar_range_id`,
      [LISTING, IDS.sourceV1, staleDate],
    );
    await db.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       values ($1, $2::timestamptz, 100, 105, 99, 104, 1000)`,
      [range!.bar_range_id, staleDate],
    );
    try {
      const calls: Array<ReadonlyArray<HydrationListing>> = [];
      const hydrate = createTurnHydrator({
        db: pool,
        env: { MARKET_ORIGIN: "http://market.test" },
        fetchFilings: async () => EMPTY,
        fetchBars: async (_origin, listings) => { calls.push(listings); return barsOutcomes(listings); },
      });
      const { events, turn } = recorder();
      await hydrate([{ issuer_id: ZETA, label: "ZETA" }], turn);
      assert.deepEqual(calls, [[{ id: LISTING, timeZone: "America/New_York" }]], "stale bars trigger a live refresh");
      assert.deepEqual(events.map((event) => [event.type, event.label]), [
        ["tool.started", "Loading prices for ZETA"],
        ["tool.completed", "Loading prices for ZETA"],
      ]);
    } finally {
      await db.query(`delete from market_bar_ranges where listing_id = $1`, [LISTING]);
    }
  });

  await t.test("two years of bars fetched while the last session was open are not current, however they are stamped, so they are refreshed", async () => {
    // A chart fetched at 10:00 or 11:00 New York time stores that session's forming bar, stamped at New York midnight.
    const stamp = zonedDateStartUtcIso(lastRegularSessionDate(new Date().toISOString(), "America/New_York"), "America/New_York");
    const fetchedAt = new Date(Date.parse(stamp) + 15 * 3_600_000).toISOString();
    const { rows: [range] } = await db.query<{ bar_range_id: string }>(
      `insert into market_bar_ranges (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1, $2, 'polygon', '1d', 'split_adjusted', $3::timestamptz - interval '3 years', $3::timestamptz + interval '1 day', $3::timestamptz, 'eod', 'USD', $4::timestamptz, '2126-02-01')
       returning bar_range_id::text as bar_range_id`,
      [LISTING, IDS.sourceV1, stamp, fetchedAt],
    );
    await db.query(`insert into market_bars (bar_range_id, ts, open, high, low, close, volume) values ($1, $2::timestamptz, 100, 105, 99, 104, 1000)`, [range!.bar_range_id, stamp]);
    try {
      const calls: Array<ReadonlyArray<HydrationListing>> = [];
      const hydrate = createTurnHydrator({
        db: pool,
        env: { MARKET_ORIGIN: "http://market.test" },
        fetchFilings: async () => EMPTY,
        fetchBars: async (_origin, listings) => { calls.push(listings); return barsOutcomes(listings); },
      });
      await hydrate([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
      assert.deepEqual(calls, [[{ id: LISTING, timeZone: "America/New_York" }]]);
    } finally {
      await db.query(`delete from market_bar_ranges where listing_id = $1`, [LISTING]);
    }
  });

  await t.test("two current years of only dividend-adjusted bars are refreshed, since every two-year read is split-adjusted", async () => {
    const stamp = zonedDateStartUtcIso(lastRegularSessionDate(new Date().toISOString(), "America/New_York"), "America/New_York");
    const { rows: [range] } = await db.query<{ bar_range_id: string }>(
      `insert into market_bar_ranges (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1, $2, 'polygon', '1d', 'split_and_div_adjusted', $3::timestamptz - interval '3 years', $3::timestamptz + interval '1 day', $3::timestamptz, 'eod', 'USD', $3::timestamptz + interval '16 hours', '2126-02-01')
       returning bar_range_id::text as bar_range_id`,
      [LISTING, IDS.sourceV1, stamp],
    );
    await db.query(`insert into market_bars (bar_range_id, ts, open, high, low, close, volume) values ($1, $2::timestamptz, 100, 105, 99, 104, 1000)`, [range!.bar_range_id, stamp]);
    try {
      const calls: Array<ReadonlyArray<HydrationListing>> = [];
      const hydrate = createTurnHydrator({
        db: pool,
        env: { MARKET_ORIGIN: "http://market.test" },
        fetchFilings: async () => EMPTY,
        fetchBars: async (_origin, listings) => { calls.push(listings); return barsOutcomes(listings); },
      });
      await hydrate([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
      assert.deepEqual(calls, [[{ id: LISTING, timeZone: "America/New_York" }]]);
    } finally {
      await db.query(`delete from market_bar_ranges where listing_id = $1`, [LISTING]);
    }
  });

  await t.test("current bars stored over a range from less than two years back are fetched once for two years of them; a two-year range holding a recent listing's few months is not fetched again, and reads no one-year return (#940)", async () => {
    const NY = "America/New_York";
    const now = new Date().toISOString();
    const lastSession = zonedDateStartUtcIso(lastRegularSessionDate(now, NY), NY);
    for (const [since, fetched] of [["3 months", true], ["1 year 14 days", true], ["2 years 7 days", false]] as const) {
      const { rows: [range] } = await db.query<{ bar_range_id: string }>(
        `insert into market_bar_ranges (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
         values ($1, $2, 'polygon', '1d', 'split_adjusted', $3::timestamptz - $4::interval, $3::timestamptz + interval '1 day', $3::timestamptz, 'eod', 'USD', $3::timestamptz + interval '16 hours', '2126-02-01')
         returning bar_range_id::text as bar_range_id`,
        [LISTING, IDS.sourceV1, lastSession, since],
      );
      await db.query(
        `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
         values ($1, $2::timestamptz - interval '2 months', 90, 90, 90, 90, 1000), ($1, $2::timestamptz, 100, 105, 99, 104, 1000)`,
        [range!.bar_range_id, lastSession],
      );
      try {
        const calls: Array<ReadonlyArray<HydrationListing>> = [];
        const hydrate = createTurnHydrator({ db: pool, env: { MARKET_ORIGIN: "http://market.test" }, fetchFilings: async () => EMPTY, fetchBars: async (_origin, listings) => { calls.push(listings); return barsOutcomes(listings); } });
        await hydrate([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
        assert.deepEqual(calls, fetched ? [[{ id: LISTING, timeZone: NY }]] : [], `a range from ${since} back`);
        if (!fetched) {
          const performance = (await loadTurnDossier(pool, { issuer_ids: [ZETA], as_of: now, user_id: null, snapshot_id: randomUUID() })).companies[0]!.price_performance;
          assert.ok(performance.status === "not_on_file" || (performance.status === "ok" && performance.data.one_year_return === null), "no close from a year back");
        }
      } finally {
        await db.query(`delete from market_bar_ranges where listing_id = $1`, [LISTING]);
      }
    }
  });

  await t.test("a listing's bars stored over the range hydration asks for are current, so the next turn does not fetch them again (#940)", async () => {
    const NY = "America/New_York";
    // A market that stores the range it is asked for, with a bar from the last completed session in it.
    const store = async (_origin: string, listings: ReadonlyArray<HydrationListing>, cutoff: string) => {
      const range = barsRequestRange(cutoff, NY);
      const lastSession = zonedDateStartUtcIso(lastRegularSessionDate(cutoff, NY), NY);
      const { rows: [stored] } = await db.query<{ bar_range_id: string }>(
        `insert into market_bar_ranges (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
         values ($1, $2, 'polygon', '1d', 'split_adjusted', $3, $4, $5, 'eod', 'USD', $6, '2126-02-01')
         returning bar_range_id::text as bar_range_id`,
        [LISTING, IDS.sourceV1, range.start, range.end, lastSession, cutoff],
      );
      await db.query(`insert into market_bars (bar_range_id, ts, open, high, low, close, volume) values ($1, $2, 100, 100, 100, 100, 1000)`, [stored!.bar_range_id, lastSession]);
      return barsOutcomes(listings);
    };
    try {
      const calls: string[] = [];
      const hydrator = () => createTurnHydrator({ db: pool, env: { MARKET_ORIGIN: "http://market.test" }, fetchFilings: async () => EMPTY, fetchBars: async (origin, listings, cutoff) => { calls.push(cutoff); return store(origin, listings, cutoff); } });
      await hydrator()([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
      // A new process, so no minute's cooldown hides a fetch: only the stored range answers.
      await hydrator()([{ issuer_id: ZETA, label: "ZETA" }], recorder().turn);
      assert.equal(calls.length, 1);
    } finally {
      await db.query(`delete from market_bar_ranges where listing_id = $1`, [LISTING]);
    }
  });

  await t.test("a hydrated listing reads a one-year return from exchange-local sessions, never a forming bar, and outside the frozen modes only a current one", async () => {
    const NY = "America/New_York";
    const TOKYO = "Asia/Tokyo";
    const tokyo = randomUUID();
    await db.query(`insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone) values ($1, $2, 'XTKS', 'ZETT', 'JPY', $3)`, [tokyo, ZETA, TOKYO]);
    const zoneOf = (listingId: string) => (listingId === tokyo ? TOKYO : NY);
    // The listing's closes, each stamped at the start of its exchange-local session, and in New York an
    // overnight-stamped bar (21:00 on Dec 7) for the Dec 8 session. Dec 9, 2025 is after the year-ago date.
    const closes = (timeZone: string) => [
      ...([["2025-12-04", 100], ["2025-12-05", 120], ["2025-12-09", 999], ["2026-12-07", 140], ["2026-12-08", 150]] as const)
        .map(([date, close]) => ({ ts: zonedDateStartUtcIso(date, timeZone), close })),
      ...(timeZone === NY ? [{ ts: "2026-12-08T02:00:00.000Z", close: 888 }] : []),
    ].sort((a, b) => a.ts.localeCompare(b.ts));
    // A market that stores each split-adjusted range it is asked for with the bars inside it, as the cached adapter does.
    const fetchImpl = (async (_url: URL | string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { basis: string; range: { start: string; end: string }; subject_refs: Array<{ id: string }> };
      const results = [];
      for (const { id } of body.subject_refs) {
        if (body.basis !== "split_adjusted") {
          results.push({ listing: { id }, outcome: { outcome: "unavailable", reason: "missing_coverage" } });
          continue;
        }
        const range = canonicalizeProviderBarRange(body.range, "1d", zoneOf(id));
        const bars = closes(zoneOf(id)).filter((bar) => bar.ts >= range.start && bar.ts < range.end);
        const { rows: [stored] } = await db.query<{ bar_range_id: string }>(
          `insert into market_bar_ranges (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
           values ($1, $2, 'polygon', '1d', 'split_adjusted', $3, $4, $5, 'eod', 'USD', $4, '2126-02-01')
           returning bar_range_id::text as bar_range_id`,
          [id, IDS.sourceV1, range.start, range.end, bars.at(-1)!.ts],
        );
        for (const bar of bars) {
          await db.query(`insert into market_bars (bar_range_id, ts, open, high, low, close, volume) values ($1, $2, $3, $3, $3, $3, 1000)`, [stored!.bar_range_id, bar.ts, bar.close]);
        }
        results.push({ listing: { id }, outcome: { outcome: "available", data: { bars } } });
      }
      return new Response(JSON.stringify({ results }), { status: 200 });
    }) as typeof fetch;
    try {
      // Tuesday Dec 8, 2026, after New York's close: 07:00 on Dec 9 in Tokyo, before its close.
      const cutoff = "2026-12-08T22:00:00.000Z";
      const hydrate = createTurnHydrator({ db: pool, env: { MARKET_ORIGIN: "http://market.test" }, fetchFilings: async () => EMPTY, fetchBars: (origin, listings, now) => hydrateYtdBars({ origin, listings, now, fetchImpl }) });
      const oneYear = async (listingId: string, asOf: string, frozen = false) => {
        const dossier = await loadTurnDossier(pool, { issuer_ids: [ZETA], listing_ids: { [ZETA]: listingId }, as_of: asOf, user_id: null, snapshot_id: randomUUID(), frozen_prices: frozen });
        const performance = dossier.companies[0]!.price_performance;
        const id = performance.status === "ok" ? performance.data.one_year_return : null;
        const entry = id === null ? undefined : dossier.entries.get(id);
        return entry?.kind === "derived" ? [entry.value_text, entry.period] : null;
      };
      for (const listing of [LISTING, tokyo]) {
        await hydrate([{ issuer_id: ZETA, label: "ZETA", listing_id: listing }], { ...recorder().turn, ytdCutoff: cutoff });
        // Each date is the exchange's session, not the UTC date of Tokyo's midnight stamp (Dec 7 15:00Z).
        assert.deepEqual(await oneYear(listing, cutoff), ["25.00%", "2025-12-05 close to 2026-12-08 close"], zoneOf(listing));
      }
      // Before New York's close, neither Dec 8's bar nor the overnight-stamped one is a close yet.
      assert.deepEqual(await oneYear(LISTING, "2026-12-08T15:00:00.000Z"), ["16.67%", "2025-12-05 close to 2026-12-07 close"]);
      // Weeks on, a live read shows no year that stopped in December; a frozen one still does.
      assert.equal(await oneYear(LISTING, "2027-02-01T22:00:00.000Z"), null);
      assert.deepEqual(await oneYear(LISTING, "2027-02-01T22:00:00.000Z", true), ["25.00%", "2025-12-05 close to 2026-12-08 close"]);
    } finally {
      await db.query(`delete from market_bar_ranges where listing_id = any($1::uuid[])`, [[LISTING, tokyo]]);
      await db.query(`delete from listings where listing_id = $1`, [tokyo]);
    }
  });

  const listed = async (ticker: string) => {
    const [issuer, listing] = [randomUUID(), randomUUID()];
    await db.query(`insert into issuers (issuer_id, legal_name) values ($1, $2)`, [issuer, `${ticker} Corp.`]);
    await db.query(`insert into instruments (instrument_id, issuer_id, asset_type) values ($1, $1, 'common_stock')`, [issuer]);
    await db.query(`insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone) values ($1, $2, 'XNAS', $3, 'USD', 'America/New_York')`, [listing, issuer, ticker]);
    return { company: { issuer_id: issuer, label: ticker }, listing };
  };
  const [aaa, bbb] = [await listed("AAAA"), await listed("BBBB")];

  await t.test("a comparison fetches every listing to its own window, though one was fetched to another window a moment ago", async () => {
    const [june, november] = ["2026-06-30T21:00:00.000Z", "2026-11-13T22:00:00.000Z"];
    for (const [first, second] of [[june, november], [november, june]]) {
      const calls: Array<{ listings: string[]; cutoff: string }> = [];
      const hydrate = createTurnHydrator({ db: pool, env: { MARKET_ORIGIN: "http://market.test" }, fetchFilings: async () => EMPTY, fetchBars: async (_origin, listings, cutoff) => { calls.push({ listings: listings.map((listing) => listing.id), cutoff }); return barsOutcomes(listings); } });
      await hydrate([aaa.company], { ...recorder().turn, ytdCutoff: first });
      const { events, turn } = recorder();
      await hydrate([aaa.company, bbb.company], { ...turn, ytdCutoff: second });
      await hydrate([aaa.company, bbb.company], { ...recorder().turn, ytdCutoff: first });
      assert.deepEqual(calls, [
        { listings: [aaa.listing], cutoff: first },
        { listings: [aaa.listing, bbb.listing], cutoff: second },
        { listings: [aaa.listing, bbb.listing], cutoff: first },
      ]);
      assert.deepEqual(events.map((event) => event.label), ["Loading prices for AAAA and BBBB", "Loading prices for AAAA and BBBB"]);
    }
  });

  await t.test("a comparison is fetched on one basis for every listing, though one was fetched alone on another a moment ago", async () => {
    // Before Labor Day's open: the last completed New York session is Aug 31.
    const cutoff = "2026-09-01T00:00:00.000Z";
    const full = [{ ts: "2025-12-31T05:00:00.000Z", close: 100 }, { ts: "2026-08-31T04:00:00.000Z", close: 120 }];
    // AAAA has a split-adjusted window and BBBB only a dividend-adjusted one.
    const requests: Array<{ basis: string; listings: string[] }> = [];
    const fetchImpl = (async (_url: URL | string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { basis: string; subject_refs: Array<{ id: string }> };
      requests.push({ basis: body.basis, listings: body.subject_refs.map((ref) => ref.id) });
      const results = body.subject_refs.map((ref) => ({
        listing: { id: ref.id },
        outcome: body.basis === "split_adjusted" && ref.id === bbb.listing ? { outcome: "unavailable" } : { outcome: "available", data: { bars: full } },
      }));
      return new Response(JSON.stringify({ results }), { status: 200 });
    }) as typeof fetch;
    const hydrate = createTurnHydrator({ db: pool, env: { MARKET_ORIGIN: "http://market.test" }, fetchFilings: async () => EMPTY, fetchBars: (origin, listings, now) => hydrateYtdBars({ origin, listings, now, fetchImpl }) });
    await hydrate([aaa.company], { ...recorder().turn, ytdCutoff: cutoff });
    await hydrate([aaa.company, bbb.company], { ...recorder().turn, ytdCutoff: cutoff });
    assert.deepEqual(requests, [
      { basis: "split_adjusted", listings: [aaa.listing] },
      { basis: "split_adjusted", listings: [aaa.listing, bbb.listing] },
      { basis: "split_and_div_adjusted", listings: [aaa.listing, bbb.listing] },
    ]);
  });

  await t.test("a comparison whose one listing came back empty while another failed holds the empty one, and retries the other after a minute (#689)", async () => {
    let clock = 1_000_000;
    const cutoff = "2026-09-01T00:00:00.000Z";
    const requests: string[][] = [];
    const fetchImpl = (async (_url: URL | string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { basis: string; subject_refs: Array<{ id: string }> };
      if (body.basis === "split_adjusted") requests.push(body.subject_refs.map((ref) => ref.id));
      const results = body.subject_refs.map((ref) => ({
        listing: { id: ref.id },
        outcome: body.basis === "split_adjusted" && ref.id === aaa.listing ? { outcome: "available", data: { bars: [] } }
          : body.basis === "split_adjusted" ? { outcome: "unavailable", reason: "rate_limited" } : { outcome: "unavailable", reason: "missing_coverage" },
      }));
      return new Response(JSON.stringify({ results }), { status: 200 });
    }) as typeof fetch;
    const hydrate = createTurnHydrator({ db: pool, env: { MARKET_ORIGIN: "http://market.test" }, now: () => clock, fetchFilings: async () => EMPTY, fetchBars: (origin, listings, now) => hydrateYtdBars({ origin, listings, now, fetchImpl }), logger: { warn: () => {} } });
    const { events, turn } = recorder();
    await hydrate([aaa.company, bbb.company], { ...turn, ytdCutoff: cutoff });
    assert.deepEqual(events.at(-1), { type: "tool.completed", tool_call_id: "load_prices-t1", tool_name: "load_prices", label: "Loading prices for AAAA and BBBB", status: "failed" }, "a fetch that failed in part names no company as having none");
    clock += 30_000;
    await hydrate([aaa.company, bbb.company], { ...recorder().turn, ytdCutoff: cutoff });
    assert.deepEqual(requests, [[aaa.listing, bbb.listing]], "within the minute, neither is fetched again");
    clock += 31_000;
    await hydrate([aaa.company, bbb.company], { ...recorder().turn, ytdCutoff: cutoff });
    assert.deepEqual(requests, [[aaa.listing, bbb.listing], [bbb.listing]], "a minute on, only the failed listing is");
  });

  await t.test("a listing a later fetch found bars for is no longer held as having none (#665)", async () => {
    let clock = 1_000_000;
    const cutoff = "2026-09-01T00:00:00.000Z";
    const calls: string[][] = [];
    const answers: Array<(noBars: ReadonlyArray<string>) => void> = [];
    const hydrate = createTurnHydrator({
      db: pool,
      env: { MARKET_ORIGIN: "http://market.test" },
      now: () => clock,
      budgetMs: 10,
      fetchFilings: async () => EMPTY,
      fetchBars: (_origin, listings) => {
        calls.push(listings.map((listing) => listing.id));
        return new Promise((resolve) => answers.push((noBars) => resolve(barsOutcomes(listings, noBars))));
      },
    });
    await hydrate([aaa.company], { ...recorder().turn, ytdCutoff: cutoff });
    await hydrate([aaa.company, bbb.company], { ...recorder().turn, ytdCutoff: cutoff });
    answers[0]!([aaa.listing]);
    await new Promise((resolve) => setImmediate(resolve));
    answers[1]!([]);
    await new Promise((resolve) => setImmediate(resolve));
    clock += 61_000;
    await hydrate([aaa.company], { ...recorder().turn, ytdCutoff: cutoff });
    assert.deepEqual(calls, [[aaa.listing], [aaa.listing, bbb.listing], [aaa.listing]]);
  });

  await t.test("the same comparison asked again within a minute, to the same sessions, is not fetched again", async () => {
    const calls: string[] = [];
    const hydrate = createTurnHydrator({ db: pool, env: { MARKET_ORIGIN: "http://market.test" }, fetchFilings: async () => EMPTY, fetchBars: async (_origin, listings, cutoff) => { calls.push(cutoff); return barsOutcomes(listings); } });
    await hydrate([aaa.company, bbb.company], { ...recorder().turn, ytdCutoff: "2026-11-13T22:00:00.000Z" });
    const { events, turn } = recorder();
    await hydrate([bbb.company, aaa.company], { ...turn, ytdCutoff: "2026-11-13T22:00:05.000Z" });
    assert.deepEqual([calls, events], [["2026-11-13T22:00:00.000Z"], []]);
  });

  await t.test("a frozen data mode fetches nothing, and without an SEC user agent only prices are fetched", async () => {
    const company = [{ issuer_id: ZETA, label: "ZETA" }];
    for (const env of [{ ...LIVE, DEV_NO_KEYS: "true" }, { ...LIVE, DEV_MODE: "analyst" }]) {
      const fetch = fakes();
      const { events, turn } = recorder();
      await createTurnHydrator({ db: pool, env, ...fetch })(company, turn);
      assert.deepEqual([fetch.sec, fetch.bars, events], [[], [], []], JSON.stringify(env));
    }
    const fetch = fakes();
    await createTurnHydrator({ db: pool, env: { MARKET_ORIGIN: "http://market.test" }, ...fetch })(company, recorder().turn);
    assert.deepEqual([fetch.sec, fetch.bars.map((call) => call.listings.map((listing) => listing.id))], [[], [[LISTING]]]);
  });

  // A company's latest 8-Ks and segment revenue (#853), as fakes that store nothing.
  const coldFetches = () => {
    const calls = { events: [] as string[], segments: [] as string[] };
    return {
      calls,
      fetchEvents: async (issuerId: string) => { calls.events.push(issuerId); return STORED; },
      fetchSegments: async (issuerId: string) => { calls.segments.push(issuerId); return STORED; },
    };
  };
  const AAA = [{ issuer_id: IDS.issuerA, label: "AAA" }];
  // Files an 8-K for issuer A published at `publishedAt`, as the 8-K backfill does; resolves to its removal.
  const file8k = async (publishedAt: string) => {
    const evidence = db as unknown as QueryExecutor;
    const source = await createSource(evidence, { provider: "sec_edgar", kind: "filing", canonical_url: `https://www.sec.gov/${randomUUID()}.txt`, trust_tier: "primary", license_class: "public", retrieved_at: publishedAt });
    const { document } = await createDocument(evidence, {
      source_id: source.source_id, kind: "filing", title: "8-K", published_at: publishedAt,
      content_hash: `sha256:${randomUUID().replaceAll("-", "").padEnd(64, "0")}`, raw_blob_id: ephemeralRawBlobIdForSource(source.source_id),
    });
    await createMention(evidence, { document_id: document.document_id, subject_kind: "issuer", subject_id: IDS.issuerA, prominence: "headline", mention_count: 1, confidence: 1 });
    return async () => {
      await db.query(`delete from mentions where document_id = $1`, [document.document_id]);
      await db.query(`delete from documents where document_id = $1`, [document.document_id]);
      await db.query(`delete from sources where source_id = $1`, [source.source_id]);
    };
  };

  await t.test("fetches a company's latest 8-Ks and segment revenue beside its filings when none recent are on file (#853)", async () => {
    const cold = coldFetches();
    const { events, turn } = recorder();
    const loading = await createTurnHydrator({ db: pool, env: { SEC_EDGAR_USER_AGENT: "test-agent" }, ...fakes(), ...cold })(AAA, turn);
    assert.deepEqual([cold.calls.events, cold.calls.segments, [...loading]], [[IDS.issuerA], [IDS.issuerA], []]);
    assert.deepEqual(events, [
      { type: "tool.started", tool_call_id: "fetch_events-t1", tool_name: "fetch_events", label: "Fetching recent 8-K filings for AAA" },
      { type: "tool.started", tool_call_id: "fetch_segments-t1", tool_name: "fetch_segments", label: "Fetching segment figures for AAA" },
      { type: "tool.completed", tool_call_id: "fetch_events-t1", tool_name: "fetch_events", label: "Fetching recent 8-K filings for AAA", status: "ok" },
      { type: "tool.completed", tool_call_id: "fetch_segments-t1", tool_name: "fetch_segments", label: "Fetching segment figures for AAA", status: "ok" },
    ]);
  });

  await t.test("a company with an 8-K filed in the 100 days to the cutoff, or segments a 10-K defined in the 15 months to it and read for every kind, is not fetched them again (#853)", async () => {
    // 100 days before is 2026-08-09T05:51Z; 15 months before, 2025-08-17T05:51Z.
    const cutoff = "2026-11-17T05:51:00.000Z";
    const hydrate = async () => {
      const cold = coldFetches();
      const { events, turn } = recorder();
      await createTurnHydrator({ db: pool, env: { SEC_EDGAR_USER_AGENT: "test-agent" }, ...fakes(), ...cold })(AAA, { ...turn, ytdCutoff: cutoff });
      return { ...cold.calls, said: events.length };
    };
    const unfile = await file8k("2026-08-10T00:00:00.000Z");
    const segment = async (axis: string, name: string) => (await db.query<{ segment_id: string }>(
      `insert into segments (issuer_id, axis, name, definition_as_of) values ($1, $2, $3, '2025-08-18T00:00:00Z') returning segment_id::text as segment_id`,
      [IDS.issuerA, axis, name],
    )).rows[0]!.segment_id;
    const core = await segment("business", "Core");
    try {
      const businessOnly = await hydrate();
      assert.deepEqual([businessOnly.events, businessOnly.segments], [[], [IDS.issuerA]], "business revenue alone, as a 10-K read before segment operating income and geographic revenue were: due again");
      const region = await segment("geography", "United States");
      assert.deepEqual(await hydrate(), { events: [], segments: [], said: 0 }, "geographic revenue on file: the 10-K was read for every kind");
      await db.query(`delete from segments where segment_id = $1`, [region]);
      await db.query(
        `with m as (insert into metrics (metric_id, metric_key, display_name, unit_class, aggregation, interpretation, canonical_source_class)
                    values (gen_random_uuid(), 'operating_income', 'Operating income', 'currency', 'sum', 'higher_is_better', 'gaap') returning metric_id)
         insert into facts (fact_id, subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period,
                            value_num, unit, currency, scale, as_of, reported_at, observed_at, source_id, method, verification_status,
                            freshness_class, coverage_level, confidence)
         select gen_random_uuid(), 'segment', $1::uuid, m.metric_id, 'fiscal_y', '2024-07-01', '2025-06-30', 2025, 'FY', 1000, 'currency', 'USD', 1,
                '2025-08-18T00:00:00Z', '2025-08-18T00:00:00Z', '2025-08-18T00:00:00Z', $2::uuid, 'reported', 'authoritative', 'filing_time', 'full', 1
           from m`,
        [core, IDS.sourceV1],
      );
      assert.deepEqual(await hydrate(), { events: [], segments: [], said: 0 }, "segment operating income on file: the 10-K was read for every kind, and the stream says nothing");
      await db.query(`update documents d set published_at = '2026-08-09T00:00:00Z' from mentions m where m.document_id = d.document_id and m.subject_id = $1`, [IDS.issuerA]);
      await db.query(`update segments set definition_as_of = '2025-08-17T00:00:00Z' where issuer_id = $1`, [IDS.issuerA]);
      const due = await hydrate();
      assert.deepEqual([due.events, due.segments], [[IDS.issuerA], [IDS.issuerA]], "an older 8-K and segments defined before are due again");
    } finally {
      await unfile();
      await db.query(`delete from facts where subject_kind = 'segment' and subject_id in (select segment_id from segments where issuer_id = $1)`, [IDS.issuerA]);
      await db.query(`delete from metrics where metric_key = 'operating_income'`);
      await db.query(`delete from segments where issuer_id = $1`, [IDS.issuerA]);
    }
  });

  for (const [dep, tool, label, none, env] of [
    ["fetchEvents", "fetch_events", "Fetching recent 8-K filings for AAA", "No recent 8-K filings found for AAA", { SEC_EDGAR_USER_AGENT: "test-agent" }],
    ["fetchSegments", "fetch_segments", "Fetching segment figures for AAA", "No new segment figures found for AAA", { SEC_EDGAR_USER_AGENT: "test-agent" }],
    ["fetchConsensus", "fetch_consensus", "Fetching analyst consensus for AAA", "No analyst consensus found for AAA", DEV],
  ] as const) {
    await t.test(`${tool}: past the budget it emits still_loading without marking filings loading; after a failure it waits a minute; one that stored nothing is held six hours (#853, #876)`, async () => {
      let clock = 10_000_000;
      const outcomes: Array<() => Promise<Outcome<unknown>>> = [];
      let calls = 0;
      const hydrate = createTurnHydrator({
        db: pool, env, ...fakes(), now: () => clock, budgetMs: 30, logger: { warn: () => {} },
        [dep]: async () => { calls += 1; return outcomes.shift()!(); },
      });
      let finish!: (outcome: Outcome<unknown>) => void;
      outcomes.push(() => new Promise((resolve) => { finish = resolve; }));
      const first = recorder();
      const [loading] = await Promise.all([hydrate(AAA, first.turn), hydrate(AAA, recorder().turn)]);
      assert.deepEqual([calls, [...loading], first.events.at(-1)], [1, [], { type: "tool.completed", tool_call_id: `${tool}-t1`, tool_name: tool, label, status: "still_loading" }], "two turns at once fetch once without claiming filings are still loading");
      finish(failed(new Error("sec_edgar: HTTP 503")));
      await new Promise((resolve) => setImmediate(resolve));
      clock += 59_999;
      assert.deepEqual([...await hydrate(AAA, recorder().turn)], [], "a failed secondary SEC fetch does not claim filings are still loading");
      assert.equal(calls, 1, "within a minute of the failure");
      clock += 1;
      outcomes.push(async () => ({ status: "empty", reason: "no_new_8k" }));
      const empty = recorder();
      assert.deepEqual([...await hydrate(AAA, empty.turn)], []);
      assert.deepEqual([calls, empty.events.at(-1)], [2, { type: "tool.completed", tool_call_id: `${tool}-t1`, tool_name: tool, label: none, status: "failed" }]);
      clock += 61_000;
      await hydrate(AAA, recorder().turn);
      assert.equal(calls, 2, "a minute on, what stored nothing is not fetched again");
      clock += 6 * 60 * 60_000;
      outcomes.push(async () => STORED);
      await hydrate(AAA, recorder().turn);
      assert.equal(calls, 3, "six hours on, it is");
    });
  }

  await t.test("frozen golden issuers are skipped for live 8-K and segment hydration (#853)", async () => {
    let calls = 0;
    const hydrate = createTurnHydrator({
      db: pool,
      env: { SEC_EDGAR_USER_AGENT: "test-agent" },
      ...fakes(),
      fetchEvents: async () => { calls += 1; return STORED; },
      fetchSegments: async () => { calls += 1; return STORED; },
    });
    const rec = recorder();
    await hydrate([{ issuer_id: GOLDEN_ISSUER_IDS.AAPL, label: "AAPL" }], rec.turn);
    assert.equal(calls, 0);
    assert.ok(!rec.events.some((event) => event.tool_name === "fetch_events" || event.tool_name === "fetch_segments"));
  });

  await t.test("no 8-K or segment revenue is fetched in a frozen data mode, without an SEC user agent, or for a price read (#853)", async () => {
    const turns = [
      [{ ...LIVE, DEV_NO_KEYS: "true" }, {}],
      [{ ...LIVE, DEV_MODE: "analyst" }, {}],
      [{ MARKET_ORIGIN: "http://market.test", SEC_EDGAR_USER_AGENT: " " }, {}],
      [LIVE, { ytdCutoff: "2026-11-17T05:51:00.000Z", pricesOnly: true }],
    ] as const;
    for (const [env, options] of turns) {
      const cold = coldFetches();
      await createTurnHydrator({ db: pool, env, ...fakes(), ...cold })(AAA, { ...recorder().turn, ...options });
      assert.deepEqual([cold.calls.events, cold.calls.segments], [[], []], JSON.stringify(env));
    }
  });

  // Captures ZETA's analyst consensus on `capturedOn`, as hydrateIssuerConsensus does; resolves to its removal.
  const captureZeta = async (capturedOn: string, retrievedAt: string) => {
    const { rows } = await db.query<{ capture_id: string }>(
      `insert into consensus_captures (issuer_id, listing_id, source_id, captured_on, retrieved_at, field_key, raw_label, raw_value, value, unit)
       values ($1, $2, $3, $4, $5, 'target_price', 'Target Price', '42.00', 42, 'usd') returning capture_id::text as capture_id`,
      [ZETA, LISTING, FINVIZ_DEV_CONSENSUS_SOURCE_ID, capturedOn, retrievedAt],
    );
    return async () => { await db.query(`delete from consensus_captures where capture_id = $1`, [rows[0]!.capture_id]); };
  };
  const consensusFetch = () => {
    const calls: string[] = [];
    return { calls, fetchConsensus: async (issuerId: string) => { calls.push(issuerId); return STORED; } };
  };
  const ZETA_ONLY = [{ issuer_id: ZETA, label: "ZETA" }];

  await t.test("fetches a company's analyst consensus when none was captured in the seven days to the cutoff the dossier reads, and never claims its filings are loading (#876)", async () => {
    const cutoff = "2026-11-17T05:51:00.000Z";
    const hydrate = async () => {
      const consensus = consensusFetch();
      const { events, turn } = recorder();
      const loading = await createTurnHydrator({ db: pool, env: DEV, ...fakes(), ...consensus })(ZETA_ONLY, { ...turn, ytdCutoff: cutoff });
      return { calls: consensus.calls, events, loading: [...loading] };
    };
    const cold = await hydrate();
    assert.deepEqual([cold.calls, cold.loading], [[ZETA], []]);
    assert.deepEqual(cold.events, [
      { type: "tool.started", tool_call_id: "fetch_consensus-t1", tool_name: "fetch_consensus", label: "Fetching analyst consensus for ZETA" },
      { type: "tool.completed", tool_call_id: "fetch_consensus-t1", tool_name: "fetch_consensus", label: "Fetching analyst consensus for ZETA", status: "ok" },
    ]);
    for (const [capturedOn, retrievedAt, due, why] of [
      ["2026-11-10", "2026-11-10T12:00:00Z", false, "captured seven days before the cutoff's UTC day: on file"],
      ["2026-11-09", "2026-11-09T12:00:00Z", true, "eight days before: older than the dossier reads"],
      ["2026-11-17", "2026-11-17T05:50:00Z", false, "the cutoff's own day, retrieved by it"],
      ["2026-11-17", "2026-11-17T05:52:00Z", true, "retrieved after the cutoff: not yet known to it"],
    ] as const) {
      const uncapture = await captureZeta(capturedOn, retrievedAt);
      try {
        const turn = await hydrate();
        assert.deepEqual([turn.calls, turn.events.length > 0], due ? [[ZETA], true] : [[], false], why);
      } finally {
        await uncapture();
      }
    }
  });

  await t.test("no consensus is fetched in a frozen data mode, without the dev-providers sidecar, for a price read, or for a frozen golden issuer (#876)", async () => {
    const turns = [
      [{ ...DEV, DEV_NO_KEYS: "true" }, {}],
      [{ ...DEV, DEV_MODE: "analyst" }, {}],
      [{ ...DEV, ENABLE_UNOFFICIAL_DEV_PROVIDERS: "false" }, {}],
      [{ ENABLE_UNOFFICIAL_DEV_PROVIDERS: "true" }, {}],
      [DEV, { ytdCutoff: "2026-11-17T05:51:00.000Z", pricesOnly: true }],
    ] as const;
    for (const [env, options] of turns) {
      const consensus = consensusFetch();
      const { events, turn } = recorder();
      await createTurnHydrator({ db: pool, env, ...fakes(), ...consensus })(ZETA_ONLY, { ...turn, ...options });
      assert.deepEqual([consensus.calls, events.filter((event) => event.tool_name === "fetch_consensus")], [[], []], JSON.stringify([env, options]));
    }
    const consensus = consensusFetch();
    const { events, turn } = recorder();
    await createTurnHydrator({ db: pool, env: { ...DEV, DEV_PROVIDERS_ORIGIN: undefined, DEV_PROVIDERS_BASE_URL: "http://dev-providers.test" }, ...fakes(), ...consensus })(ZETA_ONLY, turn);
    assert.deepEqual(consensus.calls, [ZETA], "DEV_PROVIDERS_BASE_URL serves as well as DEV_PROVIDERS_ORIGIN");
    assert.equal(events.length, 2);
    const golden = consensusFetch();
    await createTurnHydrator({ db: pool, env: DEV, ...fakes(), ...golden })([{ issuer_id: GOLDEN_ISSUER_IDS.AAPL, label: "AAPL" }], recorder().turn);
    assert.deepEqual(golden.calls, []);
  });

  await t.test("fetches analyst consensus for dual-class issuers with multiple active US listings", async (st) => {
    const dualIssuer = randomUUID();
    const classAInst = randomUUID();
    const classCInst = randomUUID();
    const classAListing = randomUUID();
    const classCListing = randomUUID();
    await db.query(`insert into issuers (issuer_id, legal_name) values ($1, 'Dual Class Search Inc.')`, [dualIssuer]);
    await db.query(
      `insert into instruments (instrument_id, issuer_id, asset_type, share_class) values ($1, $3, 'common_stock', 'Class A'), ($2, $3, 'common_stock', 'Class C')`,
      [classAInst, classCInst, dualIssuer],
    );
    await db.query(
      `insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone)
       values ($1, $2, 'XNAS', 'DCSA', 'USD', 'America/New_York'), ($3, $4, 'XNAS', 'DCSC', 'USD', 'America/New_York')`,
      [classAListing, classAInst, classCListing, classCInst],
    );
    st.after(async () => {
      await db.query(`delete from issuers where issuer_id = $1`, [dualIssuer]);
    });
    const consensus = consensusFetch();
    const { events, turn } = recorder();
    await createTurnHydrator({ db: pool, env: DEV, ...fakes(), ...consensus })(
      [{ issuer_id: dualIssuer, label: "DCSA" }],
      { ...turn, ytdCutoff: "2026-11-17T05:51:00.000Z" },
    );
    assert.deepEqual(consensus.calls, [dualIssuer]);
    assert.equal(events.filter((e) => e.tool_name === "fetch_consensus").length, 2);
  });

  const SPLITS = { POLYGON_API_KEY: "pk" };
  // Stamps a listing's split history as checked at `checkedAt`, as syncListingSplits does.
  const cover = (listing: string, checkedAt: string) => db.query(
    `insert into listing_split_coverage (listing_id, checked_at, source_id) values ($1, $2, $3)
     on conflict (listing_id) do update set checked_at = excluded.checked_at`,
    [listing, checkedAt, IDS.sourceV1],
  );
  const splitsOnly = (fetchSplits: (listing: SplitListing) => Promise<Outcome<unknown>>) =>
    ({ db: pool, fetchFilings: async () => EMPTY, fetchBars: async () => new Map<string, Outcome<unknown>>(), fetchSplits });

  await t.test("a cold listing's split history is synced at once beside its filings and prices, and not again once checked through the cutoff (#851)", async () => {
    const cold = await listed("COLD");
    const started: string[] = [];
    let release!: () => void;
    const all = new Promise<void>((resolve) => { release = resolve; });
    // Each fetch settles only once all three have started, so fetched one after another none would.
    const join = async <T>(name: string, value: T): Promise<T> => {
      started.push(name);
      if (started.length === 3) release();
      await all;
      return value;
    };
    const synced: SplitListing[] = [];
    const { events, turn } = recorder();
    await createTurnHydrator({
      db: pool,
      env: { ...LIVE, ...SPLITS },
      fetchFilings: () => join("filings", STORED),
      fetchBars: (_origin, listings) => join("bars", barsOutcomes(listings)),
      fetchSplits: async (listing) => {
        synced.push(listing);
        await cover(listing.listing_id, new Date().toISOString());
        return join("splits", STORED);
      },
    })([cold.company], turn);
    assert.deepEqual(synced, [{ listing_id: cold.listing, ticker: "COLD", issuer_id: cold.company.issuer_id }]);
    assert.deepEqual(events, [
      { type: "tool.started", tool_call_id: "fetch_filings-t1", tool_name: "fetch_filings", label: "Fetching filings for COLD" },
      { type: "tool.started", tool_call_id: "load_prices-t1", tool_name: "load_prices", label: "Loading prices for COLD" },
      { type: "tool.started", tool_call_id: "load_splits-t1", tool_name: "load_splits", label: "Checking split history for COLD" },
      { type: "tool.completed", tool_call_id: "fetch_filings-t1", tool_name: "fetch_filings", label: "Fetching filings for COLD", status: "ok" },
      { type: "tool.completed", tool_call_id: "load_prices-t1", tool_name: "load_prices", label: "Loading prices for COLD", status: "ok" },
      { type: "tool.completed", tool_call_id: "load_splits-t1", tool_name: "load_splits", label: "Checking split history for COLD", status: "ok" },
    ]);
    // A new process: only the stored coverage says the listing is checked.
    const later = recorder();
    const again: string[] = [];
    await createTurnHydrator({ ...splitsOnly(async (listing) => { again.push(listing.listing_id); return STORED; }), env: SPLITS })([cold.company], later.turn);
    assert.deepEqual([again, later.events], [[], []]);
  });

  await t.test("a listing checked on the cutoff's own day in its exchange's time zone is not synced again, and one checked the day before is", async () => {
    const days = await listed("DAYS");
    // 22:00 on Nov 16 in New York.
    const cutoff = "2026-11-17T03:00:00.000Z";
    const synced: string[] = [];
    const hydrate = () => createTurnHydrator({ ...splitsOnly(async (listing) => { synced.push(listing.listing_id); return STORED; }), env: SPLITS })([days.company], { ...recorder().turn, ytdCutoff: cutoff });
    await cover(days.listing, "2026-11-16T05:00:00.000Z");
    await hydrate();
    assert.deepEqual(synced, [], "checked at midnight on Nov 16 in New York, though Nov 16 in UTC ends hours before the cutoff");
    await cover(days.listing, "2026-11-16T04:59:59.000Z");
    await hydrate();
    assert.deepEqual(synced, [days.listing], "checked a second before, on Nov 15 in New York");
  });

  await t.test("a split sync past the budget reads still loading, turns at once start one, and one that failed is not retried within a minute", async () => {
    const slow = await listed("SLOW");
    let clock = 5_000_000;
    const pending: Array<(error: Error) => void> = [];
    const synced: string[] = [];
    const hydrate = createTurnHydrator({
      ...splitsOnly((listing) => {
        synced.push(listing.listing_id);
        return new Promise((_, reject) => { pending.push(reject); });
      }),
      env: SPLITS,
      now: () => clock,
      budgetMs: 30,
      logger: { warn: () => {} },
    });
    const first = recorder();
    const started = Date.now();
    await Promise.all([hydrate([slow.company], first.turn), hydrate([slow.company], recorder().turn)]);
    assert.ok(Date.now() - started < 5_000);
    assert.deepEqual(synced, [slow.listing], "two turns at once sync the listing once");
    assert.deepEqual(first.events.at(-1), { type: "tool.completed", tool_call_id: "load_splits-t1", tool_name: "load_splits", label: "Checking split history for SLOW", status: "still_loading" });
    await hydrate([slow.company], recorder().turn);
    assert.deepEqual(synced, [slow.listing], "a later turn waits on the sync still running");
    pending[0]!(new Error("polygon: HTTP 429"));
    await new Promise((resolve) => setImmediate(resolve));
    clock += 59_999;
    const cooling = recorder();
    await hydrate([slow.company], cooling.turn);
    assert.deepEqual([synced, cooling.events], [[slow.listing], []], "within a minute of the failure");
    clock += 1;
    await hydrate([slow.company], recorder().turn);
    assert.deepEqual(synced, [slow.listing, slow.listing], "a minute on");
  });

  await t.test("a split sync that stores nothing reads failed and says so, and is not repeated for six hours", async () => {
    const gold = await listed("GOLD");
    let clock = 7_000_000;
    const synced: string[] = [];
    const hydrate = createTurnHydrator({ ...splitsOnly(async (listing) => { synced.push(listing.listing_id); return { status: "empty", reason: "frozen_issuer" }; }), env: SPLITS, now: () => clock });
    const { events, turn } = recorder();
    await hydrate([gold.company], turn);
    assert.deepEqual(events.at(-1), { type: "tool.completed", tool_call_id: "load_splits-t1", tool_name: "load_splits", label: "No split history found for GOLD", status: "failed" });
    clock += 61_000;
    await hydrate([gold.company], recorder().turn);
    assert.deepEqual(synced, [gold.listing]);
    clock += 6 * 60 * 60_000;
    await hydrate([gold.company], recorder().turn);
    assert.deepEqual(synced, [gold.listing, gold.listing]);
  });

  await t.test("syncs the listing the turn named, and none for a company with two listings named without one, whose split history the dossier cannot read", async () => {
    const two = await listed("TWOA");
    const other = randomUUID();
    await db.query(`insert into listings (listing_id, instrument_id, mic, ticker, trading_currency, timezone) values ($1, $2, 'XNYS', 'TWOB', 'USD', 'America/New_York')`, [other, two.company.issuer_id]);
    const synced: string[] = [];
    const hydrate = createTurnHydrator({ ...splitsOnly(async (listing) => { synced.push(listing.listing_id); return STORED; }), env: SPLITS });
    await hydrate([two.company], recorder().turn);
    assert.deepEqual(synced, []);
    await hydrate([{ ...two.company, listing_id: other.toUpperCase() }], recorder().turn);
    assert.deepEqual(synced, [other]);
  });

  await t.test("no split history is synced in a frozen data mode, without a Polygon key, for a price read, or without a split fetch", async () => {
    const gate = await listed("GATE");
    const synced: string[] = [];
    const deps = splitsOnly(async (listing) => { synced.push(listing.listing_id); return STORED; });
    for (const env of [{ ...SPLITS, DEV_NO_KEYS: "true" }, { ...SPLITS, DEV_MODE: "analyst" }, { POLYGON_API_KEY: " " }, {}]) {
      const { events, turn } = recorder();
      await createTurnHydrator({ ...deps, env })([gate.company], turn);
      assert.deepEqual([synced, events], [[], []], JSON.stringify(env));
    }
    await createTurnHydrator({ ...deps, env: SPLITS })([gate.company], { ...recorder().turn, pricesOnly: true });
    await createTurnHydrator({ ...deps, fetchSplits: undefined, env: SPLITS })([gate.company], recorder().turn);
    assert.deepEqual(synced, []);
    await createTurnHydrator({ ...deps, env: SPLITS })([gate.company], recorder().turn);
    assert.deepEqual(synced, [gate.listing]);
  });
});

test("a cold listing's split sync lets its dossier value it on the same turn (#851)", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for the dossier's valuation");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "turn-hydration-valuation");
  const db = await connectedClient(t, databaseUrl);
  const pool = await connectedPool(t, databaseUrl);
  for (const [id, email] of [[USER_ID, "dossier@chat.example.test"], [OTHER_USER, "other@chat.example.test"]]) {
    await db.query(`insert into users (user_id, email) values ($1::uuid, $2)`, [id, email]);
  }
  await seedGoldenDataset(db);
  await seedNvdaRows(db as unknown as Db);
  // NVDA with its split history never checked, as a cold ticker's is.
  await db.query(`delete from listing_split_coverage`);
  const valuation = async () => {
    const dossier = await loadTurnDossier(pool, { issuer_ids: [NVDA], as_of: GOLDEN_AS_OF, user_id: USER_ID, snapshot_id: randomUUID(), frozen_prices: true });
    const section = dossier.companies[0]!.valuation;
    assert.equal(section.status, "ok");
    return section.data;
  };
  const before = await valuation();
  assert.deepEqual(
    [before.values.market_cap, before.values.pe, before.reverse_dcf],
    [undefined, undefined, { kind: "declined", reason_code: "split_history_unverified", text: "Share-based multiples are not shown: the split history is not verified through the cutoff." }],
  );

  // Polygon lists no split for it: the sync still records its history as checked.
  const { events, turn } = recorder();
  await createTurnHydrator({
    db: pool,
    env: { POLYGON_API_KEY: "pk" },
    fetchFilings: async () => EMPTY,
    fetchBars: async () => new Map(),
    fetchSplits: async (listing) => {
      await syncListingSplits(pool, async () => ({ status: "OK", results: [] }), listing);
      return STORED;
    },
  })([{ issuer_id: NVDA, label: "NVDA" }], { ...turn, ytdCutoff: GOLDEN_AS_OF });
  assert.equal(events.at(-1)!.status, "ok");

  const after = await valuation();
  for (const metric of ["price", "shares", "market_cap", "enterprise_value", "ev_to_fcf", "pe"] as const) assert.ok(after.values[metric], metric);
  assert.equal(after.reverse_dcf.kind, "value");
});

test("a cold company's latest 8-Ks and segment revenue reach its dossier on the same turn, with no blob store (#853)", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for cold filing hydration");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "turn-hydration-cold-filings");
  const db = await connectedClient(t, databaseUrl);
  const pool = await connectedPool(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  await db.query(`insert into users (user_id, email) values ($1::uuid, 'cold@chat.example.test')`, [USER_ID]);
  const META = "37000000-0000-4000-8000-000000000001";
  await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'Meta Platforms, Inc.', '0001326801')`, [META]);
  const xbrl = await readFile(join(workspaceRoot, "services", "fundamentals", "test", "fixtures", "sec-xbrl", "meta-20251231-segments_htm.xml"));
  // Filing dates a few weeks and months back, as SEC's feed would list them on the turn's day.
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const [EARNINGS, VOTE, TEN_K] = ["0001326801-26-000101", "0001326801-26-000102", "0001628280-26-003942"];
  const requests: string[] = [];
  const secClient = {
    fetchSubmissions: async (cik: number) => {
      requests.push(`submissions ${cik}`);
      return { filings: { recent: {
        accessionNumber: [EARNINGS, VOTE, TEN_K],
        form: ["8-K", "8-K", "10-K"],
        primaryDocument: ["meta-8k.htm", "meta-8k-vote.htm", "meta-20251231.htm"],
        filingDate: [daysAgo(30), daysAgo(200), daysAgo(300)],
        items: ["2.02,9.01", "5.07", ""],
      } } };
    },
    fetchFiling: async (input: FetchFilingInput) => {
      requests.push(input.document);
      const bytes = input.document.endsWith("_htm.xml") ? new Uint8Array(xbrl) : new TextEncoder().encode(`<SEC-DOCUMENT>${input.accession_number}</SEC-DOCUMENT>`);
      return { bytes, contentType: null, retrievedAt: new Date().toISOString(), url: filingArchiveUrl(input) };
    },
  };
  const hydrator = () => createTurnHydrator({
    db: pool,
    env: { SEC_EDGAR_USER_AGENT: "test-agent" },
    fetchFilings: async () => STORED,
    fetchEvents: (issuerId) => hydrateIssuerRecent8k({ db: pool, objectStore: null, secClient }, issuerId),
    fetchSegments: (issuerId) => hydrateSecIssuerSegments(pool, { issuerId, secClient }),
    fetchBars: async () => new Map(),
  });
  const { events, turn } = recorder();
  assert.deepEqual([...await hydrator()([{ issuer_id: META, label: "META" }], turn)], []);
  assert.deepEqual(events.flatMap((event) => (event.type === "tool.completed" ? [[event.tool_name, event.status]] : [])), [["fetch_filings", "ok"], ["fetch_events", "ok"], ["fetch_segments", "ok"]]);
  const { rows: blobs } = await db.query<{ raw_blob_id: string }>(`select raw_blob_id from documents`);
  assert.ok(blobs.length === 2 && blobs.every((row) => row.raw_blob_id.startsWith("ephemeral:")), "both 8-Ks are on file, with no raw bytes kept");

  // Read after the hydration, as the turn's cutoff is.
  const read = { issuer_id: META, as_of: new Date().toISOString(), user_id: USER_ID };
  const material = await loadIssuerEvents(pool, read);
  assert.deepEqual(material.map((row) => [row.predicate, row.period]), [
    ["material_event.guidance_update", `8-K filed ${daysAgo(30)}`],
    ["material_event.material_event", `8-K filed ${daysAgo(200)}`],
  ]);
  const catalysts = await loadRecentCatalysts(pool, read);
  const byType = (a: { event_type: string }, b: { event_type: string }) => a.event_type.localeCompare(b.event_type);
  assert.deepEqual([...catalysts.events].sort(byType).map((event) => [event.event_type, event.form, event.item_code]), [["guidance_update", "8-K", "2.02"], ["material_event", "8-K", "9.01"]], "the last 180 days: the earnings 8-K's items");
  assert.deepEqual(catalysts.documents.map((document) => [document.title, document.accession]), [["8-K", EARNINGS]]);
  assert.deepEqual(catalysts.events.find((event) => event.event_type === "guidance_update")!.claims.map((claim) => claim.predicate), ["material_event.guidance_update"]);

  const segmentReads = await loadIssuerSegments(pool, read);
  assert.deepEqual([segmentReads.revenue.length, segmentReads.operating_income.length, segmentReads.geographic_revenue.length], [6, 0, 0], "META's instance states business revenue alone");
  const dossier = await loadTurnDossier(pool, { issuer_ids: [META], as_of: read.as_of, user_id: USER_ID, snapshot_id: randomUUID() });
  const segments = dossier.companies[0]!.segments;
  assert.equal(segments.status, "ok");
  assert.deepEqual([segments.data.period, segments.data.period_count], ["FY2025", 3]);
  const { rows: facts } = await db.query<{ fact_id: string }>(`select fact_id::text as fact_id from facts where subject_kind = 'segment'`);
  const cited = (id: string | null) => {
    const entry = dossier.entries.get(id!)!;
    assert.ok(entry.kind === "fact" && facts.some((fact) => fact.fact_id === entry.fact_id), `${id} cites a stored segment fact`);
    return entry.value_text;
  };
  const percent = (id: string | null) => dossier.entries.get(id!)!.kind === "derived" ? (dossier.entries.get(id!) as { value_text: string }).value_text : null;
  assert.deepEqual(segments.data.rows.map((row) => [row.name, cited(row.revenue), percent(row.share), row.prior.map((prior) => [prior.period, cited(prior.revenue), percent(prior.share)])]), [
    ["Family Of Apps", "$198.76B", "98.90%", [["FY2024", "$162.36B", "98.70%"], ["FY2023", "$133.01B", "98.59%"]]],
    ["Reality Labs", "$2.21B", "1.10%", [["FY2024", "$2.15B", "1.30%"], ["FY2023", "$1.90B", "1.41%"]]],
  ]);
  const markdown = renderDossierMarkdown(dossier);
  // Each year's revenue cites its fact [F#]; each share, its derivation [D#].
  assert.match(markdown, /\n### Segments, FY2025\n- Family Of Apps: \$198\.76B \[F\d+\], 98\.90% \[D\d+\] of revenue; FY2024: \$162\.36B \[F\d+\], 98\.70% \[D\d+\]; FY2023: \$133\.01B \[F\d+\], 98\.59% \[D\d+\]\n/u);
  assert.match(markdown, /\n- "Material event reported via 8-K: guidance update \(2\.02\)\." \[C\d+\]\n/u);

  // A later turn, in another process: what is on file is not fetched again, but for the 10-K, which states
  // neither segment operating income nor geographic revenue, so it reads as one read before they were.
  const fetched = requests.length;
  const later = recorder();
  await hydrator()([{ issuer_id: META, label: "META" }], later.turn);
  assert.deepEqual([requests.slice(fetched), later.events.flatMap((event) => (event.type === "tool.completed" ? [[event.tool_name, event.label]] : []))], [
    ["submissions 1326801", "meta-20251231_htm.xml"],
    [["fetch_filings", "Fetching filings for META"], ["fetch_segments", "No new segment figures found for META"]],
  ], "the faked filings fetch, which stored nothing, and the 10-K, which holds nothing new, run again");
});

test("issuersWithoutFilings flags issuers with stale share counts for SEC refresh, respecting cooldown and frozen issuers", async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for turn hydration coverage");
    return;
  }
  const { db, pool } = await hydrationDatabase(t, "turn-hydration-stale-sec");
  const sharesMetric = randomUUID();
  const staleIssuer = randomUUID();
  const freshIssuer = randomUUID();
  const recentlyFetchedIssuer = randomUUID();
  await db.query(
    `insert into metrics (metric_id, metric_key, display_name, unit_class, aggregation, interpretation, canonical_source_class)
      values ($1::uuid, 'shares_outstanding', 'Shares outstanding', 'shares', 'point', 'neutral', 'gaap')`,
    [sharesMetric],
  );
  await db.query(
    `insert into issuers (issuer_id, legal_name) values
      ($1::uuid, 'Stale Shares Co'),
      ($2::uuid, 'Fresh Shares Co'),
      ($3::uuid, 'Recently Refreshed Co')`,
    [staleIssuer, freshIssuer, recentlyFetchedIssuer],
  );

  const seed = async (issuerId: string, sharesPeriodEnd: string, sharesAsOf: string) => {
    await db.query(
      `insert into facts
       select (jsonb_populate_record(null::facts, to_jsonb(f) || jsonb_build_object('fact_id', gen_random_uuid(), 'subject_id', $1::uuid))).*
         from facts f where f.fact_id = $2`,
      [issuerId, IDS.grossProfit2023],
    );
    await db.query(
      `insert into facts (fact_id, subject_kind, subject_id, metric_id, period_kind, period_start, period_end, fiscal_year, fiscal_period,
                          value_num, unit, currency, scale, as_of, reported_at, observed_at, source_id, method, verification_status,
                          freshness_class, coverage_level, confidence)
       values (gen_random_uuid(), 'issuer', $1::uuid, $2::uuid, 'point', $3::date, $3::date, 2026, 'FY',
               1000000000, 'shares', null, 1, $4::timestamptz, $4::timestamptz, $4::timestamptz, $5::uuid,
               'reported', 'authoritative', 'filing_time', 'full', 1)`,
      [issuerId, sharesMetric, sharesPeriodEnd, sharesAsOf, IDS.sourceV1],
    );
  };

  const cutoff = "2026-12-08T05:10:00.000Z";
  const ninetySixDaysOldIssuer = randomUUID();
  const ninetyFourDaysOldIssuer = randomUUID();
  await db.query(
    `insert into issuers (issuer_id, legal_name) values ($1::uuid, 'Ninety Six Days Co'), ($2::uuid, 'Ninety Four Days Co')`,
    [ninetySixDaysOldIssuer, ninetyFourDaysOldIssuer],
  );
  await seed(staleIssuer, "2026-02-18", "2026-11-11T00:00:00.000Z");
  await seed(ninetySixDaysOldIssuer, "2026-09-03", "2026-11-11T00:00:00.000Z");
  await seed(ninetyFourDaysOldIssuer, "2026-09-05", "2026-11-11T00:00:00.000Z");
  await seed(freshIssuer, "2026-10-30", "2026-11-11T00:00:00.000Z");
  await seed(recentlyFetchedIssuer, "2026-02-18", "2026-12-08T03:00:00.000Z");

  const due = await issuersWithoutFilings(
    pool,
    [IDS.issuerA, staleIssuer, ninetySixDaysOldIssuer, ninetyFourDaysOldIssuer, freshIssuer, recentlyFetchedIssuer],
    cutoff,
  );
  assert.deepEqual(
    [...due].sort((a, b) => a.localeCompare(b)),
    [staleIssuer, ninetySixDaysOldIssuer].sort((a, b) => a.localeCompare(b)),
    "issuers whose cover-page shares_outstanding is >95 days old and past the 6h cooldown are queued for SEC refresh",
  );

  // If a stale-share SEC refresh finishes without inserting a newer share count, it cools down for 6 hours instead of retrying every 60s.
  let clock = 50_000_000;
  let calls = 0;
  const hydrate = createTurnHydrator({
    db: pool,
    env: { SEC_EDGAR_USER_AGENT: "test-agent" },
    fetchFilings: async () => { calls += 1; return STORED; },
    fetchBars: async () => new Map(),
    now: () => clock,
  });
  await hydrate([{ issuer_id: staleIssuer, label: "STALE" }], recorder().turn);
  assert.equal(calls, 1);
  clock += 120_000;
  await hydrate([{ issuer_id: staleIssuer, label: "STALE" }], recorder().turn);
  assert.equal(calls, 1, "a completed no-op refresh holds off for six hours");
  clock += 6 * 60 * 60_000;
  await hydrate([{ issuer_id: staleIssuer, label: "STALE" }], recorder().turn);
  assert.equal(calls, 2);
});

test("an SEC outage that kept the newest 10-K's balance sheet unread is fetched again once the cooldown passes, which unlocks total debt and EV (#886)", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for turn hydration coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "turn-hydration-face-retry");
  const pool = await connectedPool(t, databaseUrl);
  await pool.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  const MSFT = "88600000-0000-4000-8000-000000000001";
  await pool.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'MICROSOFT CORP', '789019')`, [MSFT]);
  const fixture = async (name: string) => JSON.parse(await readFile(join(workspaceRoot, "services", "fundamentals", "test", name), "utf8")) as Record<string, unknown>;
  const [facts, metaLinks] = [await fixture("msft-fy2026.companyfacts.json"), (await fixture("sec-balance-sheet-metalinks.json")).MSFT];
  let at = "";
  let outage = true;
  const requests: string[] = [];
  const fetcher: SecEdgarFetcher = async (path) => {
    requests.push(path);
    if (path.endsWith("/MetaLinks.json")) {
      if (outage) throw new Error("sec_edgar: HTTP 503");
      return secFetched(metaLinks, { url: path, completed_at: at });
    }
    if (path.startsWith("/api/xbrl/companyfacts/")) return secFetched(facts, { url: `https://data.sec.gov${path}`, completed_at: at });
    return secFetched({ filings: { recent: { accessionNumber: [], acceptanceDateTime: [] } } }, { url: `https://data.sec.gov${path}`, completed_at: at });
  };
  // A turn at `now`, each in a new process, so only what is on file decides whether filings are fetched.
  const turnAt = async (now: string) => {
    at = now;
    requests.length = 0;
    await createTurnHydrator({
      db: pool,
      env: { SEC_EDGAR_USER_AGENT: "test-agent" },
      fetchFilings: (issuerId) => hydrateSecIssuerLatestYears(pool, {
        issuerId, reads: new Map([["revenue", 2]]), quarters: 4, fetcher, sourceId: "88600000-0000-4000-8000-000000000009", clock: () => new Date(now), logger: { warn: () => {} },
      }),
      fetchBars: async () => new Map(),
    })([{ issuer_id: MSFT, label: "MSFT" }], { ...recorder().turn, ytdCutoff: now });
    return requests.filter((path) => path.endsWith("/MetaLinks.json")).length;
  };
  // FY2026's total debt and the EV on it, as a dossier at the cutoff reads them.
  const valuedAt = async (asOf: string) => {
    const read = { issuer_id: MSFT, as_of: asOf, user_id: null };
    const dossier = buildTurnDossier({ as_of: asOf, companies: [companyRead(await loadIssuerFacts(pool, read), {
      issuer_id: MSFT,
      price: ok({ value: "480.00", trade_date: "2026-12-04", source_id: PRICE_SOURCE, kind: "market_bar" as const, as_filed_on: "2026-12-04", currency: "USD" }),
      splits: { status: "ok", listing_id: FIXTURE_LISTING, timezone: "America/New_York", checked_at: asOf, splits: [] },
      balance_presence: ok(await loadBalanceComponentPresence(pool, read)),
      balance_faces: ok(await loadBalanceFaceReads(pool, read)),
    })] });
    const company = dossier.companies[0]!;
    assert.equal(company.annual_financials.status, "ok");
    assert.equal(company.valuation.status, "ok");
    const year = company.annual_financials.data.find((row) => row.period_end === "2026-06-30")!;
    const value = (id: string | undefined) => (id === undefined ? null : ((dossier.entries.get(id) as Exclude<DossierEntry, { kind: "claim" }>).numeric_value ?? null));
    return {
      total_debt: value(year.values.total_debt),
      enterprise_value: value(company.valuation.data.values.enterprise_value),
      withheld: company.valuation.data.notes.find((note) => note.includes("is withheld")) ?? null,
    };
  };

  assert.equal(await turnAt("2026-12-07T12:00:00.000Z"), 1, "a cold company's filings are fetched, and its balance sheet index fails");
  const outageRead = await valuedAt("2026-12-07T12:30:00.000Z");
  assert.deepEqual([outageRead.total_debt, outageRead.enterprise_value], [null, null]);
  assert.match(outageRead.withheld ?? "", /the balance sheet of the 10-K filed 2026-07-29 was not read for lines that may hold debt, since its index could not be fetched \(sec_edgar: HTTP 503\)/u);

  // A private user's newer face read never masks a public SEC outage from retrying.
  const otherUser = "88600000-0000-4000-8000-000000000099";
  await pool.query(`insert into users (user_id, email) values ($1::uuid, 'private-face@chat.example.test')`, [otherUser]);
  const privateNewer = (await pool.query<{ id: string }>(
    `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, user_id)
     values ('sec_edgar', 'filing', 'https://example.test/private-newer-face', 'primary', 'private', '2026-12-07T12:00:00Z', $1::uuid)
     returning source_id::text as id`,
    [otherUser],
  )).rows[0]!.id;
  await pool.query(
    `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, evidence_hash, statement_role, unread_debt_lines, reported_at, observed_at)
     values ($1::uuid, '2027-06-30', $2::uuid, 'https://example.test/private-newer-face', $3, 'balance-sheet-role', '{}', '2027-07-29T00:00:00Z', '2026-12-07T12:05:00Z')`,
    [MSFT, privateNewer, "a".repeat(64)],
  );

  outage = false;
  assert.equal(await turnAt("2026-12-07T17:59:00.000Z"), 0, "within six hours of the failure, nothing is fetched again");
  assert.equal(await turnAt("2026-12-07T18:30:00.000Z"), 1, "after them, the filings are fetched again with the index");
  const after = await valuedAt("2026-12-07T19:00:00.000Z");
  // MSFT's 40.294B of long-term debt, and the EV at 480.00 a share over its 7.426B shares.
  assert.deepEqual(after, { total_debt: "40294000000", enterprise_value: "3528024384960", withheld: null });
  assert.deepEqual(await valuedAt("2026-12-07T13:00:00.000Z"), outageRead, "a cutoff before the retry reads the outage");
  assert.equal(await turnAt("2026-12-08T06:00:00.000Z"), 0, "an index read is never fetched again");

  // Neither an older failed source_id for the same period_end, nor a private or non-SEC failed source, triggers a retry loop.
  const olderFailedSource = (await pool.query<{ id: string }>(
    `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at)
     values ('sec_edgar', 'filing', 'https://example.test/older-failed-10k', 'primary', 'public', '2026-12-07T00:00:00Z')
     returning source_id::text as id`,
  )).rows[0]!.id;
  await pool.query(
    `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, failure, reported_at, observed_at)
     values ($1::uuid, '2026-06-30', $2::uuid, 'https://example.test/older-failed-10k', 'its index could not be fetched (sec_edgar: HTTP 503)', '2026-07-28T00:00:00Z', '2026-12-07T00:00:00Z')`,
    [MSFT, olderFailedSource],
  );
  const privateFailed = (await pool.query<{ id: string }>(
    `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, user_id)
     values ('sec_edgar', 'filing', 'https://example.test/private-failed-face', 'primary', 'private', '2026-12-07T00:00:00Z', $1::uuid)
     returning source_id::text as id`,
    [otherUser],
  )).rows[0]!.id;
  const nonSecFailed = (await pool.query<{ id: string }>(
    `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at)
     values ('custom', 'filing', 'https://example.test/non-sec-failed-face', 'primary', 'public', '2026-12-07T00:00:00Z')
     returning source_id::text as id`,
  )).rows[0]!.id;
  for (const [src, ref] of [[privateFailed, "https://example.test/private-failed-face"], [nonSecFailed, "https://example.test/non-sec-failed-face"]] as const) {
    await pool.query(
      `insert into balance_sheet_face_reads (issuer_id, period_end, source_id, evidence_ref, failure, reported_at, observed_at)
       values ($1::uuid, '2027-06-30', $2::uuid, $3, 'its index could not be fetched (HTTP 503)', '2027-07-30T00:00:00Z', '2026-12-07T00:00:00Z')`,
      [MSFT, src, ref],
    );
  }
  assert.equal(await turnAt("2026-12-09T06:00:00.000Z"), 0, "stale source_id, private sources, and non-SEC sources never trigger public SEC retries");
});

test("turn hydrator bounds in-memory fetches and noBarsAt maps with TTL eviction and max-size cap without evicting running fetches", async () => {
  const c1 = "5f000000-0000-4000-8000-000000000001";
  const c2 = "5f000000-0000-4000-8000-000000000002";
  const c3 = "5f000000-0000-4000-8000-000000000003";
  const l1 = "6f000000-0000-4000-8000-000000000001";
  const l2 = "6f000000-0000-4000-8000-000000000002";
  const l3 = "6f000000-0000-4000-8000-000000000003";
  const listingOf: Record<string, string> = { [c1]: l1, [c2]: l2, [c3]: l3 };

  const fakeDb = {
    async query(text: string, values?: unknown[]) {
      if (text.includes("from facts")) {
        const ids = (values?.[0] as string[]) ?? [];
        return { rows: ids.map((issuer_id) => ({ issuer_id })) };
      }
      if (text.includes("left join lateral")) {
        const ids = (values?.[0] as string[]) ?? [];
        return {
          rows: ids.map((issuer_id) => ({
            issuer_id,
            listing_id: listingOf[issuer_id] ?? null,
            ticker: issuer_id.slice(-2),
            timezone: "America/New_York",
            legal_name: "Test Co",
          })),
        };
      }
      if (text.includes("market_bar_ranges")) return { rows: [] };
      // No SPY listing on file (benchmarkListing).
      if (text.includes("where l.ticker = $1")) return { rows: [] };
      throw new Error(`unexpected query: ${text}`);
    },
  } as unknown as Parameters<typeof createTurnHydrator>[0]["db"];

  let clock = 1_000_000;
  const secCalls: string[] = [];
  let finishRunning!: () => void;
  const runningHydrator = createTurnHydrator({
    db: fakeDb,
    env: { SEC_EDGAR_USER_AGENT: "test-agent" },
    now: () => clock,
    budgetMs: 10,
    maxCacheEntries: 2,
    fetchFilings: (id) => {
      secCalls.push(id);
      if (id === c1 && secCalls.filter((x) => x === c1).length === 1) {
        return new Promise((resolve) => {
          finishRunning = () => resolve(EMPTY);
        });
      }
      return Promise.resolve(EMPTY);
    },
    fetchBars: async () => new Map(),
  });

  await runningHydrator([{ issuer_id: c1, label: "C1" }], recorder().turn);
  clock += 70_000;
  await runningHydrator([{ issuer_id: c2, label: "C2" }], recorder().turn);
  clock += 70_000;
  await runningHydrator([{ issuer_id: c3, label: "C3" }], recorder().turn);
  await runningHydrator([{ issuer_id: c1, label: "C1" }], recorder().turn);
  assert.equal(secCalls.filter((x) => x === c1).length, 1, "in-flight fetch is never evicted while running");

  finishRunning();
  await new Promise((resolve) => setImmediate(resolve));
  clock += 70_000;
  await runningHydrator([{ issuer_id: c3, label: "C3" }], recorder().turn);
  assert.equal(secCalls.filter((x) => x === c3).length, 1, "newest settled entry stays cached");
  await runningHydrator([{ issuer_id: c2, label: "C2" }], recorder().turn);
  assert.equal(secCalls.filter((x) => x === c2).length, 2, "oldest settled entry was evicted by maxCacheEntries cap");

  let barClock = 10_000_000;
  const barCalls: string[] = [];
  const barHydrator = createTurnHydrator({
    db: fakeDb,
    env: { MARKET_ORIGIN: "http://market.test" },
    now: () => barClock,
    maxCacheEntries: 2,
    fetchFilings: async () => EMPTY,
    fetchBars: async (_origin, listings) => {
      for (const l of listings) barCalls.push(l.id);
      return barsOutcomes(listings, listings.map((l) => l.id));
    },
  });

  await barHydrator([{ issuer_id: c1, label: "C1" }], recorder().turn);
  barClock += 70_000;
  await barHydrator([{ issuer_id: c2, label: "C2" }], recorder().turn);
  barClock += 70_000;
  await barHydrator([{ issuer_id: c3, label: "C3" }], recorder().turn);
  barClock += 70_000;
  await barHydrator([{ issuer_id: c2, label: "C2" }], recorder().turn);
  assert.equal(barCalls.filter((x) => x === l2).length, 1, "recent noBarsAt entry stays held");
  await barHydrator([{ issuer_id: c1, label: "C1" }], recorder().turn);
  assert.equal(barCalls.filter((x) => x === l1).length, 2, "evicted oldest noBarsAt entry is refetched within 6h");

  let ttlClock = 50_000_000;
  const ttlCalls: string[] = [];
  const ttlHydrator = createTurnHydrator({
    db: fakeDb,
    env: { MARKET_ORIGIN: "http://market.test" },
    now: () => ttlClock,
    maxCacheEntries: 2,
    fetchFilings: async () => EMPTY,
    fetchBars: async (_origin, listings) => {
      for (const l of listings) ttlCalls.push(l.id);
      return barsOutcomes(listings, listings.map((l) => l.id));
    },
  });
  await ttlHydrator([{ issuer_id: c1, label: "C1" }], recorder().turn);
  ttlClock += 5 * 60 * 60_000;
  await ttlHydrator([{ issuer_id: c2, label: "C2" }], recorder().turn);
  ttlClock += 60 * 60_000 + 1;
  await ttlHydrator([{ issuer_id: c3, label: "C3" }], recorder().turn);
  ttlClock += 70_000;
  await ttlHydrator([{ issuer_id: c2, label: "C2" }], recorder().turn);
  assert.equal(ttlCalls.filter((x) => x === l2).length, 1, "TTL sweep evicted expired l1 rather than fresh l2");
});

test("a fetch that failed is retried after the hydrator's six-hour sweep, though what it stored leaves nothing lacking", async () => {
  const issuer = "5f000000-0000-4000-8000-0000000000aa";
  let lacking = true;
  const fakeDb = {
    async query(text: string, values?: unknown[]) {
      if (text.includes("from facts")) return { rows: lacking ? ((values?.[0] as string[]) ?? []).map((issuer_id) => ({ issuer_id })) : [] };
      throw new Error(`unexpected query: ${text}`);
    },
  } as unknown as Parameters<typeof createTurnHydrator>[0]["db"];
  let clock = 1_000_000;
  const calls: string[] = [];
  const hydrator = createTurnHydrator({
    db: fakeDb,
    env: { SEC_EDGAR_USER_AGENT: "test-agent" },
    now: () => clock,
    budgetMs: 10,
    // The first fetch stores part of the filings and then fails.
    fetchFilings: async (id) => {
      calls.push(id);
      return calls.length === 1 ? failed(new Error("SEC 503 after the first filing")) : EMPTY;
    },
    fetchBars: async () => new Map(),
    logger: { warn: () => {} },
  });
  await hydrator([{ issuer_id: issuer, label: "PART" }], recorder().turn);
  await new Promise((resolve) => setImmediate(resolve));
  lacking = false;
  clock += 7 * 60 * 60_000;
  await hydrator([{ issuer_id: issuer, label: "PART" }], recorder().turn);
  assert.deepEqual(calls, [issuer, issuer], "the failed fetch is fetched again, not forgotten by age");
});
