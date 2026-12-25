import assert from "node:assert/strict";
import test from "node:test";

import { buildTurnDossier, renderDossierMarkdown, type BalanceFaceRead, type CompanyRead, type DerivedEntry, type FactRow } from "../src/dossier.ts";
import type { ReturnFigure, ReturnsOnCapital } from "../src/returns-on-capital.ts";
import { stableUuid } from "../src/chat-ids.ts";
import { DOSSIER_METRICS } from "../src/dossier-loaders.ts";
import { AS_OF, companyRead, fact, ok, year } from "./dossier-fixtures.ts";

const M = (millions: number) => `${millions}000000`;

// Fiscal years ending Dec 31: operating income in $M, taxed at 20% (pretax income equal to it).
const INCOME: ReadonlyArray<readonly [end: string, fiscalYear: number, operating: number]> = [
  ["2025-12-31", 2025, 1000], ["2024-12-31", 2024, 900], ["2023-12-31", 2023, 700],
  ["2022-12-31", 2022, 600], ["2021-12-31", 2021, 550], ["2020-12-31", 2020, 500],
];
// Invested capital at each year end in $M: equity + 1,000 debt − 500 cash.
const CAPITAL: Readonly<Record<string, number>> = {
  "2025-12-31": 4100, "2024-12-31": 3900, "2023-12-31": 3900, "2022-12-31": 2100, "2021-12-31": 1900, "2020-12-31": 1100, "2019-12-31": 900,
};

function rows(capital: Readonly<Record<string, number>> = CAPITAL): FactRow[] {
  return [
    ...INCOME.flatMap(([end, fiscalYear, operating]) =>
      year(end, fiscalYear, { revenue: M(operating * 4), operating_income: M(operating), pretax_income: M(operating), income_tax_expense: M(operating / 5) })),
    ...Object.entries(capital).flatMap(([end, invested]) => [
      fact("total_equity", "point", end, M(invested - 500)),
      fact("long_term_debt_noncurrent", "point", end, M(1000)),
      fact("cash_and_equivalents", "point", end, M(500)),
    ]),
    ...year("2025-12-31", 2025, { operating_cash_flow: M(900), capex: M(100), dividends_paid: M(150), share_repurchases: M(250) }),
  ];
}

const without = (facts: ReadonlyArray<FactRow>, metric: string, end: string) => facts.filter((row) => !(row.metric_key === metric && row.period_end === end));
const replaced = (facts: ReadonlyArray<FactRow>, metric: string, end: string, value: string, extra: Partial<FactRow> = {}) =>
  facts.map((row) => (row.metric_key === metric && row.period_end === end ? { ...row, value, ...extra } : row));

function returnsOf(facts: ReadonlyArray<FactRow>, overrides: Partial<CompanyRead> = {}) {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(facts, overrides)] });
  const section = dossier.companies[0]!.returns_on_capital;
  assert.equal(section.status, "ok");
  const value = (id: string | null | undefined) => dossier.entries.get(id!) as DerivedEntry;
  return { data: section.data, value, markdown: renderDossierMarkdown(dossier) };
}

const ROIIC = (data: ReturnsOnCapital, years: number): ReturnFigure => {
  assert.equal(data.returns.kind, "value");
  return data.returns.roiic.find((window) => window.years === years)!.figure;
};
const declinedText = (figure: ReturnFigure | ReturnsOnCapital["returns"]) => (figure.kind === "declined" ? [figure.reason_code, figure.text] : ["value"]);

