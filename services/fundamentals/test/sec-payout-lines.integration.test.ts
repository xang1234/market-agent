// Dividends paid and share repurchases (#910) certify from the common stock
// lines, PaymentsOfDividendsCommonStock (MCD) and
// PaymentsForRepurchaseOfCommonStock, or from the line for every class of
// equity for a filer that tags only that (AAPL tags PaymentsOfDividends), with
// that concept recorded. A filing that tags both is read as common stock.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { bootstrapDatabase, connectedPool, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import { US_GAAP_TO_METRIC_KEY } from "../src/sec-edgar.ts";
import { backfillSecCompanionStatements, createSecBackedStatementRepository } from "../src/sec-facts-repository.ts";
import { secCompanyFetcher } from "./fakes.ts";

const ISSUER_ID = "34910000-0000-4000-8000-000000000001";
const SOURCE_ID = "34910000-0000-4000-8000-000000000003";
const DIVIDENDS = { kind: "all_classes_dividends", concept: "PaymentsOfDividends" };
const REPURCHASES = { kind: "all_equity_repurchases", concept: "PaymentsForRepurchaseOfEquity" };

type Value = { start: string; end: string; val: number; accn: string; fy: number; fp: string; form: string; filed: string };

// Each fiscal year's 10-K, filed the February after it ends.
const tenK = (fy: number) => ({ accn: `0000000910-${String(fy + 1).slice(2)}-000001`, fy, fp: "FY", form: "10-K", filed: `${fy + 1}-02-01` });
const year = (filing: number, of: number, val: number): Value => ({ start: `${of}-01-01`, end: `${of}-12-31`, val, ...tenK(filing) });

function companyFacts(lines: Record<string, Value[]>) {
  const byConcept = { Revenues: [year(2024, 2024, 1000)], NetCashProvidedByUsedInOperatingActivities: [year(2024, 2024, 900)], ...lines };
  return {
    cik: 910,
    entityName: "Payout Corp",
    facts: { "us-gaap": Object.fromEntries(Object.entries(byConcept).map(([concept, values]) => [concept, { label: "", description: "", units: { USD: values.map((v) => ({ ...v, val_token: String(v.val) })) } }])) },
  };
}

