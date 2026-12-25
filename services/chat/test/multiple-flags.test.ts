import assert from "node:assert/strict";
import test from "node:test";

import { buildTurnDossier, renderDossierMarkdown, type DossierEntry, type FactRow, type TurnDossier } from "../src/dossier.ts";
import type { MultipleFlag, MultipleFlagRule } from "../src/multiple-flags.ts";
import { AS_OF, companyRead, fact, LISTING, ok, PRICE_SOURCE, quarter, QUARTERS, year, YEARS } from "./dossier-fixtures.ts";

const CLOSE = { value: "178.40", trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "market_bar" as const, as_filed_on: "2026-08-31", currency: "USD" };
const PRICE = ok(CLOSE);
const SPLITS_NONE = { status: "ok" as const, listing_id: LISTING, timezone: "America/New_York", checked_at: "2026-09-01T12:00:00.000Z", splits: [] };

// FY2026 (ended 2026-01-25: revenue $200B, OCF $90B, capex $10B, diluted EPS $4.00, 25B diluted shares), its balances and the share count.
const FY2026 = YEARS.filter((row) => row.period_end !== "2025-01-26");
const BASE = [...QUARTERS, ...FY2026];

// Fiscal year ends a year apart on a 52/53-week calendar, before the trailing quarters (2025-10-26 to 2026-07-26).
const ENDS: Readonly<Record<number, string>> = { 2020: "2020-01-26", 2021: "2021-01-31", 2022: "2022-01-30", 2023: "2023-01-29", 2024: "2024-01-28", 2025: "2025-01-26" };
const B = (billions: number) => String(BigInt(billions) * 1_000_000_000n);

// Fiscal years on $100B revenue at the operating and net margins given, in percent.
function marginYears(margins: Readonly<Record<number, readonly [operating: number, net: number]>>): FactRow[] {
  return Object.entries(margins).flatMap(([fiscalYear, [operating, net]]) =>
    year(ENDS[Number(fiscalYear)]!, Number(fiscalYear), { revenue: B(100), operating_income: B(operating), net_income: B(net) }));
}

// Fiscal years with consolidated net income, OCF and capex, in $B.
function cashYears(years: Readonly<Record<number, readonly [netIncome: number, ocf: number, capex: number]>>): FactRow[] {
  return Object.entries(years).flatMap(([fiscalYear, [net, ocf, capex]]) =>
    year(ENDS[Number(fiscalYear)]!, Number(fiscalYear), { revenue: B(100), net_income_consolidated: B(net), operating_cash_flow: B(ocf), capex: B(capex) }));
}

// The rows with each replacement's metric, kind and end taking the place of the row it matches.
function replaced(rows: ReadonlyArray<FactRow>, replacements: ReadonlyArray<FactRow>): FactRow[] {
  const key = (row: FactRow) => `${row.metric_key}|${row.period_kind}|${row.period_end}`;
  const keys = new Set(replacements.map(key));
  return [...rows.filter((row) => !keys.has(key(row))), ...replacements];
}

const without = (rows: ReadonlyArray<FactRow>, metric: string, end: string) => rows.filter((row) => row.metric_key !== metric || row.period_end !== end);
const fy2026 = (values: Record<string, string>) => year("2026-01-25", 2026, values);

function build(rows: ReadonlyArray<FactRow>, overrides: Parameters<typeof companyRead>[1] = {}): TurnDossier {
  return buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { price: PRICE, splits: SPLITS_NONE, ...overrides })] });
}

function flagsOf(dossier: TurnDossier) {
  const valuation = dossier.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  return { valuation: valuation.data, flag: (rule: MultipleFlagRule) => valuation.data.flags.find((flag) => flag.rule === rule)! };
}

// Each entry a reading cites, as the writer sees it.
function cited(dossier: TurnDossier, flag: MultipleFlag): string[] {
  assert.notEqual(flag.status, "declined", flag.text);
  return flag.status === "declined" ? [] : flag.refs.map((id) => {
    const entry = dossier.entries.get(id) as Exclude<DossierEntry, { kind: "claim" }>;
    return `${entry.label}, ${entry.period}: ${entry.value_text}`;
  });
}

const declined = (flag: MultipleFlag) => (flag.status === "declined" ? [flag.reason_code, flag.text] : [flag.status, flag.text]);