test("NOPAT, invested capital, ROIC, ROIIC over one, three and five years, the payout and sustainable growth are exact", () => {
  const { data, value, markdown } = returnsOf(rows());
  // 1,000 × (1 − 200 / 1,000)
  assert.equal(value(data.nopat).numeric_value, "800000000");
  // (3,900 + 4,100) / 2
  assert.equal(value(data.invested_capital).numeric_value, "4000000000");
  assert.equal(value(data.invested_capital).label, "Invested capital (average of 2024-12-31 and 2025-12-31 balances)");
  assert.equal(data.returns.kind, "value");
  const roic = value(data.returns.roic);
  assert.equal(roic.numeric_value, "20");
  assert.match(roic.formula, /^NOPAT \/ invested capital; NOPAT = operating income × \(1 − income tax expense \/ pretax income\), an effective tax rate of 20\.00%; invested capital = \(stockholders' equity \+ total debt − cash and current investments\) at 2024-12-31 and at 2025-12-31, averaged$/u);
  // Operating income, tax and pretax income, then the closing and opening balances' equity, debt and cash.
  assert.equal(roic.operand_fact_ids.length, 3 + 6);
  assert.equal(value(data.invested_capital).primary_fact_id, rows().find((row) => row.metric_key === "total_equity" && row.period_end === "2025-12-31")!.fact_id);
  // (800 − 480) / (4,000 − 2,000): below ROIC, so ROIC fell from 24% in FY2022.
  const three = ROIIC(data, 3);
  assert.equal(three.kind, "value");
  assert.equal(value(three.id).numeric_value, "16");
  assert.equal(value(three.id).period, "FY2022 to FY2025");
  // (800 − 400) / (4,000 − 1,000)
  const five = ROIIC(data, 5);
  assert.equal(five.kind, "value");
  assert.equal(value(five.id).numeric_value, "13.3333333333");
  // 4,000 against FY2024's 3,900 is under 5% growth: no return on so small a change.
  assert.deepEqual(declinedText(ROIIC(data, 1)), ["small_capital_change", "ROIIC over 1 year is not computed: invested capital grew less than 5% from FY2024 to FY2025, too little for a return on the change to mean anything."]);
  assert.deepEqual(data.returns.trajectory, { kind: "falling", roiic: three.id });
  // (150 + 250) / (900 − 100) = 50%; FCF 800 equals NOPAT 800, so 1 − FCF / NOPAT is no reinvestment rate.
  assert.equal(data.payout.kind, "value");
  assert.equal(value(data.payout.id).numeric_value, "50");
  assert.deepEqual(declinedText(data.sustainable_growth), ["incompatible_basis", "Sustainable growth is not computed: FY2025 free cash flow is at or above NOPAT, so 1 − FCF / NOPAT is no reinvestment rate: levered free cash flow and unlevered NOPAT differ in scope."]);

  const section = markdown.slice(markdown.indexOf("### Returns on capital"), markdown.indexOf("- Basis:"));
  assert.equal(section, [
    "### Returns on capital, FY2025",
    `- NOPAT, FY2025: $800.00M [${data.nopat}]`,
    `- Invested capital (average of 2024-12-31 and 2025-12-31 balances), FY2025: $4.00B [${data.invested_capital}]`,
    `- ROIC, FY2025: 20.00% [${data.returns.roic}]`,
    "- ROIIC over 1 year is not computed: invested capital grew less than 5% from FY2024 to FY2025, too little for a return on the change to mean anything.",
    `- ROIIC over 3 years, FY2022 to FY2025: 16.00% [${three.id}]`,
    `- ROIIC over 5 years, FY2020 to FY2025: 13.33% [${five.id}]`,
    `- ROIIC over three years 16.00% [${three.id}] is below ROIC 20.00% [${data.returns.roic}]: returns on new capital are below the current return, so ROIC is falling.`,
    `- Reinvestment payout, FY2025: 50.00% [${data.payout.id}]`,
    "- Sustainable growth is not computed: FY2025 free cash flow is at or above NOPAT, so 1 − FCF / NOPAT is no reinvestment rate: levered free cash flow and unlevered NOPAT differ in scope.",
    "",
  ].join("\n"));
  assert.match(markdown, /^- Basis: NOPAT is operating income × \(1 − income tax expense \/ pretax income, or pretax income before equity-method income when only that is filed\); invested capital is stockholders' equity \+ total debt − cash and current investments, the average of opening and closing balances, on parent stockholders' equity alone: noncontrolling interest at 2025-12-31 is not on file; ROIIC is the change in NOPAT over the change in invested capital, earlier years found by end date\.$/mu);
});

test("a payout line filed for every class of equity computes, and the basis names its scope (#910)", () => {
  const scoped = replaced(replaced(rows(), "dividends_paid", "2025-12-31", M(150), { concept_scopes: ["all_classes_dividends"] }), "share_repurchases", "2025-12-31", M(250), { concept_scopes: ["all_equity_repurchases"] });
  const { data, value, markdown } = returnsOf(scoped);
  assert.equal(data.payout.kind === "value" && value(data.payout.id).numeric_value, "50");
  assert.match(markdown, /; the reinvestment payout reads Dividends paid \(all classes, may include preferred and noncontrolling-interest dividends\), Share repurchases \(all equity, may include preferred stock\)\.$/mu);
  assert.doesNotMatch(returnsOf(rows()).markdown, /the reinvestment payout reads/u);
});

test("returns on capital are the same whatever order the rows arrive in", () => {
  const facts = rows();
  const first = returnsOf(facts).markdown;
  for (const order of [[...facts].reverse(), [...facts].sort((a, b) => a.fact_id.localeCompare(b.fact_id))]) assert.equal(returnsOf(order).markdown, first);
});

test("an earlier year is found by its end date, not its fiscal label", () => {
  // A moved fiscal calendar labels the year ending 2022-12-31 FY2021; it is still the year three years back.
  const facts = rows().map((row) => (row.period_kind === "fiscal_y" && row.period_end === "2022-12-31" ? { ...row, fiscal_year: 2021 } : row));
  const { data, value } = returnsOf(facts);
  const three = ROIIC(data, 3);
  assert.equal(three.kind, "value");
  assert.equal(value(three.id).numeric_value, "16");
  assert.equal(value(three.id).period, "FY2021 to FY2025");
});

test("a filer that tags only pretax income before equity-method income is taxed at that figure's rate, and the inspector names it", () => {
  // PM's and CAT's case: 200 / 800 is a 25% rate, so NOPAT is 1,000 × 75%.
  const facts = [...without(rows(), "pretax_income", "2025-12-31"), ...year("2025-12-31", 2025, { pretax_income_before_equity_method: M(800) })];
  const { data, value } = returnsOf(facts);
  assert.equal(value(data.nopat).numeric_value, "750000000");
  assert.equal(value(data.nopat).formula, "operating income × (1 − income tax expense / pretax income before equity-method income), an effective tax rate of 25.00%");
  assert.deepEqual(declinedText(returnsOf(replaced(facts, "pretax_income_before_equity_method", "2025-12-31", "0")).data.returns),
    ["nonpositive_denominator", "ROIC, ROIIC and the ROIC trajectory are not computed: FY2025 pretax income before equity-method income is not positive, so it has no effective tax rate."]);
});

test("ROIIC at or above ROIC says ROIC is not falling", () => {
  // FY2022 NOPAT 240: (800 − 240) / 2,000 = 28%, above ROIC's 20%.
  const facts = [...without(without(without(without(rows(), "operating_income", "2022-12-31"), "pretax_income", "2022-12-31"), "income_tax_expense", "2022-12-31"), "revenue", "2022-12-31"),
    ...year("2022-12-31", 2022, { revenue: M(1200), operating_income: M(300), pretax_income: M(300), income_tax_expense: M(60) })];
  const { data, value, markdown } = returnsOf(facts);
  assert.equal(data.returns.kind, "value");
  const three = ROIIC(data, 3);
  assert.equal(three.kind, "value");
  assert.equal(value(three.id).numeric_value, "28");
  assert.deepEqual(data.returns.trajectory, { kind: "not_falling", roiic: three.id });
  assert.match(markdown, /^- ROIIC over three years 28\.00% \[D\d+\] is at or above ROIC 20\.00% \[D\d+\]: returns on new capital are not below the current return, so ROIC is not falling\.$/mu);
});

test("without a certified opening balance, every year reads invested capital at its close, and says so", () => {
  const facts = without(rows(), "total_equity", "2024-12-31");
  const { data, value, markdown } = returnsOf(facts);
  assert.equal(value(data.invested_capital).label, "Invested capital at 2025-12-31");
  assert.equal(value(data.invested_capital).numeric_value, "4100000000");
  assert.equal(data.returns.kind, "value");
  // 800 / 4,100
  assert.equal(value(data.returns.roic).numeric_value, "19.512195122");
  // (800 − 480) / (4,100 − 2,100), each year at its close.
  const three = ROIIC(data, 3);
  assert.equal(three.kind, "value");
  assert.equal(value(three.id).numeric_value, "16");
  assert.deepEqual(declinedText(ROIIC(data, 1)), ["missing_input", "ROIIC over 1 year is not computed: stockholders' equity at 2024-12-31 is not on file."]);
  assert.match(markdown, /invested capital is stockholders' equity \+ total debt − cash and current investments, the closing balance, on parent stockholders' equity alone/u);
});

test("an opening balance sheet in another currency is not averaged with the closing one: every year reads its close", () => {
  const facts = rows().map((row) => (row.period_end === "2024-12-31" && row.period_kind === "point" ? { ...row, currency: "EUR" } : row));
  const { data, value } = returnsOf(facts);
  assert.equal(value(data.invested_capital).label, "Invested capital at 2025-12-31");
  assert.equal(value(data.invested_capital).numeric_value, "4100000000");
  assert.equal(data.returns.kind, "value");
});

const FACE: BalanceFaceRead = {
  period_end: "2025-12-31", source_id: stableUuid("returns-test:10-K"), evidence_ref: "https://www.sec.gov/Archives/edgar/data/1/000000000026000001/MetaLinks.json",
  evidence_hash: "c".repeat(64), statement_role: "http://acme.example/role/BalanceSheet", unread_debt_lines: ["NotesPayableCurrent"], off_face_debt_lines: [], finance_lease_lines: {}, unread_debt_amounts: null, liabilities_ceiling: null, failure: null,
  reported_at: "2026-02-25T00:00:00.000Z", observed_at: "2026-02-26T00:00:00.000Z",
};

test("ROIC declines with its reason, never as zero: the latest year's NOPAT or invested capital cannot be read", () => {
  const cases: ReadonlyArray<readonly [string, FactRow[], Partial<CompanyRead>, string, string]> = [
    ["a missing tax line", without(rows(), "income_tax_expense", "2025-12-31"), {}, "missing_input", "FY2025 income tax expense is not on file"],
    ["no tax line or pretax income", without(without(rows(), "income_tax_expense", "2025-12-31"), "pretax_income", "2025-12-31"), {}, "missing_input", "FY2025 income tax expense and pretax income are not on file"],
    ["a pretax loss", replaced(rows(), "pretax_income", "2025-12-31", "-10000000"), {}, "nonpositive_denominator", "FY2025 pretax income is not positive, so it has no effective tax rate"],
    ["tax above pretax income", replaced(rows(), "income_tax_expense", "2025-12-31", M(1200)), {}, "tax_rate_out_of_range", "FY2025 income tax expense exceeds pretax income"],
    ["tax in another currency", replaced(rows(), "income_tax_expense", "2025-12-31", M(200), { currency: "EUR" }), {}, "incompatible_currency", "FY2025 operating income, income tax expense and pretax income are not in one currency"],
    ["no equity at the close", without(rows(), "total_equity", "2025-12-31"), {}, "missing_input", "stockholders' equity at 2025-12-31 is not on file"],
    ["no cash at the close", without(rows(), "cash_and_equivalents", "2025-12-31"), {}, "missing_input", "cash at 2025-12-31 is not on file"],
    ["debt lines in two currencies", [...rows(), fact("commercial_paper", "point", "2025-12-31", M(10), { currency: "EUR" })], {}, "incompatible_currency", "the total debt lines at 2025-12-31 are in different currencies"],
    ["debt lines that overlap", [...rows(), fact("debt_current", "point", "2025-12-31", M(60)), fact("long_term_debt_current", "point", "2025-12-31", M(40)), fact("short_term_borrowings", "point", "2025-12-31", M(30))], {}, "conflicting_evidence", "the total debt lines at 2025-12-31 conflict or overlap, so they cannot be summed"],
    ["a debt line reported before and missing now", [...rows(), fact("commercial_paper", "point", "2024-12-31", M(10))], {}, "missing_input", "a total debt line reported before is missing or ineligible at 2025-12-31, so it cannot be read as zero"],
    ["equity in another currency", replaced(rows(), "total_equity", "2025-12-31", M(3600), { currency: "EUR" }), {}, "incompatible_currency", "stockholders' equity, debt and cash at 2025-12-31 are not in one currency"],
    // #886: a balance sheet line nothing reads may hold debt, so total debt, and invested capital with it, is withheld.
    ["a debt face line nothing reads", rows(), { balance_faces: ok([FACE]) }, "absence_unverified",
      `total debt at 2025-12-31 is withheld: the balance sheet (${FACE.statement_role}) of the 10-K filed 2026-02-25 presents us-gaap:NotesPayableCurrent, which may hold debt the stored debt lines do not account for, per ${FACE.evidence_ref} (sha256 ${"c".repeat(64)})`],
  ];
  for (const [name, facts, overrides, code, why] of cases) {
    const { data, markdown } = returnsOf(facts, overrides);
    assert.deepEqual(declinedText(data.returns), [code, `ROIC, ROIIC and the ROIC trajectory are not computed: ${why}.`], name);
    assert.deepEqual(declinedText(data.sustainable_growth), [code, "Sustainable growth is not computed: ROIC is not computed."], name);
    assert.ok(markdown.includes(`- ROIC, ROIIC and the ROIC trajectory are not computed: ${why}.\n`), name);
    assert.doesNotMatch(markdown, /- ROIC, FY2025:/u, name);
  }
});

// Noncontrolling interest in $M at each year end; consolidated operating income, debt and cash fund it too.
const withNci = (nci: Readonly<Record<string, number>>, capex = 500) =>
  replaced([...rows(), ...Object.entries(nci).map(([end, value]) => fact("noncontrolling_interest", "point", end, M(value)))], "capex", "2025-12-31", M(capex));

test("noncontrolling interest filed at every balance date is in invested capital, and ROIIC and sustainable growth read the same capital", () => {
  const nci = Object.fromEntries(Object.keys(CAPITAL).map((end) => [end, end === "2025-12-31" ? 600 : 200]));
  const facts = withNci(nci);
  const { data, value, markdown } = returnsOf(facts);
  // (4,100 + 600 + 3,900 + 200) / 2
  assert.equal(value(data.invested_capital).numeric_value, "4400000000");
  assert.ok(value(data.invested_capital).operand_fact_ids.includes(facts.find((row) => row.metric_key === "noncontrolling_interest" && row.period_end === "2025-12-31")!.fact_id));
  assert.equal(data.returns.kind, "value");
  // 800 / 4,400
  assert.equal(value(data.returns.roic).numeric_value, "18.1818181818");
  assert.match(value(data.returns.roic).formula, /invested capital = \(stockholders' equity \+ noncontrolling interest \+ total debt − cash and current investments\) at 2024-12-31 and at 2025-12-31, averaged$/u);
  // (800 − 480) / (4,400 − (1,900 + 2,100) / 2 − 200)
  const three = ROIIC(data, 3);
  assert.equal(three.kind, "value");
  assert.equal(value(three.id).numeric_value, "14.5454545455");
  // FCF 900 − 500 is half of NOPAT 800: ROIC × 50%.
  assert.equal(data.sustainable_growth.kind, "value");
  assert.equal(value(data.sustainable_growth.id).numeric_value, "9.0909090909");
  assert.match(markdown, /invested capital is stockholders' equity \+ noncontrolling interest \+ total debt − cash and current investments, the average of opening and closing balances; ROIIC/u);
  assert.doesNotMatch(markdown, /noncontrolling interest at \d{4}-\d{2}-\d{2} is not on file/u);
});

test("noncontrolling interest not filed is never read as zero: invested capital is parent equity alone, and the basis says so", () => {
  const { data, value, markdown } = returnsOf(withNci({}));
  assert.equal(value(data.invested_capital).numeric_value, "4000000000");
  assert.equal(data.returns.kind, "value");
  assert.equal(value(data.returns.roic).numeric_value, "20");
  assert.equal(data.sustainable_growth.kind, "value");
  assert.equal(value(data.sustainable_growth.id).numeric_value, "10");
  assert.match(markdown, /invested capital is stockholders' equity \+ total debt − cash and current investments, the average of opening and closing balances, on parent stockholders' equity alone: noncontrolling interest at 2025-12-31 is not on file; ROIIC/u);
});

test("noncontrolling interest filed only at the latest year end holds every year to that basis: an earlier year without it declines", () => {
  const { data, value } = returnsOf(withNci({ "2025-12-31": 600 }));
  // No opening noncontrolling interest, so no average: the close, 4,100 + 600.
  assert.equal(value(data.invested_capital).label, "Invested capital at 2025-12-31");
  assert.equal(value(data.invested_capital).numeric_value, "4700000000");
  assert.equal(data.returns.kind, "value");
  assert.equal(value(data.returns.roic).numeric_value, "17.0212765957");
  assert.deepEqual(declinedText(ROIIC(data, 3)), ["missing_input", "ROIIC over 3 years is not computed: noncontrolling interest at 2022-12-31 is not on file, so invested capital there is not on the latest year's basis."]);
  assert.equal(data.sustainable_growth.kind, "value");
  assert.equal(value(data.sustainable_growth.id).numeric_value, "8.5106382979");
});

test("invested capital subtracts cash and current investments only: long-term securities stay in it", () => {
  const ends = Object.keys(CAPITAL);
  const securities = ends.flatMap((end) => [fact("marketable_securities_current", "point", end, M(200)), fact("marketable_securities_noncurrent", "point", end, M(300))]);
  const { data, value, markdown } = returnsOf([...rows(), ...securities]);
  // (3,900 − 200 + 4,100 − 200) / 2: the 300 of long-term securities is not netted.
  assert.equal(value(data.invested_capital).numeric_value, "3800000000");
  assert.match(markdown, /invested capital is stockholders' equity \+ total debt − cash and current investments,/u);
});

test("a marketable securities total filed beside its split nets the current part", () => {
  const ends = Object.keys(CAPITAL);
  const securities = ends.flatMap((end) => [
    fact("marketable_securities", "point", end, M(500)), fact("marketable_securities_current", "point", end, M(200)), fact("marketable_securities_noncurrent", "point", end, M(300)),
  ]);
  const { data, value } = returnsOf([...rows(), ...securities]);
  assert.equal(value(data.invested_capital).numeric_value, "3800000000");
});

test("a long-term securities line reported before and missing now does not block invested capital", () => {
  const { data, value } = returnsOf([...rows(), fact("marketable_securities_noncurrent", "point", "2024-12-31", M(300))]);
  assert.equal(value(data.invested_capital).numeric_value, "4000000000");
});

test("an undivided marketable securities total declines invested capital: its current part is unknown", () => {
  const { data } = returnsOf([...rows(), fact("marketable_securities", "point", "2025-12-31", M(500))]);
  assert.deepEqual(declinedText(data.returns), ["missing_input", "ROIC, ROIIC and the ROIC trajectory are not computed: marketable securities at 2025-12-31 are filed as one total, so their current part is not known."]);
});

test("invested capital at or below zero is shown with its tag, and ROIC declines on it", () => {
  // A negative-equity name holding more cash than debt: equity −2,000 at both ends, so capital is −1,500.
  const { data, value, markdown } = returnsOf(rows({ ...CAPITAL, "2025-12-31": -1500, "2024-12-31": -1500 }));
  assert.equal(value(data.invested_capital).numeric_value, "-1500000000");
  assert.equal(value(data.nopat).numeric_value, "800000000");
  assert.deepEqual(declinedText(data.returns), ["nonpositive_denominator", "ROIC, ROIIC and the ROIC trajectory are not computed: invested capital for FY2025 is not positive."]);
  assert.match(markdown, /^- Invested capital \(average of 2024-12-31 and 2025-12-31 balances\), FY2025: -\$1\.50B \[D\d+\]$/mu);
});

test("each ROIIC window declines on its own reason, and the trajectory declines with the three-year window", () => {
  const cases: ReadonlyArray<readonly [string, FactRow[], number, string, string]> = [
    ["no year five years back", INCOME.filter(([end]) => end === "2020-12-31").reduce((facts, [end]) => facts.filter((row) => !(row.period_kind === "fiscal_y" && row.period_end === end)), rows()),
      5, "missing_input", "no fiscal year ending five years before FY2025 is on file"],
    ["no tax line three years back", without(rows(), "income_tax_expense", "2022-12-31"), 3, "missing_input", "FY2022 income tax expense is not on file"],
    ["no cash at the opening three years back", without(rows(), "cash_and_equivalents", "2021-12-31"), 3, "missing_input", "cash at 2021-12-31 is not on file"],
    ["no balance sheet a year before the window's start", without(rows(), "total_equity", "2019-12-31"), 5, "missing_input", "no balance sheet a year before 2020-12-31 is on file"],
    ["capital at or below zero three years back", rows({ ...CAPITAL, "2022-12-31": -100, "2021-12-31": -100 }), 3, "nonpositive_denominator", "invested capital for FY2022 is not positive"],
    ["capital that fell while NOPAT grew (capital-light expansion)", rows({ ...CAPITAL, "2020-12-31": 4500, "2019-12-31": 4500 }), 5, "capital_light_expansion", "invested capital shrank while NOPAT grew from FY2020 to FY2025 (capital-light expansion)"],
    ["capital that fell while NOPAT fell", replaced(replaced(replaced(rows({ ...CAPITAL, "2020-12-31": 4500, "2019-12-31": 4500 }), "operating_income", "2020-12-31", M(1200)), "pretax_income", "2020-12-31", M(1200)), "income_tax_expense", "2020-12-31", M(240)), 5, "nonpositive_denominator", "invested capital did not grow from FY2020 to FY2025"],
    ["a year in another currency", rows().map((row) => (row.period_end === "2022-12-31" || row.period_end === "2021-12-31" ? { ...row, currency: "EUR" } : row)), 3, "incompatible_currency", "FY2022 and FY2025 figures are not in one currency"],
  ];
  for (const [name, facts, years, code, why] of cases) {
    const { data } = returnsOf(facts);
    assert.deepEqual(declinedText(ROIIC(data, years)), [code, `ROIIC over ${years} year${years === 1 ? "" : "s"} is not computed: ${why}.`], name);
    assert.equal(data.returns.kind, "value");
    if (years === 3) assert.deepEqual(data.returns.trajectory, { kind: "declined", reason_code: code, text: "The ROIC trajectory is not computed: ROIIC over three years is not computed." }, name);
    else assert.equal(data.returns.trajectory.kind, "falling", name);
  }
});

test("the reinvestment payout declines when neither dividends nor buybacks are on file or FCF is non-positive, while sustainable growth uses ROIC × (1 − FCF / NOPAT)", () => {
  // Non-dividend, non-buyback company (e.g. AMZN/TSLA/PLTR): payout declines, but sustainable growth still computes!
  // OCF 900, capex 500 -> FCF 400; NOPAT 800; reinvestment rate = 1 - 400/800 = 50%; ROIC 20% -> g = 10%.
  const noPayout = replaced(without(without(rows(), "dividends_paid", "2025-12-31"), "share_repurchases", "2025-12-31"), "capex", "2025-12-31", M(500));
  const nonPayer = returnsOf(noPayout);
  assert.deepEqual(declinedText(nonPayer.data.payout), ["missing_input", "The reinvestment payout is not computed: FY2025 dividends paid and share repurchases are not on file."]);
  assert.equal(nonPayer.data.sustainable_growth.kind, "value");
  assert.equal(nonPayer.value(nonPayer.data.sustainable_growth.id).numeric_value, "10");
  assert.equal(nonPayer.value(nonPayer.data.sustainable_growth.id).formula, "ROIC × (1 − FCF / NOPAT)");

  // Buybacks-only company (dividends not on file) computes labelled component ratio.
  const buybacksOnly = returnsOf(without(rows(), "dividends_paid", "2025-12-31"));
  assert.equal(buybacksOnly.data.payout.kind, "value");
  assert.equal(buybacksOnly.value(buybacksOnly.data.payout.id).label, "Share repurchases / FCF (dividends not on file)");
  assert.equal(buybacksOnly.value(buybacksOnly.data.payout.id).numeric_value, "31.25");

  // Dividends-only company (share repurchases not on file) computes labelled component ratio.
  const dividendsOnly = returnsOf(without(rows(), "share_repurchases", "2025-12-31"));
  assert.equal(dividendsOnly.data.payout.kind, "value");
  assert.equal(dividendsOnly.value(dividendsOnly.data.payout.id).label, "Dividends paid / FCF (share repurchases not on file)");
  assert.equal(dividendsOnly.value(dividendsOnly.data.payout.id).numeric_value, "18.75");

  // Negative FCF declines payout, while sustainable growth reflects >100% reinvestment rate (ROIC × (1 − (-50)/800) = 21.25%).
  const negativeFcf = returnsOf(replaced(rows(), "capex", "2025-12-31", M(950)));
  assert.deepEqual(declinedText(negativeFcf.data.payout), ["nonpositive_denominator", "The reinvestment payout is not computed: FY2025 free cash flow is not positive."]);
  assert.equal(negativeFcf.data.sustainable_growth.kind, "value");
  assert.equal(negativeFcf.value(negativeFcf.data.sustainable_growth.id).numeric_value, "21.25");

  // Missing capex declines both payout and sustainable growth, while ROIC still computes.
  const noCapex = returnsOf(without(rows(), "capex", "2025-12-31"));
  assert.deepEqual(declinedText(noCapex.data.payout), ["missing_input", "The reinvestment payout is not computed: FY2025 capex is not on file."]);
  assert.deepEqual(declinedText(noCapex.data.sustainable_growth), ["missing_input", "Sustainable growth is not computed: FY2025 capex is not on file."]);
  assert.equal(noCapex.data.returns.kind, "value");
  assert.equal(noCapex.value(noCapex.data.returns.roic).numeric_value, "20");

  // Mixed currency in dividends declines payout while sustainable growth (which reads OCF/capex/NOPAT) still computes.
  const euroDiv = returnsOf(replaced(rows(), "dividends_paid", "2025-12-31", M(150), { currency: "EUR" }));
  assert.deepEqual(declinedText(euroDiv.data.payout), ["incompatible_currency", "The reinvestment payout is not computed: FY2025 cash flow figures are not in one currency."]);
  assert.equal(returnsOf(replaced(replaced(rows(), "dividends_paid", "2025-12-31", M(150), { currency: "EUR" }), "capex", "2025-12-31", M(500))).data.sustainable_growth.kind, "value");

  // Mixed currency in capex declines both.
  const euroCapex = returnsOf(replaced(rows(), "capex", "2025-12-31", M(100), { currency: "EUR" }));
  assert.deepEqual(declinedText(euroCapex.data.sustainable_growth), ["incompatible_currency", "Sustainable growth is not computed: FY2025 cash flow and NOPAT figures are not in one currency."]);

  // FCF above NOPAT: OCF 1,400 − capex 100 = 1,300 against NOPAT 800 would give 1 − 1,300 / 800 = −62.5% and growth of −12.50%.
  const fcfAboveNopat = returnsOf(replaced(rows(), "operating_cash_flow", "2025-12-31", M(1400)));
  assert.equal(fcfAboveNopat.data.returns.kind, "value");
  assert.deepEqual(declinedText(fcfAboveNopat.data.sustainable_growth), ["incompatible_basis", "Sustainable growth is not computed: FY2025 free cash flow is at or above NOPAT, so 1 − FCF / NOPAT is no reinvestment rate: levered free cash flow and unlevered NOPAT differ in scope."]);

  // Non-positive NOPAT declines sustainable growth even when ROIC computes (negative operating income with positive pretax income).
  const negOpInc = returnsOf(replaced(rows(), "operating_income", "2025-12-31", M(-100)));
  assert.equal(negOpInc.data.returns.kind, "value");
  assert.deepEqual(declinedText(negOpInc.data.sustainable_growth), ["nonpositive_denominator", "Sustainable growth is not computed: FY2025 NOPAT is not positive."]);
});

test("a net tax benefit with positive pretax income floors the effective tax rate at 0% and discloses it in the basis", () => {
  const { data, value, markdown } = returnsOf(replaced(rows(), "income_tax_expense", "2025-12-31", "-50000000"));
  assert.equal(value(data.nopat).numeric_value, "1000000000");
  assert.match(value(data.nopat).formula, /tax benefit floored at 0% effective tax/u);
  assert.equal(data.returns.kind, "value");
  // 1,000 / 4,000 = 25%
  assert.equal(value(data.returns.roic).numeric_value, "25");
  assert.match(data.basis, /tax benefit floored at 0% effective tax/u);
  assert.match(markdown, /tax benefit floored at 0% effective tax/u);
});

test("with no fiscal year on file, returns on capital are not on file", () => {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead([fact("total_equity", "point", "2025-12-31", M(100))])] });
  assert.deepEqual(dossier.companies[0]!.returns_on_capital, { status: "not_on_file" });
  assert.match(renderDossierMarkdown(dossier), /^Not on file: .*returns on capital/mu);
});

test("the dossier loader reads every metric returns on capital uses", () => {
  const used = new Set(withNci({ "2025-12-31": 1 }).map((row) => row.metric_key));
  assert.deepEqual([...used].filter((metric) => !DOSSIER_METRICS.includes(metric)), []);
});
