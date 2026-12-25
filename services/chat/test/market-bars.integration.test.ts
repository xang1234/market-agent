import assert from "node:assert/strict";
import test from "node:test";

import { bootstrapDatabase, connectedClient, dockerAvailable } from "../../../db/test/docker-pg.ts";
import type { QueryExecutor } from "../../shared/src/http.ts";
import { loadMarketBars } from "../src/dossier-loaders.ts";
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

  // Every weekday from 2025-05-01 to 2026-08-28, stamped at New York midnight, priced by `close(n)` for the n-th.
  const range = async (listingId: string, basis: string, fetchedAt: string, close: string) => {
    const { rows } = await client.query<{ id: string }>(
      `insert into market_bar_ranges (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end, as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, $2::uuid, 'polygon', '1d', $3, '2025-05-01T04:00:00Z', '2026-08-29T04:00:00Z', '2026-08-29T04:00:00Z', 'eod', 'USD', $4::timestamptz, $4::timestamptz + interval '100 years')
       returning bar_range_id::text as id`,
      [listingId, MARKET_SOURCE_ID, basis, fetchedAt],
    );
    await client.query(
      `insert into market_bars (bar_range_id, ts, open, high, low, close, volume)
       select $1::uuid, d + interval '4 hours', c, c, c, c, 1000000
         from (select d, row_number() over (order by d) as n from generate_series('2025-05-01'::timestamptz, '2026-08-28'::timestamptz, interval '1 day') d
                where extract(isodow from d) < 6) s,
              lateral (select (${close})::numeric as c) p`,
      [rows[0]!.id],
    );
  };
  // Split-adjusted: a steady 0.1% a session. Unadjusted, fetched later: the same until a 10-for-1 split cuts it tenfold.
  await range(NVDA.listing_id, "split_adjusted", "2026-08-30T22:00:00Z", "100 * power(1.001, n)");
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

  await range(spy!.id, "split_adjusted", "2026-08-30T22:00:00Z", "400 * power(1.0005, n) * (1 + 0.01 * sin(n))");
  const withSpy = await loadMarketBars(db, read, listing);
  assert.ok(withSpy.status === "ok" && !("ok" in withSpy.data.benchmark));
  assert.equal(withSpy.data.benchmark.bars.length, noSpy.data.target.bars.length);
  assert.equal(withSpy.data.benchmark.bars.at(-1)!.date, "2026-08-28");
});
