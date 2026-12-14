import assert from "node:assert/strict";
import test from "node:test";

import { addRationals, compareRationals, multiplyRationals, type ExactRational } from "../../financial-core/src/rational.ts";
import { buildTurnDossier, rational, renderDossierMarkdown, type CompanyRead, type DerivedEntry, type FactEntry, type FactRow } from "../src/dossier.ts";
import { DOSSIER_METRICS } from "../src/dossier-loaders.ts";
import type { EpsBridge, FcfBridge, FinancialBridges, OperatingIncomeBridge } from "../src/financial-bridges.ts";
import { AS_OF, LISTING, companyRead, year } from "./dossier-fixtures.ts";

const M = (millions: number) => `${millions}000000`;
const SPLITS_NONE = { status: "ok" as const, listing_id: LISTING, timezone: "America/New_York", checked_at: "2026-09-01T12:00:00.000Z", splits: [] };

// The latest fiscal year and the one ending a year before it, whose label a moved fiscal calendar made FY2023; the year labelled
// FY2024 ends two years before, a trap for a prior year found by label.
const LATEST = { revenue: M(1500), gross_profit: M(960), operating_income: M(375), eps_diluted: "3.00", weighted_average_diluted_shares: M(80),
  net_income_consolidated: M(310), operating_cash_flow: M(420), capex: M(80), depreciation_and_amortization: M(50), stock_based_compensation: M(30), interest_expense: M(12) };
const PRIOR = { revenue: M(1000), gross_profit: M(600), operating_income: M(200), eps_diluted: "1.60", weighted_average_diluted_shares: M(100) };
const TRAP = { revenue: M(900), gross_profit: M(500), operating_income: M(150), eps_diluted: "1.00", weighted_average_diluted_shares: M(100) };

function rows(latest: Record<string, string> = LATEST, prior: Record<string, string> = PRIOR): FactRow[] {
  return [...year("2025-12-31", 2025, latest), ...year("2024-12-31", 2023, prior), ...year("2023-12-31", 2024, TRAP)];
}

function bridgesOf(facts: ReadonlyArray<FactRow>, overrides: Partial<CompanyRead> = { splits: SPLITS_NONE }) {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(facts, overrides)] });
  const section = dossier.companies[0]!.financial_bridges;
  assert.equal(section.status, "ok");
  const entry = (id: string) => dossier.entries.get(id) as DerivedEntry | FactEntry;
  const exact = (id: string) => rational(entry(id).numeric_value)!;
  return { data: section.data as FinancialBridges, entry, exact, markdown: renderDossierMarkdown(dossier) };
}

const value = <T extends { kind: string }>(bridge: T | { kind: "declined"; reason_code: string; text: string }) => {
  assert.equal(bridge.kind, "value", bridge.kind === "declined" ? (bridge as { text: string }).text : "");
  return bridge as Exclude<T, { kind: "declined" }>;
};
const declinedOf = (bridge: { kind: string; reason_code?: string; text?: string }) => [bridge.reason_code, bridge.text];
const sum = (values: ReadonlyArray<ExactRational>) => values.reduce((total, next) => addRationals(total, next)!);
const ratio = (percent: ExactRational) => addRationals(rational("1")!, multiplyRationals(percent, rational("0.01")!)!)!;

test("operating income parts sum exactly to its change, against the prior year found by end date", () => {
  const { data, entry, exact } = bridgesOf(rows());
  const oi = value<OperatingIncomeBridge>(data.operating_income);
  assert.equal(entry(oi.change).period, "FY2023 to FY2025", "the year ending 2024-12-31, not the one labelled FY2024");
  assert.equal(entry(oi.change).numeric_value, "175000000");
  // 500 × 200/1,000; 1,500 × (64% − 60%); −1,500 × (39% − 40%)
  assert.deepEqual([oi.revenue, oi.gross_margin, oi.opex].map((id) => entry(id).numeric_value), ["100000000", "60000000", "15000000"]);
  assert.equal(compareRationals(sum([oi.revenue, oi.gross_margin, oi.opex].map(exact)), exact(oi.change)), 0);
});

