import assert from "node:assert/strict";
import test from "node:test";

import { bootstrapDatabase, connectedClient, dockerAvailable } from "../../../db/test/docker-pg.ts";
import type { QueryExecutor } from "../../shared/src/http.ts";
import { benchmarkListing, loadMarketBars } from "../src/dossier-loaders.ts";
import { marketStructure } from "../src/market-structure-section.ts";
import { GOLDEN_COMPANIES, MARKET_SOURCE_ID, seedGoldenDataset } from "./golden/dataset.ts";

const NVDA = GOLDEN_COMPANIES.find((company) => company.ticker === "NVDA")!;
const AS_OF = "2026-09-01T00:00:00.000Z";
const NY = "America/New_York";

test("market structure reads one split-adjusted range, so a 10-for-1 split is no -90% day, and SPY only from stored bars", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for market bar coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "chat-market-bars");
  const client = await connectedClient(t, databaseUrl);
  await seedGoldenDataset(client);
  const db = client as unknown as QueryExecutor;

  // Every weekday from 2025-05-01 to 2026-08-31, stamped at New York midnight, priced by `close(n)` for the n-th:
  // as current as the golden range, and longer.
  const range = async (listingId: string, basis: string, fetchedAt: string, close: string) => {
    const { rows } = await client.query<{ id: string }>(
      `insert into market_bar_ranges (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, $2::uuid, 'polygon', '1d', $3, '2025-05-01T04:00:00Z', '2026-09-01T04:00:00Z', '2026-08-31T22:00:00Z', 'eod', 'USD', $4::timestamptz, $4::timestamptz + interval '100 years')
       returning bar_range_id::text as id`,
      [listingId, MARKET_SOURCE_ID, basis, fetchedAt],
    );
    await client.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       select $1::uuid, d + interval '4 hours', c, c, c, c, 1000000
         from (select d, row_number() over (order by d) as n from generate_series('2025-05-01'::timestamptz, '2026-08-31'::timestamptz, interval '1 day') d
                where extract(isodow from d) < 6) s,
              lateral (select (${close})::numeric as c) p`,
      [rows[0]!.id],
    );
  };
  // Split-adjusted: a steady 0.1% a session. Unadjusted, fetched later: the same until a 10-for-1 split cuts it tenfold.
  await range(NVDA.listing_id, "split_adjusted", "2026-08-31T22:00:00Z", "100 * power(1.001, n)");
  await range(NVDA.listing_id, "unadjusted", "2026-08-31T22:00:00Z", "case when n < 300 then 1000 * power(1.001, n) else 100 * power(1.001, n) end");
  const listing = { id: NVDA.listing_id, label: "NVDA", timezone: NY };
  const read = { issuer_id: NVDA.issuer_id, as_of: AS_OF, user_id: null };

  const noSpy = await loadMarketBars(db, read, listing);
  assert.equal(noSpy.status, "ok");
  if (noSpy.status !== "ok") return;
  const closes = noSpy.data.target.bars.map((bar) => Number(bar.close));
  const worst = Math.min(...closes.slice(1).map((close, n) => close / closes[n]! - 1));
  assert.ok(worst > 0, `every read return is the steady +0.1%, got a worst of ${worst}`);
  assert.deepEqual(noSpy.data.benchmark, { ok: false, reason: "benchmark_not_on_file", detail: "no SPY listing is on file" });
  const structure = marketStructure(noSpy);
  assert.ok(structure.status === "ok" && structure.data.volatility.ok && structure.data.volatility.range_52w.ok);
  assert.ok(structure.data.volatility.vol_20d < 0.01, "a steady series has almost no volatility");
  assert.ok(structure.data.volatility.range_52w.drawdown_from_52w_high === 0, "the last close is the high");

  // A SPY listing with no stored bars still declines, by its own reason.
  const { rows: [spy] } = await client.query<{ id: string }>(
    `with i as (insert into issuers (legal_name) values ('SPDR S&P 500 ETF Trust') returning issuer_id),
          n as (insert into instruments (issuer_id, asset_type) select issuer_id, 'etf' from i returning instrument_id)
     insert into listings (instrument_id, mic, ticker, trading_currency, timezone) select instrument_id, 'ARCX', 'SPY', 'USD', $1 from n
     returning listing_id::text as id`,
    [NY],
  );
  const noBars = await loadMarketBars(db, read, listing);
  assert.ok(noBars.status === "ok");
  assert.deepEqual(noBars.data.benchmark, { ok: false, reason: "benchmark_not_on_file", detail: "no SPY split-adjusted daily bars are stored by the cutoff" });

  await range(spy!.id, "split_adjusted", "2026-08-31T22:00:00Z", "400 * power(1.0005, n) * (1 + 0.01 * sin(n))");
  const withSpy = await loadMarketBars(db, read, listing);
  assert.ok(withSpy.status === "ok" && !("ok" in withSpy.data.benchmark));
  assert.equal(withSpy.data.benchmark.bars.length, noSpy.data.target.bars.length);
  assert.equal(withSpy.data.benchmark.bars.at(-1)!.date, "2026-08-31");
});

test("the bars read are the range with the latest end in two years, the longest of those, never one on a basis before a split executed by the cutoff, and SPY is a dollar listing with bars", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for market bar coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "chat-market-bars-pick");
  const client = await connectedClient(t, databaseUrl);
  await seedGoldenDataset(client);
  const db = client as unknown as QueryExecutor;

  // A split-adjusted daily range of every weekday from `from` to `to`, stamped at New York midnight, stored at `fetchedAt`.
  const range = async (listingId: string, from: string, to: string, fetchedAt: string) => {
    const { rows } = await client.query<{ id: string }>(
      `insert into market_bar_ranges (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, $2::uuid, 'polygon', '1d', 'split_adjusted', $3::date + interval '4 hours', $4::date + interval '28 hours', $5::timestamptz, 'eod', 'USD', $5::timestamptz, $5::timestamptz + interval '100 years')
       returning bar_range_id::text as id`,
      [listingId, MARKET_SOURCE_ID, from, to, fetchedAt],
    );
    await client.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       select $1::uuid, d + interval '4 hours', c, c, c, c, 1000000
         from (select d, row_number() over (order by d) as n from generate_series($2::timestamptz, $3::timestamptz, interval '1 day') d
                where extract(isodow from d) < 6) s,
              lateral (select 100 + n * 0.1 as c) p`,
      [rows[0]!.id, `${from}T00:00:00Z`, `${to}T00:00:00Z`],
    );
  };
  const dates = async (listingId: string, label: string) => {
    const read = await loadMarketBars(db, { issuer_id: NVDA.issuer_id, as_of: AS_OF, user_id: null }, { id: listingId, label, timezone: NY });
    return read.status === "ok" ? [read.data.target.bars[0]!.date, read.data.target.bars.at(-1)!.date] : read.status;
  };

  // An old backfill reaching far back, and a fresh year: the fresh one is current.
  await range(NVDA.listing_id, "2023-05-01", "2025-05-01", "2025-05-02T00:00:00Z");
  await range(NVDA.listing_id, "2025-08-31", "2026-08-31", "2026-08-31T22:00:00Z");
  assert.deepEqual(await dates(NVDA.listing_id, "NVDA"), ["2025-09-01", "2026-08-31"]);
  // As current, and two years long: it is read whole, as SPY's are for reactions up to two years back.
  await range(NVDA.listing_id, "2024-08-23", "2026-08-31", "2026-08-31T21:00:00Z");
  assert.deepEqual(await dates(NVDA.listing_id, "NVDA"), ["2024-09-02", "2026-08-31"]);
  const { rows: [spy] } = await client.query<{ id: string }>(
    `with i as (insert into issuers (legal_name) values ('SPDR S&P 500 ETF Trust') returning issuer_id),
          n as (insert into instruments (issuer_id, asset_type) select issuer_id, 'etf' from i returning instrument_id)
     insert into listings (instrument_id, mic, ticker, trading_currency, timezone) select instrument_id, 'ARCX', 'SPY', 'USD', $1 from n
     returning listing_id::text as id`,
    [NY],
  );
  await range(spy!.id, "2024-08-23", "2026-08-31", "2026-08-31T22:00:00Z");
  const withSpy = await loadMarketBars(db, { issuer_id: NVDA.issuer_id, as_of: AS_OF, user_id: null }, { id: NVDA.listing_id, label: "NVDA", timezone: NY });
  assert.ok(withSpy.status === "ok" && !("ok" in withSpy.data.benchmark));
  assert.equal(withSpy.data.benchmark.bars[0]!.date, "2024-09-02", "SPY's closes reach an earnings reaction 23 months back");
  // Two more listings named SPY, each sorting first by venue: one in euros with bars, one in dollars with none. The benchmark is still the dollar one with bars.
  const otherSpy = async (mic: string, currency: string) => (await client.query<{ id: string }>(
    `insert into listings (instrument_id, mic, ticker, trading_currency, timezone)
     select instrument_id, $1, 'SPY', $2, $3 from listings where listing_id = $4::uuid
     returning listing_id::text as id`,
    [mic, currency, NY, spy!.id],
  )).rows[0]!.id;
  await range(await otherSpy("AQXE", "EUR"), "2024-08-23", "2026-08-31", "2026-08-31T22:00:00Z");
  await otherSpy("AMEX", "USD");
  assert.equal((await benchmarkListing(db, AS_OF))?.id, spy!.id);

  // A range stored before a 4-for-1 split that executed by the cutoff is on another basis.
  const { rows: [splitter] } = await client.query<{ id: string }>(
    `with i as (insert into issuers (legal_name) values ('Splitter Inc.') returning issuer_id),
          n as (insert into instruments (issuer_id, asset_type) select issuer_id, 'common_stock' from i returning instrument_id)
     insert into listings (instrument_id, mic, ticker, trading_currency, timezone) select instrument_id, 'XNAS', 'SPLT', 'USD', $1 from n
     returning listing_id::text as id`,
    [NY],
  );
  await client.query(
    `insert into listing_splits (listing_id, execution_date, split_from, split_to, source_id) values ($1::uuid, '2026-06-10', 1, 4, $2::uuid)`,
    [splitter!.id, MARKET_SOURCE_ID],
  );
  await range(splitter!.id, "2024-06-03", "2026-06-05", "2026-06-05T22:00:00Z");
  assert.equal(await dates(splitter!.id, "SPLT"), "not_on_file");
  await range(splitter!.id, "2026-06-15", "2026-08-31", "2026-08-31T22:00:00Z");
  assert.deepEqual(await dates(splitter!.id, "SPLT"), ["2026-06-15", "2026-08-31"]);
});