test("non_positive_fcf: present when capex takes all the operating cash flow, absent on positive FCF, declined when a line or the P/E is missing", () => {
  const positive = build(BASE);
  const absent = flagsOf(positive).flag("non_positive_fcf");
  assert.equal(absent.status, "absent");
  assert.deepEqual(cited(positive, absent), ["Free cash flow, FY2026: $80.00B"]);

  const burning = build(replaced(BASE, fy2026({ capex: B(95) })));
  const { flag, valuation } = flagsOf(burning);
  assert.equal(flag("non_positive_fcf").status, "present");
  assert.equal(flag("non_positive_fcf").applies_to, "P/E");
  assert.deepEqual(cited(burning, flag("non_positive_fcf")), ["Free cash flow, FY2026: -$5.00B"]);
  assert.ok(valuation.values.pe, "the P/E it warns about is shown");
  assert.equal(valuation.values.ev_to_fcf, undefined, "EV/FCF is not");

  assert.deepEqual(declined(flagsOf(build(without(BASE, "capex", "2026-01-25"))).flag("non_positive_fcf")),
    ["missing_input", "FY2026 operating cash flow and capex are not both on file."]);
  assert.deepEqual(declined(flagsOf(build(replaced(BASE, fy2026({ eps_diluted: "-0.50" })))).flag("non_positive_fcf")), ["no_multiple", "No P/E is shown."]);
});

test("earnings_fcf_divergence: net income up while FCF fell, or three years' FCF under half of net income; exactly half is no warning", () => {
  // FY2026: consolidated net income $100B, FCF $80B.
  const grew = build([...BASE, ...cashYears({ 2024: [60, 95, 5], 2025: [80, 85, 5] })]);
  const growth = flagsOf(grew).flag("earnings_fcf_divergence");
  assert.equal(growth.status, "present");
  assert.equal(growth.text, "Consolidated net income rose from FY2024 to FY2026 while free cash flow fell: the P/E prices earnings that are not arriving as cash.");
  assert.deepEqual(cited(grew, growth), [
    "Consolidated net income, FY2026: $100.00B",
    "Consolidated net income, FY2024: $60.00B",
    "Free cash flow, FY2026: $80.00B",
    "Free cash flow, FY2024: $90.00B",
    "Free cash flow / consolidated net income, three fiscal years, FY2024 to FY2026: 104.17%",
  ]);

  const thin = build([...BASE, ...cashYears({ 2024: [100, 25, 5], 2025: [100, 25, 5] })]);
  const conversion = flagsOf(thin).flag("earnings_fcf_divergence");
  assert.equal(conversion.text, "The three years' free cash flow from FY2024 to FY2026 was under half their net income: the P/E prices earnings that are not arriving as cash.");
  assert.equal(cited(thin, conversion).at(-1), "Free cash flow / consolidated net income, three fiscal years, FY2024 to FY2026: 40.00%");

  const half = flagsOf(build([...BASE, ...cashYears({ 2024: [100, 40, 5], 2025: [100, 40, 5] })])).flag("earnings_fcf_divergence");
  assert.equal(half.status, "absent", "($35B + $35B + $80B) / $300B is exactly half");

  const gap = flagsOf(build([...BASE, ...cashYears({ 2024: [60, 95, 5] })])).flag("earnings_fcf_divergence");
  assert.deepEqual(declined(gap), ["missing_input", "FY2026 and the two fiscal years before it, matched by end date, are not all on file."]);
  const scoped = cashYears({ 2024: [60, 95, 5], 2025: [80, 85, 5] }).map((row) => (row.metric_key === "operating_cash_flow" && row.period_end === ENDS[2025] ? { ...row, concept_scopes: ["continuing_operations_ocf" as const] } : row));
  assert.deepEqual(declined(flagsOf(build([...BASE, ...scoped])).flag("earnings_fcf_divergence")), ["incompatible_scope",
    "Free cash flow (continuing-operations OCF less PP&E cash capex) is a scoped figure, and the dossier holds no scoped free cash flow against net income, as its FCF conversion does not."]);
  const losses = flagsOf(build([...BASE, ...cashYears({ 2024: [-120, 5, 5], 2025: [-10, 5, 5] })])).flag("earnings_fcf_divergence");
  assert.deepEqual(declined(losses), ["non_positive_earnings", "Consolidated net income from FY2024 to FY2026 sums to zero or less, so there are no earnings to hold cash against."]);
});

