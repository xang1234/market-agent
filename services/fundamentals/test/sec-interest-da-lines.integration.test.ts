// Interest expense certifies from InterestExpense, or from
// InterestExpenseNonoperating (2024 taxonomy) or InterestExpenseDebt for a filer
// that tags only that, with that concept recorded. D&A certifies from the cash flow add-back,
// DepreciationDepletionAndAmortization. Stored rows never depend on the order
// companyfacts lists values or concepts in.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { bootstrapDatabase, connectedPool, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import { createSecBackedStatementRepository } from "../src/sec-facts-repository.ts";
import { secCompanyFetcher } from "./fakes.ts";

const ISSUER_ID = "34920000-0000-4000-8000-000000000001";
const SOURCE_ID = "34920000-0000-4000-8000-000000000003";
const NONOPERATING = { kind: "nonoperating_interest_expense", concept: "InterestExpenseNonoperating" };
const DEBT_ONLY = { kind: "debt_interest_expense", concept: "InterestExpenseDebt" };

type Value = { start: string; end: string; val: number; accn: string; fy: number; fp: string; form: string; filed: string };

const tenK = (fy: number) => ({ accn: `0000000920-${String(fy + 1).slice(2)}-000001`, fy, fp: "FY", form: "10-K", filed: `${fy + 1}-02-01` });
const year = (filing: number, of: number, val: number): Value => ({ start: `${of}-01-01`, end: `${of}-12-31`, val, ...tenK(filing) });

function companyFacts(lines: ReadonlyArray<readonly [string, Value[]]>) {
  const byConcept = [["Revenues", [year(2024, 2024, 1000)]], ["NetCashProvidedByUsedInOperatingActivities", [year(2024, 2024, 900)]], ...lines] as const;
  return {
    cik: 920,
    entityName: "Lines Corp",
    facts: { "us-gaap": Object.fromEntries(byConcept.map(([concept, values]) => [concept, { label: "", description: "", units: { USD: values.map((v) => ({ ...v, val_token: String(v.val) })) } }])) },
  };
}

async function storedAfterIngest(t: test.TestContext, name: string, lines: ReadonlyArray<readonly [string, Value[]]>) {
  const { databaseUrl } = await bootstrapDatabase(t, name);
  const db = await connectedPool(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, 'Lines Corp', '920')`, [ISSUER_ID]);
  const facts = companyFacts(lines);
  const options = { fetcher: secCompanyFetcher(() => facts, { completed_at: "2026-03-01T15:00:00.000Z" }), sourceId: SOURCE_ID, logger: { warn: () => {} } } as const;
  await createSecBackedStatementRepository(db, options).find({ issuer_id: ISSUER_ID, family: "income", basis: "as_reported", fiscal_year: 2024, fiscal_period: "FY" });
  return (await db.query<{ metric_key: string; method: string; value: string; flags: unknown[]; certified: boolean; proof: string | null }>(
    `select m.metric_key, f.method::text as method, f.value_num::text as value, f.quality_flags as flags,
            exists (select 1 from fact_financial_contexts c where c.fact_id = f.fact_id) as certified, a.token_proof_hash as proof
       from facts f join metrics m on m.metric_id = f.metric_id
       left join current_fact_precision_attestations a on a.fact_id = f.fact_id
      where f.subject_id = $1 and m.metric_key in ('interest_expense', 'depreciation_and_amortization') and f.invalidated_at is null
      order by m.metric_key, f.method, f.value_num`,
    [ISSUER_ID],
  )).rows;
}

const unproved = <R extends { proof: string | null }>(rows: ReadonlyArray<R>) => rows.map(({ proof, ...row }) => ({ ...row, proved: proof !== null }));

test("interest expense and D&A certify from their reviewed concepts, the nonoperating line with its scope, in any arrival order", { timeout: 300_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for certification coverage");
    return;
  }

  await t.test("the nonoperating line certifies with its concept recorded", async (t) => {
    const rows = await storedAfterIngest(t, "fin-interest-nonoperating", [["InterestExpenseNonoperating", [year(2024, 2024, 65)]]]);
    assert.deepEqual(unproved(rows), [{ metric_key: "interest_expense", method: "reported", value: "65", flags: [NONOPERATING], certified: true, proved: true }]);
  });

  await t.test("the debt-only line certifies with its concept recorded", async (t) => {
    const rows = await storedAfterIngest(t, "fin-interest-debt-only", [["InterestExpenseDebt", [year(2024, 2024, 58)]]]);
    assert.deepEqual(unproved(rows), [{ metric_key: "interest_expense", method: "reported", value: "58", flags: [DEBT_ONLY], certified: true, proved: true }]);
  });

  // The FY2024 10-K's own figures and the FY2025 10-K's restatement of them, in each order, with the concepts listed in each order.
  await t.test("every order of values and concepts stores identical rows, proofs included", async (t) => {
    const interest = [year(2024, 2024, 70), year(2025, 2024, 71)];
    const nonoperating = [year(2024, 2024, 65), year(2025, 2024, 66)];
    const da = [year(2024, 2024, 110), year(2025, 2024, 112)];
    const reversed = (values: Value[]) => [...values].reverse();
    const orders: Array<ReadonlyArray<readonly [string, Value[]]>> = [
      [["InterestExpense", interest], ["InterestExpenseNonoperating", nonoperating], ["DepreciationDepletionAndAmortization", da]],
      [["InterestExpense", reversed(interest)], ["InterestExpenseNonoperating", reversed(nonoperating)], ["DepreciationDepletionAndAmortization", reversed(da)]],
      [["DepreciationDepletionAndAmortization", da], ["InterestExpenseNonoperating", reversed(nonoperating)], ["InterestExpense", interest]],
      [["DepreciationDepletionAndAmortization", reversed(da)], ["InterestExpenseNonoperating", nonoperating], ["InterestExpense", reversed(interest)]],
    ];
    const stored = [];
    for (const [at, lines] of orders.entries()) stored.push(await storedAfterIngest(t, `fin-interest-da-order-${at}`, lines));
    assert.deepEqual(unproved(stored[0]!), [
      { metric_key: "depreciation_and_amortization", method: "reported", value: "110", flags: [], certified: true, proved: true },
      { metric_key: "depreciation_and_amortization", method: "restated", value: "112", flags: [], certified: true, proved: true },
      { metric_key: "interest_expense", method: "reported", value: "70", flags: [], certified: true, proved: true },
      { metric_key: "interest_expense", method: "restated", value: "71", flags: [], certified: true, proved: true },
    ], "a filing that tags both interest lines is read as the total, unscoped");
    for (const rows of stored.slice(1)) assert.deepEqual(rows, stored[0]);
  });
});