test("the bars read are the longest range current at the cutoff, so a Symbol overview range fetched the next morning, or one holding only a forming bar, never hides chat's two years", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for market bar coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "chat-market-bars-current");
  const client = await connectedClient(t, databaseUrl);
  await seedGoldenDataset(client);
  const db = client as unknown as QueryExecutor;
  const { rows: [listing] } = await client.query<{ id: string }>(
    `with i as (insert into issuers (legal_name) values ('Longrange Inc.') returning issuer_id),
          n as (insert into instruments (issuer_id, asset_type) select issuer_id, 'common_stock' from i returning instrument_id)
     insert into listings (instrument_id, mic, ticker, trading_currency, timezone) select instrument_id, 'XNAS', 'LONG', 'USD', $1 from n
     returning listing_id::text as id`,
    [NY],
  );
  // A split-adjusted daily range of every weekday from `from` to `to`, stamped at New York midnight, ending at `end`, stored at `fetchedAt`.
  const range = async (from: string, to: string, end: string, fetchedAt: string) => {
    const { rows } = await client.query<{ id: string }>(
      `insert into market_bar_ranges (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, $2::uuid, 'polygon', '1d', 'split_adjusted', $3::date + interval '4 hours', $4::timestamptz, $5::timestamptz, 'eod', 'USD', $5::timestamptz, $5::timestamptz + interval '100 years')
       returning bar_range_id::text as id`,
      [listing!.id, MARKET_SOURCE_ID, from, end, fetchedAt],
    );
    await client.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       select $1::uuid, d + interval '4 hours', 100, 100, 100, 100, 1000000
         from generate_series($2::timestamptz, $3::timestamptz, interval '1 day') d where extract(isodow from d) < 6`,
      [rows[0]!.id, `${from}T00:00:00Z`, `${to}T00:00:00Z`],
    );
  };
  const dates = async (asOf: string) => {
    const read = await loadMarketBars(db, { issuer_id: NVDA.issuer_id, as_of: asOf, user_id: null }, { id: listing!.id, label: "LONG", timezone: NY });
    return read.status === "ok" ? [read.data.target.bars[0]!.date, read.data.target.bars.at(-1)!.date] : read.status;
  };

  // Chat's hydration stores two years through Friday 2026-08-28, after its close.
  await range("2024-08-28", "2026-08-28", "2026-08-29T04:00:00Z", "2026-08-28T22:00:00Z");
  // Saturday morning the Symbol overview asks for 1M and 5D ending now, rounded up to the next New York midnight:
  // both end a day later, on the same last session.
  await range("2026-07-29", "2026-08-28", "2026-08-30T04:00:00Z", "2026-08-29T14:00:00Z");
  await range("2026-08-24", "2026-08-28", "2026-08-30T04:00:00Z", "2026-08-29T14:05:00Z");
  assert.deepEqual(await dates("2026-08-30T12:00:00Z"), ["2024-09-02", "2026-08-28"]);
  // Monday before the close, a range holding only Monday's forming bar has no completed session to read.
  await range("2026-08-31", "2026-08-31", "2026-09-01T04:00:00Z", "2026-08-31T15:00:00Z");
  assert.deepEqual(await dates("2026-08-31T16:00:00Z"), ["2024-09-02", "2026-08-28"]);
  // After Monday's close that bar is still the 11:00 price it was fetched at, not Monday's close.
  assert.deepEqual(await dates("2026-08-31T21:00:00Z"), ["2024-09-02", "2026-08-28"]);
});