test("small_denominator: EPS under $0.20 makes a $0.10 fall more than double the P/E; $0.20 exactly is no warning; the EPS is the split-restated one", () => {
  const tiny = build(replaced(BASE, fy2026({ eps_diluted: "0.15" })));
  const present = flagsOf(tiny).flag("small_denominator");
  assert.equal(present.status, "present");
  assert.deepEqual(cited(tiny, present), ["Diluted EPS, FY2026: $0.15", "P/E on FY2026 diluted EPS, at the 2026-08-31 price: 1,189.33x"]);

  assert.equal(flagsOf(build(replaced(BASE, fy2026({ eps_diluted: "0.20" })))).flag("small_denominator").status, "absent");
  // At $0.10 or less the fall leaves no positive EPS, so there is no larger P/E to speak of.
  const wiped = flagsOf(build(replaced(BASE, fy2026({ eps_diluted: "0.10" })))).flag("small_denominator");
  assert.equal(wiped.status, "present");
  assert.match(wiped.text, /^Diluted EPS is \$0\.10 or less, so a \$0\.10 fall in it would leave no positive earnings and no P\/E/u);
  assert.equal(flagsOf(build(BASE)).flag("small_denominator").status, "absent");

  // $0.60 filed before a 1:4 split is $0.15 on the price's basis.
  const split = { ...SPLITS_NONE, splits: [{ execution_date: "2026-06-10", split_from: "1", split_to: "4", provider_ref: null }] };
  const restated = build(replaced(BASE, fy2026({ eps_diluted: "0.60" })), { splits: split });
  assert.deepEqual(cited(restated, flagsOf(restated).flag("small_denominator")), ["Diluted EPS (split-restated), FY2026: $0.15", "P/E on FY2026 diluted EPS, at the 2026-08-31 price: 1,189.33x"]);

  const euro = build(replaced(BASE, [fact("eps_diluted", "fiscal_y", "2026-01-25", "0.15", { currency: "EUR", fiscal_year: 2026, fiscal_period: "FY", period_start: FY2026.find((row) => row.metric_key === "eps_diluted")!.period_start })]),
    { price: ok({ ...CLOSE, currency: "EUR" }) });
  assert.deepEqual(declined(flagsOf(euro).flag("small_denominator")), ["incompatible_currency", "The $0.10 test is in US dollars and the price is in EUR."]);
  assert.deepEqual(declined(flagsOf(build(replaced(BASE, fy2026({ eps_diluted: "-0.50" })))).flag("small_denominator")), ["no_multiple", "No P/E is shown."]);
});

// Operating and net margins, in percent, of the six fiscal years before the trailing quarters.
const RISING = { 2020: [30, 20], 2021: [35, 25], 2022: [40, 30], 2023: [45, 35], 2024: [50, 40], 2025: [55, 45] } as const;

test("peak_margin: trailing operating margin above the second-highest of six past fiscal years warns, with the mid-cycle P/E at their median net margin", () => {
  const peak = build([...BASE, ...marginYears(RISING)]);
  const present = flagsOf(peak).flag("peak_margin");
  assert.equal(present.status, "present");
  assert.equal(present.applies_to, "P/E, EV/FCF and the reverse DCF");
  assert.equal(present.text, "Operating margin over the four quarters to Q2 FY2027 is above the 80th percentile of the 6 fiscal years from FY2020 to FY2025: the multiples may rest on peak-cycle earnings.");
  // $126.388B / $209.911B; the 5th lowest of six; (30% + 35%) / 2; 178.40 / (32.5% × $209.911B / 25B shares).
  assert.deepEqual(cited(peak, present), [
    "Operating margin, trailing four quarters, Q2 FY2026 to Q2 FY2027: 60.21%",
    "80th-percentile fiscal-year operating margin (nearest rank, 6 years), FY2020 to FY2025: 50.00%",
    "Median fiscal-year net margin (6 years), FY2020 to FY2025: 32.50%",
    "Mid-cycle P/E, at the 2026-08-31 price: 65.38x",
  ]);

  const atPeakBefore = flagsOf(build([...BASE, ...marginYears({ ...RISING, 2024: [70, 40], 2025: [65, 45] })])).flag("peak_margin");
  assert.equal(atPeakBefore.status, "absent", "60.21% is below FY2025's 65%, the second-highest year");
});

