// Values a filer tags wrong, read as the same filing's own figures prove them
// (#932), on MCD's FY2021 to FY2025 10-Ks and UNP's FY2024 and FY2025 10-Ks as
// SEC's companyfacts states them (mcd-fy2025.companyfacts.json,
// unp-fy2025.companyfacts.json): MCD's share counts are filed in millions as
// shares from its FY2023 10-K on, MCD tags 457M as
// DepreciationDepletionAndAmortization beside its 2,199M cash flow add-back, and
// UNP tags its add-back as Depreciation alone.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { extractStatementWithTokens, fetchCompanyFacts, type SecCompanyFacts, type SecConceptValue } from "../src/sec-edgar.ts";
import { correctSecTaggingErrors } from "../src/sec-tagging-errors.ts";
import { secFetched } from "./fakes.ts";

const MCD = JSON.parse(await readFile(new URL("./mcd-fy2025.companyfacts.json", import.meta.url), "utf8")) as SecCompanyFacts;
const UNP = JSON.parse(await readFile(new URL("./unp-fy2025.companyfacts.json", import.meta.url), "utf8")) as SecCompanyFacts;
const SUBJECT = { kind: "issuer", id: "93200000-0000-4000-8000-000000000001" } as const;
const SOURCE_ID = "93200000-0000-4000-8000-000000000002";

async function downloaded(facts: SecCompanyFacts) {
  return (await fetchCompanyFacts(async () => secFetched(facts), facts.cik)).facts;
}

function lines(facts: SecCompanyFacts, family: "income" | "cashflow", fiscal_year: number) {
  const { statement, tokens } = extractStatementWithTokens({ subject: SUBJECT, facts, family, fiscal_year, fiscal_period: "FY", source_id: SOURCE_ID, as_of: "2026-03-01T00:00:00.000Z" });
  const read = (key: string) => {
    const line = statement.lines.find((candidate) => candidate.metric_key === key);
    const token = tokens.get(key);
    return line && { value: line.value_num, scale: line.scale, concept: token?.concept, token: token?.token, read_at: token?.scale };
  };
  return { read };
}

test("a share count filed in millions as shares reads at the scale its filing's net income over EPS proves", async () => {
  const facts = await downloaded(MCD);
  assert.deepEqual(lines(facts, "income", 2025).read("weighted_average_diluted_shares"), {
    value: 716.4, scale: 1_000_000, concept: "WeightedAverageNumberOfDilutedSharesOutstanding", token: "716.4",
    read_at: { factor: "1000000", eps_concept: "EarningsPerShareDiluted", eps: "11.95", net_income: "8563000000" },
  });
  assert.deepEqual(lines(facts, "income", 2025).read("weighted_average_basic_shares"), {
    value: 713.4, scale: 1_000_000, concept: "WeightedAverageNumberOfSharesOutstandingBasic", token: "713.4",
    read_at: { factor: "1000000", eps_concept: "EarningsPerShareBasic", eps: "12", net_income: "8563000000" },
  });
  // The FY2023 10-K is the first filed in millions; its FY2021 comparative reads as the FY2022 10-K filed it.
  const fy2023 = facts.facts["us-gaap"]!.WeightedAverageNumberOfDilutedSharesOutstanding!.units.shares!
    .filter((value) => value.accn === "0000063908-24-000072")
    .map((value) => [value.end, value.val_token, value.scale?.factor]);
  assert.deepEqual(fy2023, [["2021-12-31", "751.8", "1000000"], ["2022-12-31", "741.3", "1000000"], ["2023-12-31", "732.3", "1000000"]]);
  // A count that ties as filed is left as filed.
  assert.deepEqual(lines(facts, "income", 2021).read("weighted_average_diluted_shares"), {
    value: 751_800_000, scale: 1, concept: "WeightedAverageNumberOfDilutedSharesOutstanding", token: "751800000", read_at: undefined,
  });
});