async function setUp(t: test.TestContext, name: string) {
  const { databaseUrl } = await bootstrapDatabase(t, name);
  const db = await connectedPool(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'Payout Corp', '910')`, [ISSUER_ID]);
  const download = { facts: companyFacts({}) };
  const options = { fetcher: secCompanyFetcher(() => download.facts, { completed_at: "2026-03-01T15:00:00.000Z" }), sourceId: SOURCE_ID, logger: { warn: () => {} } } as const;
  const lookup = (fiscal_period: "Q1" | "Q2" | "FY" = "FY") => createSecBackedStatementRepository(db, options)
    .find({ issuer_id: ISSUER_ID, family: "income", basis: "as_reported", fiscal_year: 2024, fiscal_period });
  const backfill = () => backfillSecCompanionStatements(db, { issuerId: ISSUER_ID, ...options });
  const stored = async () => (await db.query<{ metric_key: string; period: string; method: string; value: string; flags: unknown[]; certified: boolean }>(
    `select m.metric_key, f.fiscal_period::text as period, f.method::text as method, f.value_num::text as value, f.quality_flags as flags,
            exists (select 1 from fact_financial_contexts c where c.fact_id = f.fact_id) as certified
       from facts f join metrics m on m.metric_id = f.metric_id
      where f.subject_id = $1 and m.metric_key in ('dividends_paid', 'share_repurchases') and f.invalidated_at is null
      order by m.metric_key, f.fiscal_period, f.method, f.created_at`,
    [ISSUER_ID],
  )).rows;
  return { db, download, lookup, backfill, stored };
}

test("dividends paid and share repurchases certify from the common stock lines, or the line for every class with its scope", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for certification coverage");
    return;
  }

  await t.test("common stock lines (MCD) certify unscoped", async (t) => {
    const { download, lookup, stored } = await setUp(t, "fin-payout-common");
    download.facts = companyFacts({ PaymentsOfDividendsCommonStock: [year(2024, 2024, 150)], PaymentsForRepurchaseOfCommonStock: [year(2024, 2024, 250)] });
    await lookup();
    assert.deepEqual(await stored(), [
      { metric_key: "dividends_paid", period: "FY", method: "reported", value: "150", flags: [], certified: true },
      { metric_key: "share_repurchases", period: "FY", method: "reported", value: "250", flags: [], certified: true },
    ]);
  });

  await t.test("the lines for every class of equity (AAPL's dividends) certify with their concept recorded", async (t) => {
    const { download, lookup, stored } = await setUp(t, "fin-payout-all-classes");
    download.facts = companyFacts({ PaymentsOfDividends: [year(2024, 2024, 160)], PaymentsForRepurchaseOfEquity: [year(2024, 2024, 260)] });
    await lookup();
    assert.deepEqual(await stored(), [
      { metric_key: "dividends_paid", period: "FY", method: "reported", value: "160", flags: [DIVIDENDS], certified: true },
      { metric_key: "share_repurchases", period: "FY", method: "reported", value: "260", flags: [REPURCHASES], certified: true },
    ]);
  });

  await t.test("a filing that tags both stores one figure each, the common stock line, unscoped", async (t) => {
    const { download, lookup, stored } = await setUp(t, "fin-payout-both-tags");
    download.facts = companyFacts({
      PaymentsOfDividends: [year(2024, 2024, 160)],
      PaymentsOfDividendsCommonStock: [year(2024, 2024, 150)],
      PaymentsForRepurchaseOfEquity: [year(2024, 2024, 260)],
      PaymentsForRepurchaseOfCommonStock: [year(2024, 2024, 250)],
    });
    await lookup();
    assert.deepEqual(await stored(), [
      { metric_key: "dividends_paid", period: "FY", method: "reported", value: "150", flags: [], certified: true },
      { metric_key: "share_repurchases", period: "FY", method: "reported", value: "250", flags: [], certified: true },
    ]);
  });

  await t.test("a later 10-K's restatement of dividends for every class keeps the scope", async (t) => {
    const { download, lookup, stored } = await setUp(t, "fin-payout-restated");
    download.facts = companyFacts({ PaymentsOfDividends: [year(2024, 2024, 160), year(2025, 2024, 161), year(2025, 2025, 170)] });
    await lookup();
    assert.deepEqual(await stored(), [
      { metric_key: "dividends_paid", period: "FY", method: "reported", value: "160", flags: [DIVIDENDS], certified: true },
      { metric_key: "dividends_paid", period: "FY", method: "restated", value: "161", flags: [DIVIDENDS], certified: true },
    ]);
  });

  // A 10-Q states cash flows year to date, so Q2 is six months less Q1.
  await t.test("a second quarter derives from year-to-date 10-Q lines, scoped as its inputs", async (t) => {
    const { download, lookup, stored } = await setUp(t, "fin-payout-quarter");
    const tenQ = (fp: string, end: string, val: number): Value => ({ start: "2024-01-01", end, val, accn: `0000000910-24-00010${fp.slice(1)}`, fy: 2024, fp, form: "10-Q", filed: `2024-0${Number(fp.slice(1)) * 3 + 2}-01` });
    download.facts = companyFacts({ PaymentsOfDividends: [tenQ("Q1", "2024-03-31", 40), tenQ("Q2", "2024-06-30", 85)] });
    download.facts.facts["us-gaap"].Revenues!.units.USD.push(
      { start: "2024-01-01", end: "2024-03-31", val: 250, val_token: "250", accn: "0000000910-24-000101", fy: 2024, fp: "Q1", form: "10-Q", filed: "2024-05-01" },
      { start: "2024-04-01", end: "2024-06-30", val: 250, val_token: "250", accn: "0000000910-24-000102", fy: 2024, fp: "Q2", form: "10-Q", filed: "2024-08-01" },
    );
    await lookup("Q1");
    await lookup("Q2");
    const quarters = (await stored()).filter((row) => row.period !== "FY").map(({ period, value, flags }) => [period, value, flags.some((flag) => (flag as { kind?: string }).kind === DIVIDENDS.kind)]);
    assert.deepEqual(quarters, [["Q1", "40", true], ["Q2", "45", true]]);
  });

  await t.test("an issuer ingested before #910 gains certified lines on the next backfill, and a rerun adds nothing", async (t) => {
    const { download, lookup, backfill, stored } = await setUp(t, "fin-payout-backfill");
    download.facts = companyFacts({ PaymentsOfDividends: [year(2024, 2024, 160)], PaymentsForRepurchaseOfCommonStock: [year(2024, 2024, 250)] });
    const map = US_GAAP_TO_METRIC_KEY as Record<string, string>;
    const added = ["PaymentsOfDividendsCommonStock", "PaymentsOfDividends", "PaymentsForRepurchaseOfCommonStock", "PaymentsForRepurchaseOfEquity"];
    const mapped = added.map((concept) => [concept, map[concept]!] as const);
    for (const concept of added) delete map[concept];
    try {
      await lookup();
    } finally {
      for (const [concept, key] of mapped) map[concept] = key;
    }
    assert.deepEqual(await stored(), []);
    const rows = [
      { metric_key: "dividends_paid", period: "FY", method: "reported", value: "160", flags: [DIVIDENDS], certified: true },
      { metric_key: "share_repurchases", period: "FY", method: "reported", value: "250", flags: [], certified: true },
    ];
    await backfill();
    assert.deepEqual(await stored(), rows);
    await backfill();
    assert.deepEqual(await stored(), rows, "a rerun adds nothing");
  });
});
