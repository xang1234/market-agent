import assert from "node:assert/strict";
import test from "node:test";

import { stableUuid } from "../src/chat-ids.ts";
import { buildTurnDossier, renderDossierMarkdown, type CompanyRead, type ConsensusRow, type DerivedEntry, type FactRow } from "../src/dossier.ts";
import type { BarRow, ReactionInputs, ReleaseRow } from "../src/lookback.ts";
import { AS_OF, companyRead, fact, LISTING, ok, quarter, year } from "./dossier-fixtures.ts";
import { compounded, marketBars, SPY_SOURCE, spyReturn, TARGET_SOURCE, weekdays } from "./market-structure-fixtures.ts";

const M = (millions: number) => `${millions}000000`;

function built(facts: ReadonlyArray<FactRow>, overrides: Partial<CompanyRead> = {}) {
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(facts, overrides)] });
  const markdown = renderDossierMarkdown(dossier);
  // The lines of the section whose heading starts with `heading`, up to the next blank line.
  const section = (heading: string) => {
    const lines = markdown.split("\n");
    const start = lines.findIndex((line) => line.startsWith(heading));
    assert.notEqual(start, -1, `no ${heading} in\n${markdown}`);
    const end = lines.indexOf("", start);
    return lines.slice(start, end === -1 ? undefined : end);
  };
  return { dossier, company: dossier.companies[0]!, markdown, section, entry: (id: string) => dossier.entries.get(id) as DerivedEntry };
}

// One figure is one entry: no two derived entries share a company, label and period.
function assertNoTwins(dossier: ReturnType<typeof built>["dossier"]) {
  const keys = [...dossier.entries.values()].flatMap((figure) => (figure.kind === "derived" ? [`${figure.company} ${figure.label} ${figure.period}`] : []));
  assert.deepEqual(keys.filter((key, index) => keys.indexOf(key) !== index), [], "no two derived entries share a company, label and period");
}

// ---------------------------------------------------------------------------
// Margin and ROIC history

// Five fiscal years: gross margins 40, 50, 45, 60 and 55%; operating margins from FY2022 only, 20, 25, 30 and 20%.
const HISTORY: FactRow[] = [
  ...year("2021-12-31", 2021, { revenue: M(1000), gross_profit: M(400) }),
  ...year("2022-12-31", 2022, { revenue: M(1100), gross_profit: M(550), operating_income: M(220) }),
  ...year("2023-12-31", 2023, { revenue: M(1200), gross_profit: M(540), operating_income: M(300) }),
  ...year("2024-12-31", 2024, { revenue: M(1300), gross_profit: M(780), operating_income: M(390), capex: M(10) }),
  ...year("2025-12-31", 2025, { revenue: M(1400), gross_profit: M(770), operating_income: M(280), operating_cash_flow: M(300), capex: M(20) }),
  fact("operating_cash_flow", "fiscal_y", "2024-12-31", M(250), { period_start: "2024-01-03", fiscal_year: 2024, fiscal_period: "FY", concept_scopes: ["continuing_operations_ocf"] }),
];

