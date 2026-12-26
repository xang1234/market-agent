import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { bootstrapDatabase, connectedClient, dockerAvailable } from "../../../db/test/docker-pg.ts";
import type { QueryExecutor } from "../../shared/src/http.ts";
import { loadDailyCloses, loadWindowCloses } from "../src/dossier-loaders.ts";
import { GOLDEN_COMPANIES, MARKET_SOURCE_ID, seedGoldenDataset } from "./golden/dataset.ts";

const NVDA = GOLDEN_COMPANIES.find((company) => company.ticker === "NVDA")!;
const AS_OF = "2026-09-01T00:00:00.000Z";

const READ = { issuer_id: NVDA.issuer_id, as_of: AS_OF, user_id: null };
const LISTING = { id: NVDA.listing_id, label: "NVDA", timezone: "America/New_York" };

// A seeded database and a way to store a daily bar range in it.
async function seeded(t: TestContext, name: string) {
  const { databaseUrl } = await bootstrapDatabase(t, name);
  const client = await connectedClient(t, databaseUrl);
  await seedGoldenDataset(client);
  // Daily bars stamped at New York midnight (EDT in August), as Polygon's are stored.
  const range = async (basis: string, fetchedAt: string, bars: ReadonlyArray<readonly [string, number]>) => {
    const { rows } = await client.query<{ bar_range_id: string }>(
      `insert into market_bar_ranges
         (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end,
          as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, $2::uuid, 'polygon', '1d', $3, $5::timestamptz, '2026-08-31T04:00:00Z',
               '2026-08-31T04:00:00Z', 'eod', 'USD', $4::timestamptz, $4::timestamptz + interval '100 years')
       returning bar_range_id::text as bar_range_id`,
      [NVDA.listing_id, MARKET_SOURCE_ID, basis, fetchedAt, `${bars.at(-1)![0].slice(0, 10)}T00:00:00Z`],
    );
    for (const [date, close] of bars) {
      await client.query(
        `insert into market_bars (bar_range_id, ts, open, high, low, close, volume) values ($1::uuid, $2::timestamptz, $3, $3, $3, $3, 1)`,
        [rows[0]!.bar_range_id, date.includes("T") ? date : `${date}T04:00:00.000Z`, close],
      );
    }
  };
  return { db: client as unknown as QueryExecutor, range };
}

test("each window's start close is the latest stored split-adjusted close in the week to its date, on a basis known by the cutoff", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for window-close coverage");
    return;
  }
  const { db, range } = await seeded(t, "chat-window-closes");
  // 2025-08-31 is a Sunday, so the 1-year start is Friday's close. The 5-year start's only bar is 7 days before it, outside the week.
  await range("split_adjusted", "2026-08-31T22:00:00Z", [["2025-08-28", 158], ["2025-08-29", 160], ["2023-08-30", 99], ["2023-08-31", 100], ["2021-08-24", 48]]);
  // Fetched after the cutoff, so its split basis is unknown then; and a dividend-adjusted range.
  await range("split_adjusted", "2026-09-05T22:00:00Z", [["2025-08-29", 999], ["2021-08-31", 999]]);
  await range("split_and_div_adjusted", "2026-08-31T22:00:00Z", [["2021-08-31", 777]]);
  // An overnight-stamped bar (20:30 EDT on Aug 30 is the Aug 31 session) fetched at 11:00 EDT that day: still forming, not a close.
  await range("split_adjusted", "2021-08-31T15:00:00Z", [["2021-08-31T00:30:00.000Z", 555], ["2021-08-20", 1]]);
  // So is a bar stamped at New York midnight for that session, fetched at the same hour.
  await range("split_adjusted", "2021-08-31T15:00:00Z", [["2021-08-31", 556], ["2021-08-19", 2]]);

  const closes = await loadWindowCloses(db, READ, LISTING, "2026-08-31");
  assert.deepEqual(closes, [
    { years: 1, date: "2025-08-29", close: "160", source_id: MARKET_SOURCE_ID, as_filed_on: "2026-08-31" },
    { years: 3, date: "2023-08-31", close: "100", source_id: MARKET_SOURCE_ID, as_filed_on: "2026-08-31" },
  ]);
});

test("the floor math's closes are every stored split-adjusted session of the five years to the price, one a session, on a basis known by the cutoff", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for daily-close coverage");
    return;
  }
  const { db, range } = await seeded(t, "chat-daily-closes");
  // The golden seed stores this listing's bars from 2025-12-01; these sit before them. 2021-08-27 is before the window; 2021-08-31 opens it.
  await range("split_adjusted", "2026-08-31T22:00:00Z", [["2025-11-28", 178], ["2023-03-15", 36], ["2021-08-31", 50], ["2021-08-27", 49]]);
  // A session both ranges hold, fetched earlier here, so the range above is read; and a session only this range holds.
  await range("split_adjusted", "2026-08-30T22:00:00Z", [["2025-11-28", 111], ["2024-01-02", 90]]);
  // Fetched after the cutoff, a dividend-adjusted range, and a bar still forming when fetched.
  await range("split_adjusted", "2026-09-05T22:00:00Z", [["2025-05-01", 999]]);
  await range("split_and_div_adjusted", "2026-08-31T22:00:00Z", [["2025-05-02", 777]]);
  // 20:30 EDT on Sep 1 is the Sep 2 session, fetched at 11:00 EDT that day.
  await range("split_adjusted", "2021-09-02T15:00:00Z", [["2021-09-02T00:30:00.000Z", 555], ["2021-09-01", 60]]);

  const closes = await loadDailyCloses(db, READ, LISTING, "2026-08-31");
  assert.ok(closes.every((close, i) => i === 0 || close.date < closes[i - 1]!.date), "newest first, one close a session");
  assert.deepEqual(closes.filter((close) => close.date < "2025-12-01").map(({ date, close, as_filed_on }) => [date, close, as_filed_on]), [
    ["2025-11-28", "178", "2026-08-31"],
    ["2024-01-02", "90", "2026-08-31"],
    ["2023-03-15", "36", "2026-08-31"],
    ["2021-09-01", "60", "2026-08-31"],
    ["2021-08-31", "50", "2026-08-31"],
  ]);
});
