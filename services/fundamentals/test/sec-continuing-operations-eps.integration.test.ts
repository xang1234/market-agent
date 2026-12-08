// EPS a filer tags as IncomeLossFromContinuingOperationsPer{Basic,Diluted}Share
// instead of the total EarningsPerShare{Basic,Diluted} certifies (MNST, #875),
// recording that concept, since it excludes discontinued operations. A filing
// that tags both keeps the total, a later one included, as for OCF (#743, #752).

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { bootstrapDatabase, connectedPool, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import { createSecCompanyFactsHttpFetcher } from "../src/sec-edgar-http.ts";
import { createSecBackedStatementRepository } from "../src/sec-facts-repository.ts";

const ISSUER_ID = "34875000-0000-4000-8000-000000000001";
const FALLBACK_SOURCE_ID = "34875000-0000-4000-8000-000000000003";
const CONTINUING = "IncomeLossFromContinuingOperationsPerDilutedShare";
const CONTINUING_BASIC = "IncomeLossFromContinuingOperationsPerBasicShare";
const TOTAL = "EarningsPerShareDiluted";
const SCOPE = { kind: "continuing_operations_eps", concept: CONTINUING };
const BASIC_SCOPE = { kind: "continuing_operations_eps", concept: CONTINUING_BASIC };

type Value = { start: string; end: string; val: number; accn: string; fy: number; fp: string; form: string; filed: string };
type Period = "Q1" | "Q2" | "Q3" | "Q4" | "FY";

// Each fiscal year's 10-K, filed the February after it ends.
const tenK = (fy: number) => ({ accn: `0000000875-${String(fy + 1).slice(2)}-000001`, fy, fp: "FY", form: "10-K", filed: `${fy + 1}-02-01` });
const year = (filing: number, of: number, val: number): Value => ({ start: `${of}-01-01`, end: `${of}-12-31`, val, ...tenK(filing) });

function companyFacts(eps: Record<string, Value[]>, usd: Record<string, Value[]> = { Revenues: [year(2024, 2024, 1000)] }): string {
  const concepts = (byConcept: Record<string, Value[]>, unit: string) =>
    Object.entries(byConcept).map(([concept, values]) => [concept, { label: "", description: "", units: { [unit]: values } }]);
  return JSON.stringify({
    cik: 875,
    entityName: "Continuing EPS Corp",
    facts: { "us-gaap": Object.fromEntries([...concepts(usd, "USD"), ...concepts(eps, "USD/shares")]) },
  });
}

async function setUp(t: test.TestContext, name: string) {
  const { databaseUrl } = await bootstrapDatabase(t, name);
  const db = await connectedPool(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'Continuing EPS Corp', '875')`, [ISSUER_ID]);
  const download = { text: "" };
  const fetcher = createSecCompanyFactsHttpFetcher({
    userAgent: "market-agent-test test@example.invalid",
    fetchImpl: async () => new Response(download.text, { status: 200 }),
    clock: () => new Date("2026-03-01T00:00:00.000Z"),
  });
  const options = { fetcher, sourceId: FALLBACK_SOURCE_ID, clock: () => new Date("2026-03-01T00:00:00.000Z"), logger: { warn: () => {} } } as const;
  const lookup = (fiscal_period: Period = "FY") => createSecBackedStatementRepository(db, options)
    .find({ issuer_id: ISSUER_ID, family: "income", basis: "as_reported", fiscal_year: 2024, fiscal_period });
  const rows = async (metric = "eps_diluted") => (await db.query<{ period: string; method: string; value: string; flags: unknown[]; relation: string | null }>(
    `select f.fiscal_period as period, f.method::text as method, f.value_num::text as value, f.quality_flags as flags, c.disclosure_relation as relation
       from facts f join metrics m on m.metric_id = f.metric_id left join fact_financial_contexts c on c.fact_id = f.fact_id
      where f.subject_id = $1 and m.metric_key = $2 and f.invalidated_at is null
      order by f.period_end, f.period_start desc, f.method, f.created_at`,
    [ISSUER_ID, metric],
  )).rows;
  const shown = async (metric?: string) => (await rows(metric)).map(({ value, flags, relation }) => [value, flags, relation]);
  return { download, lookup, rows, shown };
}

test("EPS filed for continuing operations certifies with its concept recorded", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for certification coverage");
    return;
  }

  await t.test("a filing that tags only continuing operations certifies basic and diluted EPS, each scoped to its concept", async (t) => {
    const { download, lookup, shown } = await setUp(t, "fin-eps-continuing-only");
    download.text = companyFacts({ [CONTINUING]: [year(2024, 2024, 1.53)], [CONTINUING_BASIC]: [year(2024, 2024, 1.55)] });
    await lookup();
    assert.deepEqual(await shown(), [["1.53", [SCOPE], "original"]]);
    assert.deepEqual(await shown("eps_basic"), [["1.55", [BASIC_SCOPE], "original"]]);
  });

  await t.test("a filing that tags both keeps the total, unscoped, and stores one EPS figure", async (t) => {
    const { download, lookup, shown } = await setUp(t, "fin-eps-both-tags");
    download.text = companyFacts({ [TOTAL]: [year(2024, 2024, 1.49)], [CONTINUING]: [year(2024, 2024, 1.53)] });
    await lookup();
    assert.deepEqual(await shown(), [["1.49", [], "original"]]);
  });

  // With no split listing on file, a changed figure cannot be told from a split (#387).
  await t.test("a later 10-K's other continuing-operations figure keeps the scope, unverified", async (t) => {
    const { download, lookup, shown } = await setUp(t, "fin-eps-continuing-restated");
    download.text = companyFacts({ [CONTINUING]: [year(2024, 2024, 1.53), year(2025, 2024, 1.51), year(2025, 2025, 1.7)] });
    await lookup();
    assert.deepEqual(await shown(), [["1.53", [SCOPE], "original"], ["1.51", [SCOPE], "unverified_restatement"]]);
  });

  await t.test("a later 10-K that switches to the total at an equal figure restates the year as the total", async (t) => {
    const { download, lookup, shown } = await setUp(t, "fin-eps-continuing-switch-equal");
    download.text = companyFacts({ [CONTINUING]: [year(2024, 2024, 1.53)], [TOTAL]: [year(2025, 2024, 1.53), year(2025, 2025, 1.7)] });
    await lookup();
    assert.deepEqual(await shown(), [["1.53", [SCOPE], "original"], ["1.53", [], "economic_restatement"]]);
  });

  // The total cannot tell an economic change from discontinued operations it adds.
  await t.test("a later 10-K that switches to the total at another figure is an unverified restatement", async (t) => {
    const { download, lookup, shown } = await setUp(t, "fin-eps-continuing-switch-changed");
    download.text = companyFacts({ [CONTINUING]: [year(2024, 2024, 1.53)], [TOTAL]: [year(2025, 2024, 1.41), year(2025, 2025, 1.7)] });
    await lookup();
    assert.deepEqual(await shown(), [["1.53", [SCOPE], "original"], ["1.41", [], "unverified_restatement"]]);
  });

  // A continuing-operations Q4 would subtract other filings' quarters whose
  // perimeter a discontinuation may have changed (#746). Per-share figures are
  // never derived, so the year's quarters stand only as filed.
  await t.test("each stated quarter certifies scoped, and no fourth quarter is derived from other filings' figures", async (t) => {
    const { download, lookup, rows } = await setUp(t, "fin-eps-continuing-quarters");
    const filed = (accn: string, fp: string, form: string, date: string) => (start: string, end: string, val: number): Value => ({ start, end, val, accn, fy: 2024, fp, form, filed: date });
    const q1 = filed("0000000875-24-000101", "Q1", "10-Q", "2024-05-01");
    const q2 = filed("0000000875-24-000102", "Q2", "10-Q", "2024-08-01");
    const q3 = filed("0000000875-24-000103", "Q3", "10-Q", "2024-11-01");
    const k = filed("0000000875-25-000001", "FY", "10-K", "2025-02-01");
    download.text = companyFacts(
      { [CONTINUING]: [q1("2024-01-01", "2024-03-31", 0.4), q2("2024-04-01", "2024-06-30", 0.35), q3("2024-07-01", "2024-09-30", 0.41), k("2024-01-01", "2024-12-31", 1.53)] },
      { Revenues: [q1("2024-01-01", "2024-03-31", 250), q2("2024-04-01", "2024-06-30", 250), q3("2024-07-01", "2024-09-30", 250), k("2024-01-01", "2024-12-31", 1000)] },
    );
    for (const period of ["Q1", "Q2", "Q3", "Q4", "FY"] as const) await lookup(period);
    assert.deepEqual((await rows()).map(({ period, value, flags, relation }) => [period, value, flags, relation]), [
      ["Q1", "0.4", [SCOPE], "original"],
      ["Q2", "0.35", [SCOPE], "original"],
      ["Q3", "0.41", [SCOPE], "original"],
      ["FY", "1.53", [SCOPE], "original"],
    ]);
  });
});