test("each margin's low, median and high name their years, exactly, and every year not computed says why", () => {
  const { company, section, entry } = built(HISTORY);
  assert.equal(company.margin_history.status, "ok");
  const lines = section("### Margin and ROIC history");
  const [gross, operating, fcf, roic] = company.margin_history.data.series;
  assert.ok(gross?.kind === "range" && operating?.kind === "range" && fcf?.kind === "range" && roic?.kind === "none");
  // An odd count's median is the middle year's own figure.
  assert.deepEqual([gross.low, gross.median, gross.high, gross.latest].map((point) => entry(point.id).numeric_value), ["40", "50", "60", "55"]);
  assert.deepEqual([gross.low.year, gross.median.years, gross.high.year, gross.latest.year], ["FY2021", ["FY2022"], "FY2024", "FY2025"]);
  // An even count's is the mean of the middle two, with both named; a tie for low goes to the newer year.
  const median = entry(operating.median.id);
  assert.equal(median.numeric_value, "22.5");
  assert.equal(median.formula, "(Operating margin FY2022 + Operating margin FY2023) / 2, the middle two of 4 fiscal years; each year is operating income / revenue");
  assert.deepEqual(median.operand_fact_ids.length, 4);
  assert.equal(operating.low.year, "FY2025");
  assert.equal(entry(gross.latest.id).formula, "gross profit / revenue");
  assert.deepEqual(lines, [
    "### Margin and ROIC history, every fiscal year on file (FY2021 to FY2025; ROIC as Returns on capital computes it)",
    `- Gross margin, 5 years: low 40.00% [${gross.low.id}] FY2021, median 50.00% [${gross.median.id}] FY2022, high 60.00% [${gross.high.id}] FY2024; latest 55.00% [${gross.latest.id}] FY2025.`,
    `- Operating margin, 4 years: low 20.00% [${operating.low.id}] FY2025, median 22.50% [${operating.median.id}] (mean of FY2022 and FY2023), high 30.00% [${operating.high.id}] FY2024; latest 20.00% [${operating.latest.id}] FY2025; not computed for FY2021 (operating income is not on file).`,
    `- FCF margin: only FY2025 is computed, 20.00% [${fcf.latest.id}]; not computed for FY2024 (its operating cash flow and capex are filed on another scope than the newest year's); FY2023, FY2022 and FY2021 (operating cash flow and capex are not on file).`,
    lines[4]!,
  ]);
  // With no opening balance on file, ROIC reads closing balances, as the returns section does; each year's own balance date reads as its end.
  assert.match(lines[4]!, /^- ROIC: not computed for any fiscal year: FY2025 \(FY2025 income tax expense and pretax income are not on file; and stockholders' equity at the year's end is not on file\); FY2024 \(/u);
});

test("a scoped newest year names the series by its scope, and a year on the total basis is not mixed into it", () => {
  const scoped = { concept_scopes: ["continuing_operations_ocf"] as const };
  const rows = [
    ...year("2024-12-31", 2024, { revenue: M(1000), operating_cash_flow: M(200), capex: M(50) }),
    ...year("2025-12-31", 2025, { revenue: M(1000), capex: M(50) }),
    fact("operating_cash_flow", "fiscal_y", "2025-12-31", M(300), { period_start: "2025-01-02", fiscal_year: 2025, fiscal_period: "FY", ...scoped }),
  ];
  const { company } = built(rows);
  assert.equal(company.margin_history.status, "ok");
  const fcf = company.margin_history.data.series[2]!;
  assert.equal(fcf.name, "Free cash flow (continuing-operations OCF less PP&E cash capex) margin");
  assert.deepEqual(fcf.gaps, [{ years: ["FY2024"], why: "its operating cash flow and capex are filed on another scope than the newest year's" }]);
});

test("revenue that is not positive, or lines in two currencies, give no margin for that year", () => {
  const rows = [
    ...year("2024-12-31", 2024, { revenue: "0", gross_profit: M(1) }),
    ...year("2025-12-31", 2025, { revenue: M(100), gross_profit: M(40) }).map((row) => (row.metric_key === "gross_profit" ? { ...row, currency: "EUR" } : row)),
  ];
  const { company } = built(rows);
  assert.equal(company.margin_history.status, "ok");
  const gross = company.margin_history.data.series[0]!;
  assert.equal(gross.kind, "none");
  assert.deepEqual(gross.gaps, [{ years: ["FY2025"], why: "its lines are not in one currency" }, { years: ["FY2024"], why: "revenue is not positive" }]);
});

// Fiscal years ending Dec 31 taxed at 20%, with invested capital (equity + 1,000 debt − 500 cash) at each year end, in $M.
const RETURNS: FactRow[] = [
  ...([[2025, 1000], [2024, 900], [2023, 700]] as const).flatMap(([fiscalYear, operating]) =>
    year(`${fiscalYear}-12-31`, fiscalYear, { revenue: M(operating * 4), operating_income: M(operating), pretax_income: M(operating), income_tax_expense: M(operating / 5) })),
  ...([["2025-12-31", 4100], ["2024-12-31", 3900], ["2023-12-31", 3900]] as const).flatMap(([end, invested]) => [
    fact("total_equity", "point", end, M(invested - 500)),
    fact("long_term_debt_noncurrent", "point", end, M(1000)),
    fact("cash_and_equivalents", "point", end, M(500)),
  ]),
];

test("each year's ROIC is the returns section's own: the latest equals it, and a year with no opening balance says so", () => {
  const { company, entry } = built(RETURNS);
  assert.ok(company.margin_history.status === "ok" && company.returns_on_capital.status === "ok" && company.returns_on_capital.data.returns.kind === "value");
  const roic = company.margin_history.data.series.find((series) => series.name === "ROIC")!;
  assert.equal(roic.kind, "range");
  assert.equal(roic.latest.id, company.returns_on_capital.data.returns.roic, "the latest year is the returns section's own entry");
  // FY2024: 720 / ((3,900 + 3,900) / 2); FY2023 has no balance sheet a year before it.
  assert.deepEqual([roic.low.year, entry(roic.low.id).numeric_value, roic.high.year], ["FY2024", "18.4615384615", "FY2025"]);
  assert.deepEqual(roic.gaps, [{ years: ["FY2023"], why: "no balance sheet a year before the year's end is on file" }]);
});

test("a year the fiscal-year rows show keeps the row's margin entry, and only the years before them are new entries", () => {
  // Seven fiscal years, gross margins 30% in FY2019 rising 5 points a year to 60% in FY2025; the rows show FY2021 to FY2025.
  const rows = [2019, 2020, 2021, 2022, 2023, 2024, 2025].flatMap((fiscalYear, index) =>
    year(`${fiscalYear}-12-31`, fiscalYear, { revenue: M(1000), gross_profit: M(300 + 50 * index), operating_income: M(100) }));
  const { dossier, company, entry } = built(rows);
  assert.ok(company.margin_history.status === "ok" && company.annual_financials.status === "ok");
  const annual = company.annual_financials.data;
  const shown = (end: string, metric: "gross_margin" | "operating_margin") => annual.find((row) => row.period_end === end)!.values[metric];
  const [gross, operating] = company.margin_history.data.series;
  assert.ok(gross?.kind === "range" && operating?.kind === "range");
  assert.deepEqual([gross.median.id, gross.high.id, gross.latest.id], [shown("2022-12-31", "gross_margin"), shown("2025-12-31", "gross_margin"), shown("2025-12-31", "gross_margin")]);
  assert.equal(operating.latest.id, shown("2025-12-31", "operating_margin"));
  assert.deepEqual([gross.low.year, entry(gross.low.id).label, entry(gross.low.id).numeric_value], ["FY2019", "Gross margin", "30"]);
  assertNoTwins(dossier);
});

test("years failing for one reason at their own balance dates share one line", () => {
  const rows = ([[2025, 1000], [2024, 900]] as const).flatMap(([fiscalYear, operating]) =>
    year(`${fiscalYear}-12-31`, fiscalYear, { revenue: M(operating * 4), operating_income: M(operating), pretax_income: M(operating), income_tax_expense: M(operating / 5) }));
  const { company, section } = built(rows);
  assert.equal(company.margin_history.status, "ok");
  assert.deepEqual(company.margin_history.data.series.find((series) => series.name === "ROIC")!.gaps, [{ years: ["FY2025", "FY2024"], why: "stockholders' equity at the year's end is not on file" }]);
  assert.equal(section("### Margin and ROIC history").at(-1), "- ROIC: not computed for any fiscal year: FY2025 and FY2024 (stockholders' equity at the year's end is not on file).");
});

test("the history reads the same whatever order the facts arrive in", () => {
  for (const facts of [HISTORY, RETURNS]) {
    const expected = built(facts);
    for (const seed of [1, 2, 3, 4, 5]) {
      const again = built(shuffled(facts, seed));
      assert.deepEqual([again.section("### Margin and ROIC history"), [...again.dossier.entries]], [expected.section("### Margin and ROIC history"), [...expected.dossier.entries]]);
    }
  }
});

test("no fiscal year on file is no history, and a failed facts read is a failed history", () => {
  assert.deepEqual(built([]).company.margin_history, { status: "not_on_file" });
  const failed = built([], { facts: { status: "read_failed", reason: "boom" } });
  assert.deepEqual(failed.company.margin_history, { status: "read_failed", reason: "boom" });
  assert.match(failed.markdown, /margin and ROIC history \(boom\)/u);
});

// ---------------------------------------------------------------------------
// Earnings-day reactions

const EPS_FILED = "2026-08-05T00:00:00.000Z";
const filedLater = (rows: FactRow[]) => rows.map((row) => ({ ...row, reported_at: EPS_FILED }));
const QUARTERS: FactRow[] = [
  ...filedLater(quarter("2026-06-28", 2026, "Q2", { revenue: M(1200), eps_diluted: "1.234" })),
  ...filedLater(quarter("2026-03-29", 2026, "Q1", { revenue: M(1100), eps_diluted: "1.00" })),
  ...quarter("2025-06-29", 2025, "Q2", { revenue: M(1000) }),
  // The fourth quarter is on file only as its fiscal year.
  ...year("2025-12-28", 2025, { revenue: M(4000) }),
];

const release = (filed: string): ReleaseRow => ({ accession: `0000000000-26-${filed.replaceAll("-", "").slice(2)}`, filed_on: filed, source_id: stableUuid(`lookback-test:8k:${filed}`) });
const RELEASES: ReleaseRow[] = [
  release("2026-07-30"),
  // A second Item 2.02 8-K for the quarter: not its release.
  release("2026-08-10"),
  release("2026-04-30"),
  release("2026-02-05"),
  release("2025-11-06"),
  // Before the stored bars begin.
  release("2025-08-01"),
  release("2025-05-01"),
];
const RANGE = stableUuid("lookback-test:range");
const RANGE_SOURCE = stableUuid("lookback-test:polygon");
const bar = (date: string, close: string, range = RANGE, fetched = "2026-08-31T22:00:00.000Z"): BarRow => ({ range_id: range, fetched_at: fetched, source_id: RANGE_SOURCE, date, close });
const BARS: BarRow[] = [
  bar("2025-11-05", "40"), bar("2025-11-07", "40"),
  bar("2026-02-04", "50"), bar("2026-02-06", "55"),
  bar("2026-04-29", "80"), bar("2026-05-01", "76"),
  bar("2026-07-29", "100"), bar("2026-07-31", "112"),
  bar("2026-08-07", "113"), bar("2026-08-11", "110"),
];
const capture = (period: string, capturedOn: string, value: string): ConsensusRow => ({
  capture_id: stableUuid(`lookback-test:capture:${period}:${capturedOn}`), field_key: "eps_next_q", raw_label: "EPS next Q", raw_value: value, unit: "usd_per_share",
  captured_on: capturedOn, source_id: stableUuid("lookback-test:finviz"), fiscal_period: period,
});
const CAPTURES: ConsensusRow[] = [
  capture("FY2026 Q2", "2026-07-10", "1.30"),
  // The latest before the release: 1.234 at its two printed decimals is 1.23, in line.
  capture("FY2026 Q2", "2026-07-20", "1.23"),
  // Captured after the release: never what it was measured against.
  capture("FY2026 Q2", "2026-07-31", "1.10"),
  capture("FY2026 Q1", "2026-04-01", "0.95"),
];
const SPLITS: CompanyRead["splits"] = { status: "ok", listing_id: LISTING, timezone: "America/New_York", checked_at: "2026-08-31T00:00:00.000Z", splits: [] };

function reactions(inputs: Partial<ReactionInputs> = {}, overrides: Partial<CompanyRead> = {}, facts: ReadonlyArray<FactRow> = QUARTERS) {
  return built(facts, { splits: SPLITS, earnings: ok({ releases: RELEASES, bars: BARS, captures: CAPTURES, ...inputs }), ...overrides });
}

test("each release's move brackets its filing date, beside its quarter's EPS and revenue growth, newest first, and says where the bars stop", () => {
  const { company, section, entry } = reactions();
  assert.equal(company.earnings_reactions.status, "ok");
  const rows = company.earnings_reactions.data.rows;
  const ids = rows.map((row) => (row.move.kind === "value" ? row.move.id : ""));
  assert.deepEqual(ids.map((id) => entry(id).numeric_value), ["12", "-5", "10", "0"]);
  const latest = entry(ids[0]!);
  assert.equal(latest.period, "close 2026-07-29 to close 2026-07-31");
  assert.deepEqual(latest.source_ids, [RANGE_SOURCE, RELEASES[0]!.source_id]);
  const first = rows[0]!;
  assert.ok(first.figures.kind === "value" && typeof first.figures.eps === "string" && typeof first.figures.revenue_growth === "string" && first.call?.kind === "in_line");
  const growth = entry(first.figures.revenue_growth);
  assert.equal(growth.numeric_value, "20");
  assert.equal(growth.period, "Q2 FY2026");
  const second = rows[1]!;
  assert.ok(second.figures.kind === "value" && typeof second.figures.eps === "string" && second.call?.kind === "beat");
  assert.deepEqual(section("### Earnings-day reactions"), [
    "### Earnings-day reactions (8-K Item 2.02 releases, newest first; each move runs from the close before the filing date to the close of the first session after it, as the release's time of day is not on file; a beat or miss only against a consensus captured before the release)",
    "- Consensus is Finviz's \"EPS next Q\" (basis unstated, typically adjusted); compared against reported non-GAAP diluted EPS where reconciled, else GAAP diluted EPS with basis noted.",
    `- 8-K filed 2026-07-30, Q2 FY2026 (ended 2026-06-28): move 12.00% [${ids[0]}] (close 2026-07-29 to close 2026-07-31); diluted EPS $1.23 [${first.figures.eps}]; revenue growth 20.00% [${first.figures.revenue_growth}]; in line vs consensus $1.23 [${first.call.consensus}] (GAAP EPS vs Street consensus; basis may differ from non-GAAP).`,
    `- 8-K filed 2026-04-30, Q1 FY2026 (ended 2026-03-29): move -5.00% [${ids[1]}] (close 2026-04-29 to close 2026-05-01); diluted EPS $1.00 [${second.figures.eps}]; revenue growth: no quarter ending a year earlier is on file; beat vs consensus $0.95 [${second.call.consensus}] (GAAP EPS vs Street consensus; basis may differ from non-GAAP).`,
    `- 8-K filed 2026-02-05, the period ended 2025-12-28: move 10.00% [${ids[2]}] (close 2026-02-04 to close 2026-02-06); the quarter ended 2025-12-28 is not on file as a quarter, only as a fiscal year.`,
    `- 8-K filed 2025-11-06: move 0.00% [${ids[3]}] (close 2025-11-05 to close 2025-11-07); no fiscal quarter on file ends in the 84 days before the filing.`,
    "- Not measured: 2 earlier releases filed 2025-05-01 to 2025-08-01, since stored daily bars start 2025-11-05; this Polygon key serves at most the last two years.",
    "- No move is split into market-implied and idiosyncratic parts: beta to SPY is not computed: no daily bars of this listing are read.",
  ]);
  assert.equal(entry(first.call.consensus).formula, "attributed consensus as captured (eps_next_q); Finviz does not state its EPS basis; never a model input");
});

test("a quarter's revenue growth keeps the quarterly row's entry, and a capture the consensus section shows keeps its entry", () => {
  // The capture job stopped before the release, so the newest capture is the one the call is held against.
  const { dossier, company } = reactions({}, { consensus: ok([capture("FY2026 Q2", "2026-07-20", "1.23")]) });
  assert.ok(company.earnings_reactions.status === "ok" && company.quarterly_financials.status === "ok" && company.consensus.status === "ok");
  const first = company.earnings_reactions.data.rows[0]!;
  assert.ok(first.figures.kind === "value" && first.call?.kind === "in_line");
  assert.equal(first.figures.revenue_growth, company.quarterly_financials.data.find((row) => row.period_end === "2026-06-28")!.values.revenue_growth_yoy);
  assert.match(company.consensus.data.lines[0]!, new RegExp(`\\[${first.call.consensus}\\]$`, "u"));
  assertNoTwins(dossier);
});

test("GAAP EPS below Street consensus without non-GAAP reconciliation labels the basis instead of blindly calling a miss; with no call, no consensus caveat", () => {
  const { company, markdown } = reactions({ captures: [capture("FY2026 Q2", "2026-07-20", "1.24")] });
  assert.equal(company.earnings_reactions.status, "ok");
  const call = company.earnings_reactions.data.rows[0]!.call;
  assert.ok(call !== null && call.kind === "gaap_below_consensus");
  assert.equal(call.basis, "gaap_vs_street");
  assert.equal(call.basis_note, "GAAP EPS vs Street consensus; basis may differ from non-GAAP");
  assert.match(markdown, /; GAAP EPS below consensus \$1\.24 \[D\d+\] \(GAAP EPS vs Street consensus; basis may differ from non-GAAP\)\./u);
  assert.doesNotMatch(markdown, /; miss vs consensus/u);
  // No capture for Q1 predates its release, so nothing is called.
  assert.equal(company.earnings_reactions.data.rows[1]!.call, null);
  assert.doesNotMatch(reactions({ captures: [] }).markdown, /Finviz/u);
  assert.match(markdown, /^- Consensus is Finviz's "EPS next Q"/mu);
});

test("when reported non-GAAP diluted EPS is on file for the quarter, beat/miss compares non-GAAP EPS against Street consensus", () => {
  const nonGaapSource = stableUuid("lookback-test:nongaap-8k");
  const nonGaapHistory = (q2NonGaap: number, filing: { form: string; filed_on: string } = { form: "8-K", filed_on: "2026-07-30" }) => ok({
    quarters: [{
      document_id: stableUuid("lookback-test:nongaap-doc"),
      source_id: nonGaapSource,
      accession: "0000000000-26-260730",
      form: filing.form,
      filed_on: filing.filed_on,
      quarter_end: "2026-06-28",
      superseded: [],
      eps: { gaap: 0.8, non_gaap: q2NonGaap, spread: Number((q2NonGaap - 0.8).toFixed(4)) },
      operating_income: null,
      operating_margin: null,
      sbc: null,
      categories: [],
      reconciled: true,
    }],
    categories: [],
    undated: 0,
  });
  const lowGaapFacts = QUARTERS.map((row) => (row.metric_key === "eps_diluted" && row.period_end === "2026-06-28" ? { ...row, value: "0.80" } : row));

  // High-SBC company: GAAP $0.80 < Street $1.24, but non-GAAP $1.30 > $1.24 -> Street beat!
  const beat = reactions({ captures: [capture("FY2026 Q2", "2026-07-20", "1.24")] }, { non_gaap: nonGaapHistory(1.3) }, lowGaapFacts);
  assert.equal(beat.company.earnings_reactions.status, "ok");
  const beatCall = beat.company.earnings_reactions.data.rows[0]!.call;
  assert.ok(beatCall !== null && beatCall.kind === "beat" && beatCall.basis === "non_gaap_vs_street");
  assert.equal(beat.entry(beatCall.reported_eps).value_text, "$1.30");
  assert.match(beat.markdown, /; beat vs consensus \$1\.24 \[D\d+\] \(non-GAAP diluted EPS \$1\.30 \[D\d+\]\)\./u);
  assertNoTwins(beat.dossier);

  // Non-GAAP $1.20 < Street $1.24 -> genuine non-GAAP miss!
  const miss = reactions({ captures: [capture("FY2026 Q2", "2026-07-20", "1.24")] }, { non_gaap: nonGaapHistory(1.2) }, lowGaapFacts);
  assert.equal(miss.company.earnings_reactions.status, "ok");
  const missCall = miss.company.earnings_reactions.data.rows[0]!.call;
  assert.ok(missCall !== null && missCall.kind === "miss" && missCall.basis === "non_gaap_vs_street");
  assert.match(miss.markdown, /; miss vs consensus \$1\.24 \[D\d+\] \(non-GAAP diluted EPS \$1\.20 \[D\d+\]\)\./u);

  // An 8-K/A filed after the release reconciles figures the move never saw: the call keeps to GAAP and says so.
  const amended = reactions({ captures: [capture("FY2026 Q2", "2026-07-20", "1.24")] }, { non_gaap: nonGaapHistory(1.3, { form: "8-K/A", filed_on: "2026-08-20" }) }, lowGaapFacts);
  assert.equal(amended.company.earnings_reactions.status, "ok");
  const amendedCall = amended.company.earnings_reactions.data.rows[0]!.call;
  assert.ok(amendedCall !== null && amendedCall.kind === "gaap_below_consensus" && amendedCall.basis === "gaap_vs_street");

  // A stock split between capture and the non-GAAP release declines the call rather than comparing across split bases.
  const split = reactions(
    { captures: [capture("FY2026 Q2", "2026-07-20", "1.24")] },
    { non_gaap: nonGaapHistory(1.3), splits: { ...SPLITS, splits: [{ execution_date: "2026-07-25", split_from: "1", split_to: "2", provider_ref: null }] } },
    lowGaapFacts,
  );
  assert.equal(split.company.earnings_reactions.status, "ok");
  assert.deepEqual(split.company.earnings_reactions.data.rows[0]!.call, { kind: "declined", text: "a stock split executed from 2026-07-20 to 2026-07-30" });
});

test("a split between the capture and the EPS filing, EPS not as filed, or a split history not verified through the filing, calls nothing", () => {
  const split = reactions({}, { splits: { ...SPLITS, splits: [{ execution_date: "2026-08-01", split_from: "1", split_to: "2", provider_ref: null }] } });
  assert.equal(split.company.earnings_reactions.status, "ok");
  assert.deepEqual(split.company.earnings_reactions.data.rows[0]!.call, { kind: "declined", text: "a stock split executed from 2026-07-20 to 2026-08-05" });
  assert.match(split.markdown, /; no beat or miss: a stock split executed from 2026-07-20 to 2026-08-05\./u);
  const restated = reactions({}, {}, QUARTERS.map((row) => (row.metric_key === "eps_diluted" ? { ...row, adjustment_basis: "split_adjusted" } : row)));
  assert.equal(restated.company.earnings_reactions.status, "ok");
  assert.deepEqual(restated.company.earnings_reactions.data.rows[0]!.call, { kind: "declined", text: "diluted EPS is not on its as-filed share basis" });
  const unverified = reactions({}, { splits: { ...SPLITS, checked_at: "2026-08-01T00:00:00.000Z" } });
  assert.equal(unverified.company.earnings_reactions.status, "ok");
  assert.deepEqual(unverified.company.earnings_reactions.data.rows[0]!.call, { kind: "declined", text: "the split history is not verified through 2026-08-05" });
});

test("diluted EPS restated after the release to another figure, or from one not on file, calls nothing; restated to the same figure, the call stands", () => {
  const restated = (first: string | null) => QUARTERS.map((row) => (row.metric_key === "eps_diluted" && row.period_end === "2026-06-28" ? { ...row, first_reported: first } : row));
  // Against the 1.23 capture, the 1.234 on file is in line, and the 1.10 first reported was a miss.
  const corrected = reactions({}, {}, restated("1.10"));
  assert.equal(corrected.company.earnings_reactions.status, "ok");
  assert.deepEqual(corrected.company.earnings_reactions.data.rows[0]!.call, { kind: "declined", text: "the diluted EPS on file restates the figure first reported" });
  assert.match(corrected.markdown, /; no beat or miss: the diluted EPS on file restates the figure first reported\./u);
  const unknown = reactions({}, {}, restated(null));
  assert.equal(unknown.company.earnings_reactions.status, "ok");
  assert.deepEqual(unknown.company.earnings_reactions.data.rows[0]!.call, { kind: "declined", text: "the diluted EPS first reported is not on file" });
  const same = reactions({}, {}, restated("1.2340"));
  assert.equal(same.company.earnings_reactions.status, "ok");
  assert.equal(same.company.earnings_reactions.data.rows[0]!.call?.kind, "in_line");
  assert.deepEqual(same.section("### Earnings-day reactions"), reactions().section("### Earnings-day reactions"));
});

test("a capture with no EPS to hold it against declines the call; a capture after the release is never used", () => {
  const facts = QUARTERS.filter((row) => !(row.metric_key === "eps_diluted" && row.period_end === "2026-06-28"));
  const { company } = reactions({ captures: [capture("FY2026 Q2", "2026-07-20", "1.23")] }, {}, facts);
  assert.equal(company.earnings_reactions.status, "ok");
  const row = company.earnings_reactions.data.rows[0]!;
  assert.deepEqual([row.figures.kind === "value" && row.figures.eps, row.call], [{ kind: "declined", text: "not on file" }, { kind: "declined", text: "diluted EPS is not on file" }]);
  const after = reactions({ captures: [capture("FY2026 Q2", "2026-07-30", "1.23")] });
  assert.equal(after.company.earnings_reactions.status === "ok" && after.company.earnings_reactions.data.rows[0]!.call, null);
});

test("a filing on an exchange holiday is measured from the session before it to the first session after it", () => {
  // Friday 2026-07-03 is NYSE's Independence Day closure.
  const { company, entry } = reactions({ releases: [release("2026-07-03")], bars: [bar("2026-07-02", "20"), bar("2026-07-06", "21")] });
  assert.equal(company.earnings_reactions.status, "ok");
  const move = company.earnings_reactions.data.rows[0]!.move;
  assert.ok(move.kind === "value");
  assert.deepEqual([move.from, move.to, entry(move.id).numeric_value], ["2026-07-02", "2026-07-06", "5"]);
});

test("a move needs both closes from one stored range and a session closed by the cutoff", () => {
  const OTHER = stableUuid("lookback-test:other-range");
  const split = reactions({ releases: [release("2026-07-30")], bars: [bar("2026-07-29", "100"), bar("2026-07-31", "112", OTHER), bar("2026-07-01", "1")] });
  assert.equal(split.company.earnings_reactions.status, "ok");
  assert.deepEqual(split.company.earnings_reactions.data.rows[0]!.move, { kind: "declined", text: "no stored range holds closes for both 2026-07-29 and 2026-07-31" });
  // A range holding one session at two closes holds none there, so the other range measures it.
  const conflicted = reactions({ releases: [release("2026-07-30")], bars: [
    bar("2026-07-29", "100", OTHER, "2026-09-01T00:00:00.000Z"), bar("2026-07-29", "101", OTHER, "2026-09-01T00:00:00.000Z"), bar("2026-07-31", "112", OTHER, "2026-09-01T00:00:00.000Z"),
    bar("2026-07-29", "100"), bar("2026-07-31", "110"),
  ] });
  assert.equal(conflicted.company.earnings_reactions.status, "ok");
  const move = conflicted.company.earnings_reactions.data.rows[0]!.move;
  assert.ok(move.kind === "value");
  assert.equal(conflicted.entry(move.id).numeric_value, "10");
  // Filed on the cutoff's own date: the session after it has not closed.
  const pending = reactions({ releases: [release("2026-08-31")] });
  assert.equal(pending.company.earnings_reactions.status, "ok");
  assert.deepEqual(pending.company.earnings_reactions.data.rows[0]!.move, { kind: "declined", text: "the session after the filing, 2026-09-01, has not closed by the cutoff" });
});

test("with no daily bars stored, every release is listed as not measured", () => {
  const { section } = reactions({ bars: [] });
  assert.deepEqual(section("- Not measured"), ["- Not measured: 6 releases filed 2025-05-01 to 2026-07-30, since no daily bars are stored; this Polygon key serves at most the last two years."]);
});

test("the reactions read the same whatever order releases, bars and captures arrive in", () => {
  const render = (inputs: ReactionInputs) => {
    const { markdown, dossier } = reactions(inputs);
    return { markdown, entries: [...dossier.entries] };
  };
  const expected = render({ releases: RELEASES, bars: BARS, captures: CAPTURES });
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    assert.deepEqual(render({ releases: shuffled(RELEASES, seed), bars: shuffled(BARS, seed + 10), captures: shuffled(CAPTURES, seed + 20) }), expected);
  }
});

test("no release on file is no section, and a failed read stays failed", () => {
  assert.deepEqual(reactions({ releases: [] }).company.earnings_reactions, { status: "not_on_file" });
  assert.deepEqual(built(QUARTERS).company.earnings_reactions, { status: "not_on_file" });
  const failed = built(QUARTERS, { earnings: { status: "read_failed", reason: "boom" } });
  assert.deepEqual(failed.company.earnings_reactions, { status: "read_failed", reason: "boom" });
  assert.match(failed.markdown, /earnings-day reactions \(boom\)/u);
});

// A deterministic Fisher-Yates shuffle.
function shuffled<T>(items: ReadonlyArray<T>, seed: number): T[] {
  const out = [...items];
  let state = seed;
  for (let index = out.length - 1; index > 0; index -= 1) {
    state = (state * 1103515245 + 12345) % 2147483648;
    const other = state % (index + 1);
    [out[index], out[other]] = [out[other]!, out[index]!];
  }
  return out;
}

test("with beta to SPY computed, a reaction splits into its market-implied and idiosyncratic moves on SPY's closes for the same sessions", () => {
  const dates = weekdays("2025-06-02", "2026-08-31");
  const { company, section, entry } = reactions({}, { market_bars: ok(marketBars(dates, dates)) });
  assert.ok(company.earnings_reactions.status === "ok");
  const latest = company.earnings_reactions.data.rows[0]!;
  assert.ok(latest.move.kind === "value" && latest.move.split?.kind === "value");
  // The fixture's target moves exactly twice SPY, so beta is 2; SPY's closes are its own series on those dates.
  const spy = compounded(400, spyReturn);
  const spyMove = spy(dates.indexOf("2026-07-31")) / spy(dates.indexOf("2026-07-29")) - 1;
  const implied = Number(entry(latest.move.split.implied).numeric_value);
  const idiosyncratic = Number(entry(latest.move.split.idiosyncratic).numeric_value);
  assert.ok(Math.abs(implied - 2 * spyMove * 100) < 1e-6, `implied ${implied} vs ${2 * spyMove * 100}`);
  assert.ok(Math.abs(idiosyncratic - (12 - 2 * spyMove * 100)) < 1e-6);
  assert.equal(entry(latest.move.split.implied).period, "close 2026-07-29 to close 2026-07-31");
  // Sealed on the reaction's range, the bars beta was fitted on, SPY's bars and the release.
  for (const id of [latest.move.split.implied, latest.move.split.idiosyncratic]) assert.deepEqual(entry(id).source_ids, [RANGE_SOURCE, TARGET_SOURCE, SPY_SOURCE, RELEASES[0]!.source_id]);
  assert.match(section("- 8-K filed 2026-07-30")[0]!, /move 12\.00% \[D\d+\] \(close 2026-07-29 to close 2026-07-31\), market-implied -?\d+\.\d\d% \[D\d+\], idiosyncratic -?\d+\.\d\d% \[D\d+\];/);
  assert.ok(!section("### Earnings-day reactions").some((line) => line.startsWith("- No move is split")));
});

test("a reaction session SPY has no close for keeps the raw move and says no market adjustment was possible", () => {
  const dates = weekdays("2025-06-02", "2026-08-31");
  const { company, section } = reactions({}, { market_bars: ok(marketBars(dates, dates.filter((date) => date !== "2026-07-31"))) });
  assert.ok(company.earnings_reactions.status === "ok");
  const [latest, prior] = company.earnings_reactions.data.rows;
  assert.ok(latest!.move.kind === "value");
  assert.deepEqual(latest!.move.split, { kind: "declined", text: "SPY has no stored close for 2026-07-31, so no market adjustment was possible" });
  assert.ok(prior!.move.kind === "value" && prior!.move.split?.kind === "value");
  assert.match(section("- 8-K filed 2026-07-30")[0]!, /\(close 2026-07-29 to close 2026-07-31\), SPY has no stored close for 2026-07-31, so no market adjustment was possible;/);
});