test("diluted EPS factors multiply exactly to the EPS ratio and their log shares sum to 100", () => {
  const { data, entry, exact } = bridgesOf(rows());
  const eps = value<EpsBridge>(data.eps);
  // 3.00 / 1.60 = 375/200 × (3.00 × 80 / 375) / (1.60 × 100 / 200) × 100/80
  assert.deepEqual([eps.change, eps.operating_income, eps.below_operating, eps.shares].map((id) => entry(id).numeric_value), ["87.5", "87.5", "-20", "25"]);
  const product = [eps.operating_income, eps.below_operating, eps.shares].map((id) => ratio(exact(id))).reduce((total, next) => multiplyRationals(total, next)!);
  assert.equal(compareRationals(product, ratio(exact(eps.change))), 0);
  assert.ok(eps.log_shares);
  // ln(1.875), ln(0.8) and ln(1.25) over ln(1.875): buybacks offset the drag below operating income.
  assert.deepEqual(eps.log_shares.map((id) => entry(id).value_text), ["100.00%", "-35.50%", "35.50%"]);
  assert.equal(entry(eps.change).label, "Diluted EPS change");
});

test("EPS and diluted shares are put on the cutoff's split basis before they are compared", () => {
  const split = { ...SPLITS_NONE, splits: [{ execution_date: "2025-06-10", split_from: "1", split_to: "2", provider_ref: null }] };
  // Filed before a 2-for-1 split: 3.20 a share on 50M shares is 1.60 on 100M after it.
  const prior = year("2024-12-31", 2023, { ...PRIOR, eps_diluted: "3.20", weighted_average_diluted_shares: M(50) }).map((row) => ({ ...row, reported_at: "2025-02-25T00:00:00.000Z" }));
  const { data, entry } = bridgesOf([...year("2025-12-31", 2025, LATEST), ...prior], { splits: split });
  const eps = value<EpsBridge>(data.eps);
  assert.deepEqual([eps.change, eps.below_operating, eps.shares].map((id) => entry(id).numeric_value), ["87.5", "-20", "25"]);
  assert.deepEqual(declinedOf(bridgesOf(rows(), { splits: null }).data.eps), ["split_history_unverified", "The diluted EPS bridge is not formed: the split history is not verified through the cutoff, so EPS and share counts cannot be put on one share basis."]);
});

test("free cash flow is net income plus D&A, SBC and the working capital residual, less capex, exactly", () => {
  const { data, entry, exact } = bridgesOf(rows());
  const fcf = value<FcfBridge>(data.fcf);
  assert.equal(entry(fcf.fcf).numeric_value, "340000000");
  assert.deepEqual(fcf.terms.map((term) => [term.name, term.sign, entry(term.id).numeric_value]), [
    ["consolidated net income", 1, "310000000"],
    ["D&A", 1, "50000000"],
    ["SBC", 1, "30000000"],
    ["working capital and other", 1, "30000000"],
    ["capex", -1, "80000000"],
  ]);
  const signed = fcf.terms.map((term) => (term.sign === 1 ? exact(term.id) : multiplyRationals(exact(term.id), rational("-1")!)!));
  assert.equal(compareRationals(sum(signed), exact(fcf.fcf)), 0);
});

test("a line not on file folds into the residual, which names it, so it never reads as zero", () => {
  const { depreciation_and_amortization: _da, ...latest } = LATEST;
  const { data, entry, markdown } = bridgesOf(rows(latest));
  const fcf = value<FcfBridge>(data.fcf);
  const residual = fcf.terms.find((term) => term.name.startsWith("working capital"))!;
  assert.equal(residual.name, "working capital and other, including D&A (not on file)");
  assert.equal(entry(residual.id).numeric_value, "80000000");
  assert.equal((entry(residual.id) as DerivedEntry).formula, "operating cash flow − net income − SBC");
  assert.ok(!fcf.terms.some((term) => term.name === "D&A"));
  assert.match(markdown, /\+ working capital and other, including D&A \(not on file\) \$80\.00M \[D\d+\]/u);
});

