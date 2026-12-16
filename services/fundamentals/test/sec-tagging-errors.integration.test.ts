// Stored facts for the values a filer tags wrong (#932), from MCD's FY2021 to
// FY2025 10-Ks and UNP's FY2024 and FY2025 10-Ks as SEC's companyfacts states
// them. MCD files its share counts in millions as shares from its FY2023 10-K
// on: each certifies at the scale its filing's net income over EPS proves, and
// the FY2023 10-K's comparatives repeat the FY2021 and FY2022 counts rather
// than restate them by a factor of a million. MCD's D&A is its 2,199M cash flow
// add-back, not the 457M it also tags as DepreciationDepletionAndAmortization,
// and UNP's is its Depreciation line, each with that scope recorded. The rows
// never depend on the order the years are hydrated or companyfacts lists values.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { bootstrapDatabase, connectedPool, dockerAvailable, workspaceRoot } from "../../../db/test/docker-pg.ts";
import type { SecCompanyFacts } from "../src/sec-edgar.ts";
import { backfillSecCompanionStatements, createSecBackedStatementRepository } from "../src/sec-facts-repository.ts";
import { secCompanyFetcher } from "./fakes.ts";

const MCD = JSON.parse(await readFile(new URL("./mcd-fy2025.companyfacts.json", import.meta.url), "utf8")) as SecCompanyFacts;
const UNP = JSON.parse(await readFile(new URL("./unp-fy2025.companyfacts.json", import.meta.url), "utf8")) as SecCompanyFacts;
const ISSUER_ID = "93200000-0000-4000-8000-000000000011";
const SOURCE_ID = "93200000-0000-4000-8000-000000000013";
const KEYS = ["weighted_average_diluted_shares", "weighted_average_basic_shares", "depreciation_and_amortization", "pretax_income"];
const scale = (concept: string, factor: string, eps_concept: string, eps: string, net_income: string) =>
  ({ kind: "share_count_scale", concept, scale: factor, eps_concept, eps, net_income });
const DILUTED = "WeightedAverageNumberOfDilutedSharesOutstanding";
const BASIC = "WeightedAverageNumberOfSharesOutstandingBasic";
const WITHOUT_DEPLETION = { kind: "without_depletion_da", concept: "DepreciationAndAmortization" };
const DEPRECIATION_ONLY = { kind: "depreciation_only_da", concept: "Depreciation" };

type Row = { metric_key: string; fiscal_year: number; method: string; value: string; scale: string; flags: unknown[]; certified: boolean; proof: string | null; token: string | null; scale_text: string | null; derivation: { version: string } | null };

async function store(t: test.TestContext, name: string, facts: SecCompanyFacts, years: ReadonlyArray<number>) {
  const { databaseUrl } = await bootstrapDatabase(t, name);
  const db = await connectedPool(t, databaseUrl);
  await db.query(await readFile(join(workspaceRoot, "db", "seed", "metrics.sql"), "utf8"));
  await db.query(`insert into issuers (issuer_id, legal_name, cik) values ($1, $2, $3)`, [ISSUER_ID, facts.entityName, String(facts.cik)]);
  const download = { facts };
  const options = { fetcher: secCompanyFetcher(() => download.facts, { completed_at: "2026-03-01T15:00:00.000Z" }), sourceId: SOURCE_ID, logger: { warn: () => {} } } as const;
  for (const fiscal_year of years) {
    await createSecBackedStatementRepository(db, options).find({ issuer_id: ISSUER_ID, family: "income", basis: "as_reported", fiscal_year, fiscal_period: "FY" });
  }
  const rows = async () => (await db.query<Row>(
    `select m.metric_key, f.fiscal_year, f.method::text as method, f.value_num::text as value, f.scale::text as scale, f.quality_flags as flags,
            exists (select 1 from fact_financial_contexts c where c.fact_id = f.fact_id) as certified,
            a.token_proof_hash as proof, a.raw_token as token, a.scale_text, a.derivation
       from facts f join metrics m on m.metric_id = f.metric_id
       left join current_fact_precision_attestations a on a.fact_id = f.fact_id
      where f.subject_id = $1 and m.metric_key = any($2::text[]) and f.fiscal_period = 'FY' and f.invalidated_at is null
      order by m.metric_key, f.fiscal_year, f.method, f.value_num`,
    [ISSUER_ID, KEYS],
  )).rows;
  return { db, rows, download, backfill: () => backfillSecCompanionStatements(db, { issuerId: ISSUER_ID, ...options }) };
}