test("peak_margin declines without five consecutive past years or four current quarters, and says when the mid-cycle P/E is not computed", () => {
  const { 2022: _dropped, ...gapped } = RISING;
  assert.deepEqual(declined(flagsOf(build([...BASE, ...marginYears(gapped)])).flag("peak_margin")),
    ["missing_input", "3 consecutive fiscal years before the four quarters to Q2 FY2027 are on file with revenue and net income; 5 are needed."]);
  // FY2022 has net income but no operating income: the median net margin reads six years, the 80th percentile three.
  assert.deepEqual(declined(flagsOf(build(without([...BASE, ...marginYears(RISING)], "operating_income", ENDS[2022]!))).flag("peak_margin")),
    ["missing_input", "3 consecutive fiscal years before the four quarters to Q2 FY2027 are on file with revenue, operating income and net income; the test needs 5."]);
  assert.deepEqual(declined(flagsOf(build(without([...BASE, ...marginYears(RISING)], "operating_income", "2026-01-25"))).flag("peak_margin")),
    ["missing_input", "Operating income for the four quarters to Q2 FY2027 is not all on file."]);
  const noQ4 = [...QUARTERS.filter((row) => row.period_end !== "2026-01-25"), ...FY2026, ...marginYears(RISING)];
  assert.deepEqual(declined(flagsOf(build(noQ4)).flag("peak_margin")), ["missing_input", "The four quarters to Q2 FY2027, matched by end date, are not all on file."]);

  // Quarters that stop before the newest fiscal year ends are not trailing.
  const stale = [
    ...QUARTERS.filter((row) => row.period_end! <= "2025-10-26"),
    ...quarter("2025-04-27", 2026, "Q1", { revenue: B(40), operating_income: B(20) }),
    ...quarter("2025-01-26", 2025, "Q4", { revenue: B(40), operating_income: B(20) }),
    ...FY2026, ...marginYears(RISING),
  ];
  assert.equal(declined(flagsOf(build(stale)).flag("peak_margin"))[0], "stale_input");

  const unvalued = flagsOf(build([...replaced(BASE, fy2026({ eps_diluted: "-0.50", capex: B(95) })), ...marginYears(RISING)])).flag("peak_margin");
  assert.deepEqual(declined(unvalued), ["no_multiple", "No P/E or EV/FCF is shown."]);

  const noShares = flagsOf(build(without([...BASE, ...marginYears(RISING)], "weighted_average_diluted_shares", "2026-01-25"))).flag("peak_margin");
  assert.equal(noShares.status, "present");
  assert.match(noShares.text, /The mid-cycle P\/E is not computed: the latest fiscal year's diluted share count is not on file/u);
  assert.equal(noShares.status === "present" && noShares.refs.length, 3);

  // A zero diluted share count gives no mid-cycle EPS to divide by, so the mid-cycle P/E declines and the dossier still builds.
  const zeroShares = flagsOf(build([...replaced(BASE, fy2026({ weighted_average_diluted_shares: "0" })), ...marginYears(RISING)])).flag("peak_margin");
  assert.equal(zeroShares.status, "present");
  assert.match(zeroShares.text, /The mid-cycle P\/E is not computed: the latest fiscal year's diluted share count is zero or less/u);
});

test("no price means no multiple, so no flags; with a price every rule reads, whatever order the rows arrive in", () => {
  const rows = [...BASE, ...marginYears(RISING), ...cashYears({ 2024: [60, 95, 5], 2025: [80, 85, 5] })];
  const unpriced = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { price: ok({ ...CLOSE, trade_date: "2026-08-20" }), splits: SPLITS_NONE })] });
  assert.deepEqual(flagsOf(unpriced).valuation.flags, []);

  const first = renderDossierMarkdown(build(rows));
  assert.equal(renderDossierMarkdown(build([...rows].reverse())), first);
  assert.equal(renderDossierMarkdown(build([...rows.slice(17), ...rows.slice(0, 17)])), first);
  assert.deepEqual(flagsOf(build(rows)).valuation.flags.map((flag) => [flag.rule, flag.status]), [
    ["non_positive_fcf", "absent"], ["earnings_fcf_divergence", "present"], ["small_denominator", "absent"], ["peak_margin", "present"],
  ]);
});