test("each bridge declines with a named reason on missing inputs, mixed currencies, mismatched scopes and non-positive bases", () => {
  const { gross_profit: _gp, ...noGross } = PRIOR;
  assert.deepEqual(declinedOf(bridgesOf(rows(LATEST, noGross)).data.operating_income), ["missing_input", "The operating income bridge is not formed: FY2023 gross profit is not on file."]);
  const euro = rows().map((row) => (row.metric_key === "revenue" && row.period_end === "2025-12-31" ? { ...row, currency: "EUR" } : row));
  assert.equal(declinedOf(bridgesOf(euro).data.operating_income)[0], "incompatible_currency");
  const loss = bridgesOf(rows(LATEST, { ...PRIOR, operating_income: M(-20) })).data;
  assert.deepEqual(declinedOf(loss.eps), ["nonpositive_denominator", "The diluted EPS bridge is not formed: operating income, diluted EPS and diluted shares are not all positive in both years, so their ratios have no log split."]);
  assert.equal(loss.operating_income.kind, "value", "the operating income bridge needs only positive revenue");
  const scoped = rows().map((row) => (row.metric_key === "eps_diluted" && row.period_end === "2025-12-31" ? { ...row, concept_scopes: ["continuing_operations_eps" as const] } : row));
  assert.equal(declinedOf(bridgesOf(scoped).data.eps)[0], "incompatible_definition");
  const continuing = rows().map((row) => (row.metric_key === "operating_cash_flow" ? { ...row, concept_scopes: ["continuing_operations_ocf" as const] } : row));
  assert.deepEqual(declinedOf(bridgesOf(continuing).data.fcf), ["incompatible_definition", "The free cash flow bridge is not formed: FY2025 operating cash flow is filed for continuing operations only, and net income includes discontinued operations."]);
  const alone = bridgesOf(year("2025-12-31", 2025, LATEST)).data;
  assert.deepEqual(declinedOf(alone.operating_income), ["missing_input", "The operating income bridge is not formed: no fiscal year ending a year before FY2025 is on file."]);
  assert.equal(alone.fcf.kind, "value");
});

test("EPS that did not move has no log change to share out", () => {
  const eps = value<EpsBridge>(bridgesOf(rows({ ...LATEST, eps_diluted: "1.60" })).data.eps);
  assert.equal(eps.log_shares, null);
});

test("the section renders every figure tagged, and the same facts in any arrival order give the same dossier", () => {
  const { markdown } = bridgesOf(rows());
  const section = markdown.slice(markdown.indexOf("### Financial bridges"), markdown.indexOf("\n\n", markdown.indexOf("### Financial bridges")));
  assert.match(section, /^- Operating income change, FY2023 to FY2025: \$175\.00M \[D\d+\] = revenue growth at the prior operating margin \$100\.00M \[D\d+\] \+ gross margin change \$60\.00M \[D\d+\] \+ opex\/revenue change \$15\.00M \[D\d+\]$/mu);
  assert.match(section, /^- Diluted EPS change, FY2023 to FY2025: 87\.50% \[D\d+\]; 1 \+ change = \(1 \+ operating income 87\.50% \[D\d+\]\) × \(1 \+ below-operating items \(tax, interest, other\) -20\.00% \[D\d+\]\) × \(1 \+ diluted share count 25\.00% \[D\d+\]\); of the log change, 100\.00% \[D\d+\], -35\.50% \[D\d+\], 35\.50% \[D\d+\]; FY2025 interest expense \$12\.00M \[F\d+\]$/mu);
  assert.match(section, /^- Free cash flow, FY2025: \$340\.00M \[D\d+\] = consolidated net income \$310\.00M \[F\d+\] \+ D&A \$50\.00M \[F\d+\] \+ SBC \$30\.00M \[F\d+\] \+ working capital and other \$30\.00M \[D\d+\] − capex \$80\.00M \[F\d+\]$/mu);
  assert.ok(Buffer.byteLength(section) < 1200, `${Buffer.byteLength(section)} bytes`);
  assert.equal(bridgesOf([...rows()].reverse()).markdown, markdown);

  // When EPS and operating income both grow 20% with unchanged conversion and shares, the equation compounds (1 + 20%) × (1 + 0%) × (1 + 0%), never 20% = 20% × 0% × 0%.
  const flatShares = bridgesOf(rows({ ...LATEST, operating_income: M(240), eps_diluted: "1.92", weighted_average_diluted_shares: M(100) })).markdown;
  assert.match(flatShares, /^- Diluted EPS change, FY2023 to FY2025: 20\.00% \[D\d+\]; 1 \+ change = \(1 \+ operating income 20\.00% \[D\d+\]\) × \(1 \+ below-operating items \(tax, interest, other\) 0\.00% \[D\d+\]\) × \(1 \+ diluted share count 0\.00% \[D\d+\]\)/mu);
});

test("the dossier loader reads every metric the bridges use", () => {
  const used = new Set(rows().map((row) => row.metric_key));
  assert.deepEqual([...used].filter((metric) => !DOSSIER_METRICS.includes(metric)), []);
});
