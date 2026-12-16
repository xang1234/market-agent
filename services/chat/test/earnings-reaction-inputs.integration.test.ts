import assert from "node:assert/strict";
import test from "node:test";

import { bootstrapDatabase, connectedClient, dockerAvailable } from "../../../db/test/docker-pg.ts";
import type { QueryExecutor } from "../../shared/src/http.ts";
import { loadEarningsReactionInputs } from "../src/dossier-loaders.ts";
import { GOLDEN_COMPANIES, MARKET_SOURCE_ID, seedGoldenDataset } from "./golden/dataset.ts";

const NVDA = GOLDEN_COMPANIES.find((company) => company.ticker === "NVDA")!;
const AS_OF = "2026-09-01T00:00:00.000Z";
const USER = "7a000000-0000-4000-8000-000000000001";
const OTHER_USER = "7a000000-0000-4000-8000-000000000002";
const FINVIZ = "00000000-0000-4000-a000-000000000015";

test("the reactions read every Item 2.02 8-K, completed split-adjusted close and named EPS next Q capture known by the cutoff, and nothing else", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for earnings-reaction input coverage");
    return;
  }
  const { databaseUrl } = await bootstrapDatabase(t, "chat-earnings-reactions");
  const client = await connectedClient(t, databaseUrl);
  await seedGoldenDataset(client);
  for (const [id, email] of [[USER, "reader@example.test"], [OTHER_USER, "other@example.test"]]) {
    await client.query(`insert into users (user_id, email) values ($1::uuid, $2)`, [id, email]);
  }
  const source = async (url: string, user: string | null = null) => {
    const { rows } = await client.query<{ id: string }>(
      `insert into sources (provider, kind, canonical_url, trust_tier, license_class, retrieved_at, user_id)
       values ('sec_edgar', 'filing', $1, 'primary', 'public', '2026-01-01T00:00:00Z', $2::uuid) returning source_id::text as id`,
      [url, user],
    );
    return rows[0]!.id;
  };
  const event = async (sourceId: string, payload: Record<string, string>, occurredAt: string, createdAt = occurredAt) => {
    const { rows } = await client.query<{ id: string }>(
      `insert into events (event_type, occurred_at, status, source_claim_ids, source_ids, payload_json, created_at)
       values ('guidance_update', $1::timestamptz, 'reported', '[]', $2::jsonb, $3::jsonb, $4::timestamptz) returning event_id::text as id`,
      [occurredAt, JSON.stringify([sourceId]), JSON.stringify(payload), createdAt],
    );
    await client.query(`insert into event_subjects (event_id, subject_kind, subject_id, role, created_at) values ($1::uuid, 'issuer', $2::uuid, 'subject', $3::timestamptz)`, [rows[0]!.id, NVDA.issuer_id, createdAt]);
  };
  const results = await source("https://www.sec.gov/Archives/edgar/data/1045810/000104581026000073.txt");
  await event(results, { form: "8-K", accession: "0001045810-26-000073", item_code: "2.02" }, "2026-08-26T00:00:00Z");
  // The same filing's Item 9.01 is not a release.
  await event(results, { form: "8-K", accession: "0001045810-26-000073", item_code: "9.01" }, "2026-08-26T00:00:00Z");
  // An amendment, a release filed after the cutoff, one recorded after it, and another user's.
  await event(await source("https://example.test/amendment"), { form: "8-K/A", accession: "0001045810-26-000074", item_code: "2.02" }, "2026-08-28T00:00:00Z");
  await event(await source("https://example.test/later"), { form: "8-K", accession: "0001045810-26-000090", item_code: "2.02" }, "2026-09-02T00:00:00Z");
  await event(await source("https://example.test/recorded-later"), { form: "8-K", accession: "0001045810-26-000051", item_code: "2.02" }, "2026-05-20T00:00:00Z", "2026-09-05T00:00:00Z");
  await event(await source("https://example.test/private", OTHER_USER), { form: "8-K", accession: "0001045810-26-000052", item_code: "2.02" }, "2026-05-21T00:00:00Z");

  let ranges = 0;
  const range = async (basis: string, fetchedAt: string, bars: ReadonlyArray<readonly [string, number]>) => {
    ranges += 1;
    const { rows } = await client.query<{ bar_range_id: string }>(
      `insert into market_bar_ranges
         (listing_id, source_id, provider, interval, adjustment_basis, range_start, range_end,
          as_of, delay_class, currency, fetched_at, expires_at)
       values ($1::uuid, $2::uuid, 'polygon', '1d', $3, $5::timestamptz, '2026-08-31T04:00:00Z',
               '2026-08-31T04:00:00Z', 'eod', 'USD', $4::timestamptz, $4::timestamptz + interval '100 years')
       returning bar_range_id::text as bar_range_id`,
      [NVDA.listing_id, MARKET_SOURCE_ID, basis, fetchedAt, `2026-08-0${ranges}T00:00:00Z`],
    );
    for (const [date, close] of bars) {
      await client.query(
        `insert into market_bars (bar_range_id, ts, open, high, low, close, volume) values ($1::uuid, $2::timestamptz, $3, $3, $3, $3, 1)`,
        [rows[0]!.bar_range_id, date.includes("T") ? date : `${date}T04:00:00.000Z`, close],
      );
    }
    return rows[0]!.bar_range_id;
  };
  // Bars stamped at New York midnight; the overnight-stamped one (20:30 EDT on Aug 27) is the Aug 28 session, fetched before it closed.
  const stored = await range("split_adjusted", "2026-08-31T22:00:00Z", [["2026-08-25", 180], ["2026-08-27", 171], ["2026-08-28T00:30:00.000Z", 1]]);
  const mine = new Set([stored, await range("split_adjusted", "2026-08-28T15:00:00Z", [["2026-08-28T00:30:00.000Z", 2]])]);
  // Fetched after the cutoff's reference date, fetched after the cutoff on its New York date, and dividend-adjusted: none is read.
  mine.add(await range("split_adjusted", "2026-09-05T22:00:00Z", [["2026-08-25", 999]]));
  mine.add(await range("split_adjusted", "2026-09-01T01:00:00Z", [["2026-08-25", 555]]));
  mine.add(await range("split_and_div_adjusted", "2026-08-31T22:00:00Z", [["2026-08-25", 777]]));

  const capture = (day: string, retrieved: string, field: string, value: string, period: string | null) => client.query(
    `insert into consensus_captures (issuer_id, listing_id, source_id, captured_on, retrieved_at, field_key, raw_label, raw_value, value, unit, fiscal_period, fiscal_period_basis)
     values ($1::uuid, $2::uuid, $3::uuid, $4::date, $5::timestamptz, $6, 'EPS next Q', $7::text, $7::numeric, 'usd_per_share', $8, $9)`,
    [NVDA.issuer_id, NVDA.listing_id, FINVIZ, day, retrieved, field, value, period, period === null ? null : "test basis"],
  );
  await capture("2026-08-10", "2026-08-10T12:00:00Z", "eps_next_q", "1.01", "FY2027 Q2");
  // Unnamed, another field, and retrieved after the cutoff.
  await capture("2026-08-11", "2026-08-11T12:00:00Z", "eps_next_q", "1.02", null);
  await capture("2026-08-12", "2026-08-12T12:00:00Z", "eps_next_y", "4.50", "FY2027");
  await capture("2026-08-13", "2026-09-02T12:00:00Z", "eps_next_q", "1.03", "FY2027 Q2");

  const inputs = await loadEarningsReactionInputs(client as unknown as QueryExecutor, { issuer_id: NVDA.issuer_id, as_of: AS_OF, user_id: USER }, { id: NVDA.listing_id, label: "NVDA", timezone: "America/New_York" });
  assert.deepEqual(inputs.releases, [{ accession: "0001045810-26-000073", filed_on: "2026-08-26", source_id: results }]);
  // The golden dataset's own range is read too; of this test's ranges, only the completed closes of the first are.
  assert.deepEqual(inputs.bars.filter((bar) => mine.has(bar.range_id)).map((bar) => [bar.range_id, bar.date, bar.close]).sort((a, b) => a[1]!.localeCompare(b[1]!)), [[stored, "2026-08-25", "180"], [stored, "2026-08-27", "171"], [stored, "2026-08-28", "1"]]);
  assert.deepEqual(inputs.captures.map((row) => [row.captured_on, row.field_key, row.raw_value, row.fiscal_period]), [["2026-08-10", "eps_next_q", "1.01", "FY2027 Q2"]]);
});