test("the writer reads each flag beside the multiples it warns about, every figure tagged", () => {
  const markdown = renderDossierMarkdown(build([...replaced(BASE, fy2026({ eps_diluted: "0.15" })), ...marginYears(RISING)]));
  const lines = markdown.split("\n");
  const valuation = lines.slice(lines.indexOf("### Valuation"));
  const flagged = valuation.filter((line) => /^- (Warning on|No warning on|Not checked for) the /u.test(line));
  assert.deepEqual(flagged.map((line) => line.replace(/ \[D\d+\]| \[F\d+\]/gu, " [id]")), [
    "- No warning on the P/E (non_positive_fcf): FY2026 free cash flow is positive. Free cash flow, FY2026: $80.00B [id].",
    "- Not checked for the P/E (earnings_fcf_divergence): FY2025 operating cash flow and capex are not both on file.",
    "- Warning on the P/E (small_denominator): Diluted EPS is under $0.20, so a $0.10 fall in it would more than double the P/E: the multiple is noise. Diluted EPS, FY2026: $0.15 [id]; P/E on FY2026 diluted EPS, at the 2026-08-31 price: 1,189.33x [id].",
    "- Warning on the P/E, EV/FCF and the reverse DCF (peak_margin): Operating margin over the four quarters to Q2 FY2027 is above the 80th percentile of the 6 fiscal years from FY2020 to FY2025: the multiples may rest on peak-cycle earnings. Operating margin, trailing four quarters, Q2 FY2026 to Q2 FY2027: 60.21% [id]; 80th-percentile fiscal-year operating margin (nearest rank, 6 years), FY2020 to FY2025: 50.00% [id]; Median fiscal-year net margin (6 years), FY2020 to FY2025: 32.50% [id]; Mid-cycle P/E, at the 2026-08-31 price: 65.38x [id].",
  ]);
  // Beside the multiples: after the P/E and the reverse DCF, before the notes.
  assert.ok(valuation.findIndex((line) => line.startsWith("- P/E on")) < valuation.indexOf(flagged[0]!));
  assert.ok(valuation.findIndex((line) => line.startsWith("- Reverse DCF") || line.startsWith("- Today's EV / FCF")) < valuation.indexOf(flagged[0]!));
});

test("mid-cycle P/E uses the latest quarter's diluted shares matching the TTM window when on file, and discloses FY fallback when absent", () => {
  // With Q2 FY2027 diluted shares at 20B (vs FY2026's 25B), mid-cycle P/E = 178.40 / (32.5% * $209.911B / 20B) = 52.30x.
  const withQuarterShares = build([
    ...BASE,
    ...quarter("2026-07-26", 2027, "Q2", { weighted_average_diluted_shares: B(20) }),
    ...marginYears(RISING),
  ]);
  const qFlag = flagsOf(withQuarterShares).flag("peak_margin");
  assert.equal(qFlag.status, "present");
  assert.equal(cited(withQuarterShares, qFlag).at(-1), "Mid-cycle P/E, at the 2026-08-31 price: 52.30x");
  const qEntry = withQuarterShares.entries.get(qFlag.refs.at(-1)!) as Extract<DossierEntry, { kind: "derived" }>;
  assert.match(qEntry.formula, /Q2 FY2027 diluted shares, split-restated/u);

  // Without Q2 FY2027 diluted shares, falls back to FY2026 (25B -> 65.38x) and explicitly discloses the fallback in the formula.
  const fallbackDossier = build([...BASE, ...marginYears(RISING)]);
  const fbFlag = flagsOf(fallbackDossier).flag("peak_margin");
  assert.equal(fbFlag.status, "present");
  const fbEntry = fallbackDossier.entries.get(fbFlag.refs.at(-1)!) as Extract<DossierEntry, { kind: "derived" }>;
  assert.equal(fbEntry.value_text, "65.38x");
  assert.match(fbEntry.formula, /FY2026 diluted shares, split-restated; fallback because Q2 FY2027 diluted shares are not on file/u);

  // A zero diluted share count on the latest quarter declines rather than silently falling back to a stale fiscal year.
  const zeroQuarterShares = build([
    ...BASE,
    ...quarter("2026-07-26", 2027, "Q2", { weighted_average_diluted_shares: "0" }),
    ...marginYears(RISING),
  ]);
  const zeroFlag = flagsOf(zeroQuarterShares).flag("peak_margin");
  assert.equal(zeroFlag.status, "present");
  assert.match(zeroFlag.text, /The mid-cycle P\/E is not computed: the latest quarter's diluted share count is zero or less/u);
});