const shown = (rows: ReadonlyArray<Row>) => rows.map(({ proof, token, scale_text, derivation: _, ...row }) => ({ ...row, proved: proof !== null && token === row.value && Number(scale_text) === Number(row.scale) }));
const PRETAX_FROM_PARTS = {
  kind: "pretax_from_parts",
  concept: "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
  parts: ["IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic", "IncomeLossFromContinuingOperationsBeforeIncomeTaxesForeign"],
  corroborated_by: ["NetIncomeLoss", "IncomeTaxExpenseBenefit"],
};

// Each 10-K's own year, in filing order, as the MCD fixture holds them.
const MCD_YEARS = [2021, 2022, 2023, 2024, 2025];

test("counts filed without their scale and refuted D&A lines store as their filings prove them, in any order", { timeout: 600_000 }, async (t) => {
  if (!dockerAvailable()) {
    t.skip("Docker is required for certification coverage");
    return;
  }

  await t.test("MCD: each count certifies at its proven scale, no comparative restates by a million, and D&A is the add-back", async (t) => {
    const { rows } = await store(t, "fin-932-mcd", MCD, MCD_YEARS);
    const stored = shown(await rows());
    const count = (metric_key: string, concept: string, eps_concept: string, fiscal_year: number, value: string, eps: string, netIncome: string | null) => ({
      metric_key, fiscal_year, method: "reported", value, scale: netIncome === null ? "1" : "1000000",
      flags: netIncome === null ? [] : [scale(concept, "1000000", eps_concept, eps, netIncome)], certified: true, proved: true,
    });
    assert.deepEqual(stored.filter((row) => row.metric_key === "weighted_average_diluted_shares"), [
      count("weighted_average_diluted_shares", DILUTED, "EarningsPerShareDiluted", 2021, "751800000", "", null),
      count("weighted_average_diluted_shares", DILUTED, "EarningsPerShareDiluted", 2022, "741300000", "", null),
      count("weighted_average_diluted_shares", DILUTED, "EarningsPerShareDiluted", 2023, "732.3", "11.56", "8468800000"),
      count("weighted_average_diluted_shares", DILUTED, "EarningsPerShareDiluted", 2024, "721.9", "11.39", "8223000000"),
      count("weighted_average_diluted_shares", DILUTED, "EarningsPerShareDiluted", 2025, "716.4", "11.95", "8563000000"),
    ]);
    assert.deepEqual(stored.filter((row) => row.metric_key === "weighted_average_basic_shares").map((row) => [row.fiscal_year, row.method, row.value, row.scale]), [
      [2021, "reported", "746300000", "1"], [2022, "reported", "736500000", "1"], [2023, "reported", "727.9", "1000000"], [2024, "reported", "718.3", "1000000"], [2025, "reported", "713.4", "1000000"],
    ]);
    assert.deepEqual(stored.filter((row) => row.metric_key === "depreciation_and_amortization").map((row) => [row.fiscal_year, row.method, row.value, row.flags, row.certified]), [
      [2021, "reported", "1868100000", [WITHOUT_DEPLETION], true],
      [2022, "reported", "1870600000", [WITHOUT_DEPLETION], true],
      [2023, "reported", "1978200000", [WITHOUT_DEPLETION], true],
      [2024, "reported", "2097000000", [WITHOUT_DEPLETION], true],
      [2025, "reported", "2199000000", [WITHOUT_DEPLETION], true],
    ]);
  });

  await t.test("MCD: pretax income filed only as parts certifies as their proven sum, and a later different total retires it", async (t) => {
    const { rows, download, backfill } = await store(t, "fin-914-pretax", MCD, MCD_YEARS);
    const pretax = async () => (await rows()).filter((row) => row.metric_key === "pretax_income");
    assert.deepEqual((await pretax()).map((row) => [row.fiscal_year, row.method, row.value, row.flags, row.certified, row.token, row.derivation?.version]),
      [2021, 2022, 2023, 2024, 2025].map((year) => [year, "reported", { 2021: "9127900000", 2022: "7825400000", 2023: "10522200000", 2024: "10344000000", 2025: "10897000000" }[year], [PRETAX_FROM_PARTS], true, { 2021: "9127900000", 2022: "7825400000", 2023: "10522200000", 2024: "10344000000", 2025: "10897000000" }[year], "parts_sum.v1"]));
    const total = "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest";
    const fy2025 = MCD.facts["us-gaap"]!.IncomeTaxExpenseBenefit!.units.USD!.find((value) => value.end === "2025-12-31")!;
    download.facts = { ...MCD, facts: { "us-gaap": { ...MCD.facts["us-gaap"], [total]: { label: "", description: "", units: { USD: [{ ...fy2025, accn: "0000063908-27-000001", filed: "2027-02-24", fy: 2026, val: 10_898_000_000, val_token: "10898000000" }] } } } } };
    await backfill();
    assert.deepEqual((await pretax()).map((row) => row.fiscal_year), [2021, 2022, 2023, 2024]);
  });

  await t.test("UNP: D&A certifies from its Depreciation line with that scope", async (t) => {
    const { rows } = await store(t, "fin-932-unp", UNP, [2024, 2025]);
    assert.deepEqual(shown(await rows()).filter((row) => row.metric_key === "depreciation_and_amortization"), [
      { metric_key: "depreciation_and_amortization", fiscal_year: 2024, method: "reported", value: "2398000000", scale: "1", flags: [DEPRECIATION_ONLY], certified: true, proved: true },
      { metric_key: "depreciation_and_amortization", fiscal_year: 2025, method: "reported", value: "2465000000", scale: "1", flags: [DEPRECIATION_ONLY], certified: true, proved: true },
    ]);
  });

  await t.test("a count and a D&A line stored as main read them are repaired by a backfill", async (t) => {
    const { db, rows, backfill } = await store(t, "fin-932-repair", MCD, [2025]);
    // As main stored it: the token at scale 1, with no scale flag.
    await db.query(
      `update facts f set scale = 1, quality_flags = '[]'::jsonb from metrics m
        where m.metric_id = f.metric_id and f.subject_id = $1 and m.metric_key = 'weighted_average_diluted_shares' and f.fiscal_year = 2025`,
      [ISSUER_ID],
    );
    // And its D&A as main read it, the 457M DepreciationDepletionAndAmortization line.
    await db.query(
      `update facts f set value_num = 457000000, quality_flags = '[]'::jsonb from metrics m
        where m.metric_id = f.metric_id and f.subject_id = $1 and m.metric_key = 'depreciation_and_amortization' and f.fiscal_year = 2025`,
      [ISSUER_ID],
    );
    await backfill();
    assert.deepEqual(shown(await rows()).filter((row) => row.metric_key === "weighted_average_diluted_shares" && row.fiscal_year === 2025).map((row) => [row.value, row.scale, row.proved]), [["716.4", "1000000", true]]);
    assert.deepEqual(shown(await rows()).filter((row) => row.metric_key === "depreciation_and_amortization" && row.fiscal_year === 2025).map((row) => [row.value, row.flags, row.proved]), [["2199000000", [WITHOUT_DEPLETION], true]]);
  });

  await t.test("every hydration order and value order stores identical rows, proofs included", async (t) => {
    const reversed: SecCompanyFacts = {
      ...MCD,
      facts: { "us-gaap": Object.fromEntries(Object.entries(MCD.facts["us-gaap"]!).reverse().map(([name, concept]) => [
        name, { ...concept, units: Object.fromEntries(Object.entries(concept.units).map(([unit, values]) => [unit, [...values].reverse()])) },
      ])) },
    };
    const orders: ReadonlyArray<readonly [SecCompanyFacts, ReadonlyArray<number>]> = [
      [MCD, MCD_YEARS],
      [MCD, [...MCD_YEARS].reverse()],
      [reversed, [2023, 2025, 2021, 2024, 2022]],
      [reversed, [2022, 2024, 2025, 2021, 2023]],
    ];
    const stored = [];
    for (const [at, [facts, years]] of orders.entries()) stored.push(await (await store(t, `fin-932-order-${at}`, facts, years)).rows());
    assert.equal(stored[0]!.filter((row) => row.method !== "reported").length, 0, "no restated rows");
    for (const rows of stored.slice(1)) assert.deepEqual(rows, stored[0]);
  });
});