test("a count is left as filed unless exactly one power of 1,000 ties it, and never when the tie lacks a figure", () => {
  const filing = { accn: "0000000932-26-000001", fy: 2025, fp: "FY", form: "10-K", filed: "2026-02-01", start: "2025-01-01", end: "2025-12-31" };
  const facts = (count: string, eps: string | null, netIncome: string | null): SecCompanyFacts => ({
    cik: 932,
    entityName: "Scale Corp",
    facts: {
      "us-gaap": {
        WeightedAverageNumberOfDilutedSharesOutstanding: { label: "", description: "", units: { shares: [{ ...filing, val: Number(count), val_token: count }] } },
        ...(eps === null ? {} : { EarningsPerShareDiluted: { label: "", description: "", units: { "USD/shares": [{ ...filing, val: Number(eps), val_token: eps }] } } }),
        ...(netIncome === null ? {} : { NetIncomeLoss: { label: "", description: "", units: { USD: [{ ...filing, val: Number(netIncome), val_token: netIncome }] } } }),
      },
    },
  });
  const scaleOf = (input: SecCompanyFacts) => correctSecTaggingErrors(input).facts["us-gaap"]!.WeightedAverageNumberOfDilutedSharesOutstanding!.units.shares![0]!.scale?.factor ?? null;
  assert.equal(scaleOf(facts("716.4", "11.95", "8563000000")), "1000000");
  assert.equal(scaleOf(facts("716400", "11.95", "8563000000")), "1000");
  assert.equal(scaleOf(facts("716400000", "11.95", "8563000000")), null, "ties as filed");
  assert.equal(scaleOf(facts("500", "11.95", "8563000000")), null, "ties at no power of 1,000");
  assert.equal(scaleOf(facts("716.4", null, "8563000000")), null, "no EPS");
  assert.equal(scaleOf(facts("716.4", "11.95", null)), null, "no net income");
  assert.equal(scaleOf(facts("716.4", "-11.95", "8563000000")), null, "net income and EPS of different signs");
  assert.equal(scaleOf(facts("716.4", "-11.95", "-8563000000")), "1000000", "a loss ties as its magnitudes do");
  // A whole EPS is read to its last nonzero digit, so 12 is 7.5 to 12.5 and 8563 / 12 ties 713.4 million.
  assert.equal(scaleOf(facts("713.4", "12", "8563000000")), "1000000");
});

test("D&A reads the broadest concept its filing's own figures do not refute", async () => {
  const mcd = await downloaded(MCD);
  assert.deepEqual(lines(mcd, "cashflow", 2025).read("depreciation_and_amortization"), {
    value: 2_199_000_000, scale: 1, concept: "DepreciationAndAmortization", token: "2199000000", read_at: undefined,
  });
  const unp = await downloaded(UNP);
  assert.deepEqual(lines(unp, "cashflow", 2025).read("depreciation_and_amortization"), {
    value: 2_465_000_000, scale: 1, concept: "Depreciation", token: "2465000000", read_at: undefined,
  });
  // A filing whose broadest line is at least its narrower ones reads that line.
  const filing = { accn: "0000000932-26-000002", fy: 2025, fp: "FY", form: "10-K", filed: "2026-02-01", start: "2025-01-01", end: "2025-12-31" };
  const usd = (val: number): SecConceptValue => ({ ...filing, val, val_token: String(val) });
  const both = (dda: number) => correctSecTaggingErrors({
    cik: 933,
    entityName: "Depletion Corp",
    facts: { "us-gaap": {
      Revenues: { label: "", description: "", units: { USD: [usd(10_000)] } },
      NetCashProvidedByUsedInOperatingActivities: { label: "", description: "", units: { USD: [usd(5_000)] } },
      DepreciationDepletionAndAmortization: { label: "", description: "", units: { USD: [usd(dda)] } },
      DepreciationAndAmortization: { label: "", description: "", units: { USD: [usd(1_200)] } },
    } },
  });
  assert.equal(lines(both(1_500), "cashflow", 2025).read("depreciation_and_amortization")?.concept, "DepreciationDepletionAndAmortization");
  assert.equal(lines(both(1_200), "cashflow", 2025).read("depreciation_and_amortization")?.concept, "DepreciationDepletionAndAmortization");
  assert.equal(lines(both(400), "cashflow", 2025).read("depreciation_and_amortization")?.concept, "DepreciationAndAmortization");
  // Below a narrower figure only within that figure's printed digits is rounding (Toll Brothers: 82,085,000 beside a note's 82,100,000).
  const rounded = correctSecTaggingErrors({
    cik: 934,
    entityName: "Rounding Corp",
    facts: { "us-gaap": {
      Revenues: { label: "", description: "", units: { USD: [usd(900_000_000)] } },
      DepreciationDepletionAndAmortization: { label: "", description: "", units: { USD: [usd(82_085_000)] } },
      Depreciation: { label: "", description: "", units: { USD: [usd(82_100_000)] } },
    } },
  });
  assert.equal(lines(rounded, "cashflow", 2025).read("depreciation_and_amortization")?.concept, "DepreciationDepletionAndAmortization");
});

test("the corrected download does not depend on the order companyfacts lists values in", async () => {
  const reversed = (facts: SecCompanyFacts): SecCompanyFacts => ({
    ...facts,
    facts: { ...facts.facts, "us-gaap": Object.fromEntries(Object.entries(facts.facts["us-gaap"]!).reverse().map(([name, concept]) => [
      name, { ...concept, units: Object.fromEntries(Object.entries(concept.units).map(([unit, values]) => [unit, [...values].reverse()])) },
    ])) },
  });
  const read = (facts: SecCompanyFacts) => ["income", "cashflow"].flatMap((family) => [2024, 2025].map((year) => {
    const { statement, tokens } = extractStatementWithTokens({ subject: SUBJECT, facts: correctSecTaggingErrors(facts), family: family as "income" | "cashflow", fiscal_year: year, fiscal_period: "FY", source_id: SOURCE_ID, as_of: "2026-03-01T00:00:00.000Z" });
    return [...statement.lines].sort((a, b) => a.metric_key.localeCompare(b.metric_key)).map((line) => [line.metric_key, line.value_num, line.scale, tokens.get(line.metric_key)]);
  }));
  for (const facts of [MCD, UNP]) assert.deepEqual(read(reversed(facts)), read(facts));
});

test("pretax income filed only as domestic and foreign parts is their sum where net income plus tax corroborates it", async () => {
  const mcd = await downloaded(MCD);
  const extracted = (facts: SecCompanyFacts, year: number) =>
    extractStatementWithTokens({ subject: SUBJECT, facts, family: "income", fiscal_year: year, fiscal_period: "FY", source_id: SOURCE_ID, as_of: "2026-03-01T00:00:00.000Z" });
  const { statement, sums, tokens } = extracted(mcd, 2025);
  assert.equal(statement.lines.find((line) => line.metric_key === "pretax_income")?.value_num, 10_897_000_000);
  assert.equal(tokens.get("pretax_income"), undefined, "no filed token states it");
  assert.deepEqual(sums.get("pretax_income") && {
    concept: sums.get("pretax_income")!.concept,
    total: sums.get("pretax_income")!.total,
    parts: sums.get("pretax_income")!.parts.map((part) => [part.concept, part.value.val_token, part.value.accn]),
    corroborated_by: sums.get("pretax_income")!.corroborated_by,
  }, {
    concept: "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
    total: "10897000000",
    parts: [["IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic", "3291000000", "0000063908-26-000035"], ["IncomeLossFromContinuingOperationsBeforeIncomeTaxesForeign", "7606000000", "0000063908-26-000035"]],
    corroborated_by: ["NetIncomeLoss", "IncomeTaxExpenseBenefit"],
  });
  // Net income plus tax that disagrees with the parts, or a total some filing states otherwise, leaves it unfiled.
  const edited = (concept: string, values: (values: SecConceptValue[]) => SecConceptValue[]): SecCompanyFacts => ({
    ...mcd,
    facts: { "us-gaap": { ...mcd.facts["us-gaap"], [concept]: { label: "", description: "", units: { USD: values([...(mcd.facts["us-gaap"]![concept]?.units.USD ?? [])]) } } } },
  });
  const pretax = (facts: SecCompanyFacts) => extracted(facts, 2025).statement.lines.find((line) => line.metric_key === "pretax_income")?.value_num ?? null;
  assert.equal(pretax(edited("IncomeTaxExpenseBenefit", (values) => values.map((value) => (value.end === "2025-12-31" ? { ...value, val: 2_335_000_000, val_token: "2335000000" } : value)))), null);
  const fy2025 = mcd.facts["us-gaap"]!.IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic!.units.USD!.find((value) => value.end === "2025-12-31")!;
  const total = "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest";
  const later = { ...fy2025, accn: "0000063908-27-000001", filed: "2027-02-24", fy: 2026 };
  assert.equal(pretax(edited(total, () => [{ ...later, val: 10_898_000_000, val_token: "10898000000" }])), null);
  assert.equal(pretax(edited(total, () => [{ ...later, val: 10_897_000_000, val_token: "10897000000" }])), 10_897_000_000, "a later filing's equal total corroborates it");
});

test("Depreciation alone is no D&A where the filing charges amortization of intangibles for the period", async () => {
  const unp = await downloaded(UNP);
  const fy2025 = unp.facts["us-gaap"]!.Depreciation!.units.USD!.find((value) => value.end === "2025-12-31" && value.accn === "0000100885-26-000037")!;
  const amortizing: SecCompanyFacts = { ...unp, facts: { "us-gaap": { ...unp.facts["us-gaap"], AmortizationOfIntangibleAssets: { label: "", description: "", units: { USD: [{ ...fy2025, val: 6_000_000_000, val_token: "6000000000" }] } } } } };
  assert.equal(lines(amortizing, "cashflow", 2025).read("depreciation_and_amortization"), undefined);
});
