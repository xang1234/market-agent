import assert from "node:assert/strict";
import test from "node:test";

import { hashJsonValue } from "../../observability/src/tool-call.ts";
import type { JsonObject } from "../../shared/src/json.ts";
import { tagValuation, TOOLS } from "../src/cached-analyst.ts";
import { stableUuid } from "../src/chat-ids.ts";
import { buildTurnDossier, decimalText, displayValue, rational, renderDossierMarkdown, type DerivedEntry, type FactRow } from "../src/dossier.ts";
import { baseRateTableAsOf, committedGrowthBaseRates, computeValuation, fcfBaseRate, impliedFcfMargin, impliedTerminalGrowth, REQUIRED_RETURN, reverseDcf, type DeclinedScenario, type Scenario, type ValuationInputsText } from "../src/valuation-tool.ts";
import { growthBaseRate, growthBaseRatesAsOf } from "../../financial-core/src/growth-base-rates.ts";
import { addRationals, compareRationals, divideRationals, multiplyRationals, rationalFromDecimal, roundRational, subtractRationals, type ExactRational } from "../../financial-core/src/rational.ts";
import { valuePerShare } from "../../financial-core/src/valuation-model.ts";
import { AS_OF, companyRead, fact, LISTING, ok, PRICE_SOURCE, QUARTERS, YEARS } from "./dossier-fixtures.ts";

const exact = (text: string): ExactRational => rational(text)!;
const BAR = { value: "178.40", trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "market_bar" as const, as_filed_on: "2026-08-31", currency: "USD" };
const PRICE = ok(BAR);
const SPLITS = { status: "ok" as const, listing_id: LISTING, timezone: "America/New_York", checked_at: "2026-09-01T12:00:00.000Z", splits: [] };
// The table a frozen golden turn pins (data/growth-base-rates/CURRENT), whose archive (2026-11-24) is after AS_OF.
const PINNED = growthBaseRatesAsOf("2000-01-01", { ...committedGrowthBaseRates(), allowNewerFallback: true })!.table;
const ROWS = [...QUARTERS, ...YEARS];

function other(name: string, rows: ReadonlyArray<FactRow>) {
  const issuer = stableUuid(`valuation-test:${name}`);
  return companyRead(rows.map((row) => ({ ...row, fact_id: stableUuid(`${name}:${row.fact_id}`) })), {
    issuer_id: issuer,
    company: name,
    profile: ok({ ticker: name, legal_name: `${name} Inc.`, cik: null, sector: null, industry: null, listing_id: LISTING, exchange: "XNAS", listing_timezone: "America/New_York" }),
    price: PRICE,
    splits: SPLITS,
  });
}

const negativeFcf = ROWS.map((row) => (row.metric_key === "capex" && row.period_kind === "fiscal_y" ? { ...row, value: "95000000000" } : row));
const noOcf = ROWS.filter((row) => !(row.metric_key === "operating_cash_flow" && row.period_kind === "fiscal_y"));
const DOSSIER = buildTurnDossier({
  as_of: AS_OF,
  companies: [companyRead(ROWS, { price: PRICE, splits: SPLITS }), other("BURN", negativeFcf), other("THIN", noOcf)],
});
// The golden dataset's turn: the same cutoff, read in a frozen data mode.
const FROZEN = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(ROWS, { price: ok({ ...BAR, frozen: true }), splits: SPLITS })] });

test("the reverse DCF solves the growth whose value per share is the price, and a frozen golden turn sets it against the pinned table's FCF base rate", () => {
  const result = computeValuation(FROZEN, { tickers_or_issuers: ["ACME"] });
  assert.equal(result.status, "ok");
  const acme = result.companies[0]!;
  assert.equal(acme.status, "ok");
  assert.equal(acme.todays_multiple, "53.79x");
  assert.equal(acme.price, "$178.40");
  assert.equal(acme.required_return, "10.00%");
  assert.equal(acme.share_change_basis, "annual");
  assert.ok(!("status" in acme.at_todays_multiple));
  const { required_growth, base_rate } = acme.at_todays_multiple as { required_growth: string; base_rate: ReturnType<typeof fcfBaseRate> };
  // At the growth solved for, the model's value per share is the price, to within the solve's bracket.
  const valuation = FROZEN.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  const solved = reverseDcf(valuation.data.inputs!, { required_return: "0.1" });
  assert.equal(solved.kind, "value");
  assert.equal(required_growth, `${(Number(roundRational(solved.required_growth, 3).coefficient) / 10).toFixed(1)}%`);
  const inputs = { call_date: "2026-08-31", listing_timezone: "America/New_York", free_cash_flow: exact("80000000000"), period_end: "2026-01-25", shares: exact("24300000000"), net_cash: exact("32000000000"), price: exact("178.4"), price_date: "2026-08-31", currency: { reporting: "USD", price: "USD" }, required_return: exact("0.1") };
  const atSolved = valuePerShare(inputs, { share_change: solved.share_change.value, exit_multiple: solved.todays_multiple }, solved.required_growth);
  assert.equal(atSolved.kind, "value");
  assert.ok(Math.abs(Number(atSolved.text) - 178.4) < 0.05, atSolved.text);
  // The odds are the pinned table's own count for FY2026 revenue of $200B at that growth, with the table named and its archive after the cutoff said.
  const direct = growthBaseRate(PINNED, "fcf", exact("200000000000"), rationalFromDecimal(roundRational(solved.required_growth, 4))!);
  assert.equal(direct.kind, "value");
  const share = multiplyRationals(divideRationals(exact(String(direct.at_or_above)), exact(String(direct.n)))!, exact("100"))!;
  assert.deepEqual(base_rate, {
    kind: "value", bucket: "revenue_50B_plus", n: direct.n, at_or_above: direct.at_or_above, growth: base_rate.kind === "value" ? base_rate.growth : "",
    table_sha256: PINNED.table_sha256, archive_date: "2026-11-24", start_years: { first: 2003, last: 2020 }, horizon_years: 5,
    ended_early: direct.outcomes.ended_early, excluded: Object.values(direct.outcomes).reduce((a, b) => a + b, 0), outcomes: direct.outcomes,
    non_positive_end: direct.non_positive_end, overlapping_windows: true, pinned_after_cutoff: true,
    share: displayValue(share, "percent"), share_exact: decimalText(share),
  });
});

test("a live turn dated before the earliest archive shows no base rate or implied margin, and still solves the growth the price requires", () => {
  const live = computeValuation(DOSSIER, { tickers_or_issuers: ["ACME"] });
  const frozen = computeValuation(FROZEN, { tickers_or_issuers: ["ACME"] });
  assert.ok(live.status === "ok" && frozen.status === "ok");
  const [acme, pinned] = [live.companies[0]!, frozen.companies[0]!];
  assert.ok(acme.status === "ok" && pinned.status === "ok");
  const byCutoff = { kind: "declined", reason_code: "no_table_by_cutoff", text: "No base-rate table comes from an SEC archive dated on or before 2026-08-31." };
  for (const row of [acme.at_todays_multiple, ...acme.at_exit_multiples]) assert.deepEqual("base_rate" in row && row.base_rate, byCutoff);
  const growths = (company: typeof acme) => [company.at_todays_multiple, ...company.at_exit_multiples].map((row) => ("required_growth" in row ? row.required_growth : null));
  assert.deepEqual(growths(acme), growths(pinned));
  assert.deepEqual(acme.sensitivity, pinned.sensitivity);

  const [solved, solvedPinned] = [DOSSIER, FROZEN].map((dossier) => {
    const valuation = dossier.companies[0]!.valuation;
    assert.ok(valuation.status === "ok");
    return reverseDcf(valuation.data.inputs!, { required_return: "0.1" });
  });
  assert.ok(solved!.kind === "value" && solvedPinned!.kind === "value");
  assert.deepEqual(solved.implied_fcf_margin, byCutoff);
  const { inputs: _live, base_rate: _rate, implied_fcf_margin: _margin, ...solve } = solved;
  const { inputs: _frozen, base_rate: _pinnedRate, implied_fcf_margin: _pinnedMargin, ...pinnedSolve } = solvedPinned;
  assert.deepEqual(solve, pinnedSolve, "today's multiple, the required growth, its three terms and the exit sensitivity do not read the table");
});

test("a live turn reads the archive from its own date on, unpinned, and none the day before", () => {
  const valuation = DOSSIER.companies[0]!.valuation;
  assert.ok(valuation.status === "ok");
  const on = (date: string): ValuationInputsText => ({ ...valuation.data.inputs!, call_date: date, price_date: date });
  const before = reverseDcf(on("2026-11-23"), { required_return: "0.1" });
  assert.ok(before.kind === "value");
  assert.deepEqual([before.base_rate.kind, before.base_rate.kind === "declined" && before.base_rate.reason_code], ["declined", "no_table_by_cutoff"]);
  for (const date of ["2026-11-24", "2026-12-14"]) {
    const solved = reverseDcf(on(date), { required_return: "0.1" });
    assert.ok(solved.kind === "value" && solved.base_rate.kind === "value" && solved.implied_fcf_margin.kind === "value");
    const expected = growthBaseRatesAsOf(date, committedGrowthBaseRates())!.table;
    for (const read of [solved.base_rate, solved.implied_fcf_margin]) {
      assert.deepEqual([read.table_sha256, read.archive_date, read.overlapping_windows, "pinned_after_cutoff" in read], [expected.table_sha256, expected.archive.date, true, false]);
    }
    const revenue = expected.buckets.find((bucket) => bucket.id === "revenue_50B_plus")!.metrics.revenue;
    assert.deepEqual(
      [solved.implied_fcf_margin.ended_early, solved.implied_fcf_margin.excluded, solved.implied_fcf_margin.outcomes, solved.implied_fcf_margin.non_positive_end],
      [revenue.outcomes.ended_early, Object.values(revenue.outcomes).reduce((a, b) => a + b, 0), revenue.outcomes, revenue.non_positive_end],
    );
  }
});

test("compute_valuation's output names the table each base rate read, and the windows it left out", () => {
  const later = "2026-11-24T22:00:00.000Z";
  const current = buildTurnDossier({
    as_of: later,
    companies: [companyRead([...ROWS, fact("shares_outstanding", "point", "2026-08-20", "24300000000", { fiscal_year: 2027, fiscal_period: "Q2", reported_at: "2026-08-25T00:00:00.000Z" })], {
      price: ok({ ...BAR, trade_date: "2026-11-24", as_filed_on: "2026-11-24" }),
      splits: { ...SPLITS, checked_at: later },
    })],
  });
  const result = computeValuation(current, { tickers_or_issuers: ["ACME"], exit_multiples: [20] });
  assert.ok(result.status === "ok" && result.companies[0]!.status === "ok");
  const shown = JSON.parse(JSON.stringify(result)) as { companies: Array<{ at_todays_multiple: { base_rate: Record<string, unknown> }; at_exit_multiples: Array<{ base_rate: Record<string, unknown> }> }> };
  const fcf = PINNED.buckets.find((bucket) => bucket.id === "revenue_50B_plus")!.metrics.fcf;
  const fcfExcluded = Object.values(fcf.outcomes).reduce((a, b) => a + b, 0);
  assert.equal(fcfExcluded, 185);
  for (const rate of [shown.companies[0]!.at_todays_multiple.base_rate, shown.companies[0]!.at_exit_multiples[0]!.base_rate]) {
    assert.equal(rate.kind, "value");
    assert.deepEqual(
      { table_sha256: rate.table_sha256, archive_date: rate.archive_date, start_years: rate.start_years, horizon_years: rate.horizon_years, ended_early: rate.ended_early, excluded: rate.excluded, outcomes: rate.outcomes, non_positive_end: rate.non_positive_end, overlapping_windows: rate.overlapping_windows, pinned_after_cutoff: rate.pinned_after_cutoff },
      { table_sha256: PINNED.table_sha256, archive_date: "2026-11-24", start_years: { first: 2003, last: 2020 }, horizon_years: 5, ended_early: fcf.outcomes.ended_early, excluded: fcfExcluded, outcomes: fcf.outcomes, non_positive_end: fcf.non_positive_end, overlapping_windows: true, pinned_after_cutoff: undefined },
    );
  }
});

test("the sensitivity matrix values each growth and exit multiple exactly, with the margin of safety against the price", () => {
  // Stated as no share change, so the hand-checked values below hold.
  const result = computeValuation(DOSSIER, { tickers_or_issuers: ["acme"], growth_rates: [0, 0.1, "0.2"], exit_multiples: [10, 20, 25], share_change: 0 });
  assert.equal(result.status, "ok");
  const acme = result.companies[0]!;
  assert.equal(acme.status, "ok");
  assert.deepEqual(acme.sensitivity.growth_rates, ["0.00%", "10.00%", "20.00%"]);
  assert.deepEqual(acme.sensitivity.exit_multiples, ["10.00x", "20.00x", "25.00x"]);
  // Checked independently with exact fractions: V(0, 10x) = 34.2387, V(10%, 20x) = 83.6214, V(20%, 25x) = 150.0144.
  const shown = (cell: (typeof acme.sensitivity.cells)[number][number]) => ("declined" in cell ? cell : { value_per_share: cell.value_per_share, margin_of_safety: cell.margin_of_safety, value_vs_price: cell.value_vs_price });
  assert.deepEqual(shown(acme.sensitivity.cells[0]![0]!), { value_per_share: "$34.24", margin_of_safety: "-421.0%", value_vs_price: "-80.8%" });
  assert.deepEqual(shown(acme.sensitivity.cells[1]![1]!), { value_per_share: "$83.62", margin_of_safety: "-113.3%", value_vs_price: "-53.1%" });
  assert.deepEqual(shown(acme.sensitivity.cells[2]![2]!), { value_per_share: "$150.01", margin_of_safety: "-18.9%", value_vs_price: "-15.9%" });
  // Each figure carries its exact decimal: the model's own value, the margin on it, and the conditional difference vs price.
  const valuation = DOSSIER.companies[0]!.valuation;
  assert.ok(valuation.status === "ok");
  const inputs = { call_date: "2026-08-31", listing_timezone: "America/New_York", free_cash_flow: exact("80000000000"), period_end: "2026-01-25", shares: exact("24300000000"), net_cash: exact("32000000000"), price: exact("178.4"), price_date: "2026-08-31", currency: { reporting: "USD", price: "USD" }, required_return: exact("0.1") };
  const model = valuePerShare(inputs, { share_change: exact("0"), exit_multiple: exact("20") }, exact("0.1"));
  assert.ok(model.kind === "value");
  const margin = multiplyRationals(divideRationals(addRationals(model.value, exact("-178.4"))!, model.value)!, exact("100"))!;
  const gap = multiplyRationals(divideRationals(subtractRationals(model.value, exact("178.4"))!, exact("178.4"))!, exact("100"))!;
  assert.deepEqual(acme.sensitivity.cells[1]![1], {
    value_per_share: "$83.62", value_per_share_exact: decimalText(model.value),
    margin_of_safety: "-113.3%", margin_of_safety_exact: decimalText(margin),
    value_vs_price: "-53.1%", value_vs_price_exact: decimalText(gap),
  });
  assert.deepEqual(acme.at_exit_multiples.map((row) => row.exit_multiple), ["10.00x", "20.00x", "25.00x"]);
});

test("an ok valuation names its model version and the inputs it ran on, so it can be run again", () => {
  const result = computeValuation(DOSSIER, { tickers_or_issuers: ["ACME"], growth_rates: [0.1], exit_multiples: [20] });
  assert.ok(result.status === "ok");
  const acme = result.companies[0]!;
  assert.ok(acme.status === "ok");
  const valuation = DOSSIER.companies[0]!.valuation;
  assert.ok(valuation.status === "ok");
  assert.equal(acme.model_version, "valuation_model.v1");
  assert.deepEqual(acme.inputs, valuation.data.inputs);
  assert.deepEqual(computeValuation(DOSSIER, { tickers_or_issuers: ["ACME"], growth_rates: [0.1], exit_multiples: [20] }), result, "the same inputs and arguments give the same result");
});

test("the dossier's valuation carries the facts and sources its inputs rest on, as its reverse DCF's figures do", () => {
  const valuation = DOSSIER.companies[0]!.valuation;
  assert.ok(valuation.status === "ok" && valuation.data.reverse_dcf.kind === "value");
  const growth = DOSSIER.entries.get(valuation.data.reverse_dcf.required_growth);
  assert.ok(growth?.kind === "derived");
  assert.deepEqual(valuation.data.provenance, { operand_fact_ids: growth.operand_fact_ids, source_ids: growth.source_ids, bindings: growth.bindings });
  assert.ok(valuation.data.provenance!.operand_fact_ids.length > 0 && valuation.data.provenance!.source_ids.includes(PRICE_SOURCE));
  const thin = DOSSIER.companies[2]!.valuation;
  assert.ok(thin.status === "ok" && thin.data.inputs === null && thin.data.provenance === undefined, "no inputs, nothing to rest on");
});

test("several companies compare in one call, in the order asked, and each decline is typed and shows no number", () => {
  const result = computeValuation(DOSSIER, { tickers_or_issuers: ["ACME", "burn", "THIN", "ZZZZ"] });
  assert.equal(result.status, "ok");
  assert.deepEqual(result.companies.map((company) => [company.query, company.status, company.status === "declined" ? company.reason_code : null]), [
    ["ACME", "ok", null],
    ["burn", "declined", "non_positive_free_cash_flow"],
    ["THIN", "declined", "missing_inputs"],
    ["ZZZZ", "declined", "not_in_dossier"],
  ]);
  for (const company of result.companies.filter((entry) => entry.status === "declined")) {
    assert.deepEqual(Object.keys(company).filter((key) => !["query", "company", "issuer_id", "status", "reason_code", "text"].includes(key)), []);
    assert.doesNotMatch(company.text, /\d+\.\d+x|\$\d/u, company.text);
  }
  assert.match((result.companies[2] as { text: string }).text, /FY2026 operating cash flow and capex not on file/u);
});

test("arguments outside the model's ranges or with malformed shapes are refused before anything runs", () => {
  for (const request of [
    null as never,
    { tickers_or_issuers: [] },
    { tickers_or_issuers: ["  "] },
    { tickers_or_issuers: ["ACME"], required_return: 0 },
    { tickers_or_issuers: ["ACME"], share_change: "-1" },
    { tickers_or_issuers: ["ACME"], exit_multiples: [0] },
    { tickers_or_issuers: ["ACME"], exit_multiples: [] },
    { tickers_or_issuers: ["ACME"], exit_multiples: 20 as never },
    { tickers_or_issuers: ["ACME"], growth_rates: [] },
    { tickers_or_issuers: ["ACME"], growth_rates: "0.1" as never },
    { tickers_or_issuers: ["ACME"], growth_rates: ["-1.5"] },
    { tickers_or_issuers: ["ACME"], growth_rates: ["ten percent"] },
    { tickers_or_issuers: ["ACME"], exit_multiples: Array.from({ length: 9 }, (_, i) => i + 1) },
  ]) {
    assert.equal(computeValuation(DOSSIER, request).status, "invalid_arguments", JSON.stringify(request));
  }
});

test("a negative share change is refused, since buybacks are paid from the free cash flow already valued (#916)", () => {
  for (const share_change of [-0.02, "-0.02"]) {
    const result = computeValuation(DOSSIER, { tickers_or_issuers: ["ACME"], growth_rates: [0.1], exit_multiples: [20], share_change });
    assert.equal(result.status, "invalid_arguments");
    assert.match(result.reason, /free cash flow already valued/u);
    assert.match(result.reason, /without subtracting buybacks/u);
    assert.doesNotMatch(result.reason, /\bnet\s+dilution\b/iu);
  }
  const cell = (share_change: number) => {
    const result = computeValuation(DOSSIER, { tickers_or_issuers: ["ACME"], growth_rates: [0.1], exit_multiples: [20], share_change });
    assert.equal(result.status, "ok");
    const acme = result.companies[0]!;
    assert.equal(acme.status, "ok");
    return (acme.sensitivity.cells[0]![0] as { value_per_share: string }).value_per_share;
  };
  assert.equal(cell(0), "$83.62");
  assert.ok(Number(cell(0.02).slice(1)) < 83.62, "net dilution lowers the value per share");
});

test("the committed tables are read newest archive first, and CURRENT's is the one read from its own archive date", () => {
  const { tables, current } = committedGrowthBaseRates();
  assert.ok(tables.length > 0);
  assert.deepEqual(tables.map((entry) => entry.archive.date), tables.map((entry) => entry.archive.date).sort((a, b) => b.localeCompare(a)));
  assert.equal(PINNED.table_sha256, current);
  assert.equal(growthBaseRatesAsOf(PINNED.archive.date, { tables, current })?.table, PINNED);
  const earliest = tables.at(-1)!.archive.date;
  const before = new Date(Date.parse(`${earliest}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  assert.equal(growthBaseRatesAsOf(before, { tables, current }), null);
  assert.deepEqual(growthBaseRatesAsOf(before, { tables, current, allowNewerFallback: true }), { table: PINNED, pinned_after_cutoff: true });
});

test("a revenue no bucket holds declines the base rate rather than inventing one", () => {
  assert.deepEqual(fcfBaseRate(exact("0"), exact("0.1"), baseRateTableAsOf({ call_date: "2026-12-14", frozen: false })), { kind: "declined", reason_code: "no_bucket", text: "No base-rate bucket holds this revenue." });
});

test("at the growth solved for, the value splits into its three terms, and the exit moves 25% either side of today's multiple", () => {
  const valuation = DOSSIER.companies[0]!.valuation;
  assert.ok(valuation.status === "ok");
  const solved = reverseDcf(valuation.data.inputs!, { required_return: "0.1" });
  assert.ok(solved.kind === "value");
  const inputs = { call_date: "2026-08-31", listing_timezone: "America/New_York", free_cash_flow: exact("80000000000"), period_end: "2026-01-25", shares: exact("24300000000"), net_cash: exact("32000000000"), price: exact("178.4"), price_date: "2026-08-31", currency: { reporting: "USD", price: "USD" }, required_return: exact("0.1") };
  const atSolved = valuePerShare(inputs, { share_change: solved.share_change.value, exit_multiple: solved.todays_multiple }, solved.required_growth);
  assert.ok(atSolved.kind === "value");
  const { cash_flows, exit, net_cash } = solved.parts;
  assert.deepEqual(addRationals(addRationals(cash_flows, exit)!, net_cash), atSolved.value, "the three terms are V at the required growth, exactly");
  // N/S0 = 32B / 24.3B, and the exit term holds most of the value.
  assert.deepEqual(net_cash, divideRationals(exact("32000000000"), exact("24300000000")));
  assert.equal(roundRational(multiplyRationals(divideRationals(exit, atSolved.value)!, exact("100"))!, 2).coefficient, 9053n);

  assert.deepEqual(solved.exit_sensitivity.map((moved) => [moved.kind, moved.scale, moved.exit_multiple]), [
    ["value", "0.75", multiplyRationals(solved.todays_multiple, exact("0.75"))],
    ["value", "1.25", multiplyRationals(solved.todays_multiple, exact("1.25"))],
  ]);
  const [lower, higher] = solved.exit_sensitivity.map((moved) => (moved.kind === "value" ? moved.required_growth : null));
  assert.deepEqual([compareRationals(lower!, solved.required_growth), compareRationals(solved.required_growth, higher!)], [1, 1], "a lower exit multiple needs more growth");
});

test("the year-5 FCF margin the price requires grows revenue at the median five-year revenue growth of its base-rate bucket", () => {
  const valuation = FROZEN.companies[0]!.valuation;
  assert.ok(valuation.status === "ok");
  const solved = reverseDcf(valuation.data.inputs!, { required_return: "0.1", share_change: "0" });
  assert.ok(solved.kind === "value" && solved.implied_fcf_margin.kind === "value");
  const median = growthBaseRate(PINNED, "revenue", exact("200000000000"), exact("0"));
  assert.ok(median.kind === "value");
  const fifth = (value: ExactRational) => [value, value, value, value].reduce((power, next) => multiplyRationals(power, next)!, value);
  const expected = divideRationals(multiplyRationals(exact("80000000000"), fifth(addRationals(exact("1"), solved.required_growth)!))!, multiplyRationals(exact("200000000000"), fifth(addRationals(exact("1"), median.p50)!))!);
  assert.deepEqual(solved.implied_fcf_margin, {
    kind: "value", margin: expected, revenue_growth: median.p50, bucket: "revenue_50B_plus", n: median.n,
    table_sha256: PINNED.table_sha256, archive_date: "2026-11-24", start_years: { first: 2003, last: 2020 }, horizon_years: 5,
    ended_early: median.outcomes.ended_early, excluded: Object.values(median.outcomes).reduce((a, b) => a + b, 0), outcomes: median.outcomes,
    non_positive_end: median.non_positive_end, overlapping_windows: true, pinned_after_cutoff: true,
  });
  // 40% today, grown by (1 + g) / (1 + m) a year for five years.
  assert.equal(roundRational(multiplyRationals(expected!, exact("100"))!, 2).coefficient, 4935n);
});

test("the implied margin declines without a table, without a bucket, or on a thin one, and says why", () => {
  const thin = { ...PINNED, buckets: PINNED.buckets.map((bucket) => ({ ...bucket, metrics: { ...bucket.metrics, revenue: { ...bucket.metrics.revenue, points: bucket.metrics.revenue.points.slice(0, 99) } } })) };
  const live = { call_date: "2026-12-14", frozen: false };
  assert.deepEqual(
    [
      impliedFcfMargin(exact("80"), exact("200000000000"), exact("0.05"), baseRateTableAsOf(live, { tables: [], current: PINNED.table_sha256 })),
      impliedFcfMargin(exact("80"), exact("0"), exact("0.05"), baseRateTableAsOf(live)),
      impliedFcfMargin(exact("80"), exact("200000000000"), exact("0.05"), baseRateTableAsOf(live, { tables: [thin], current: PINNED.table_sha256 })),
    ],
    [
      { kind: "declined", reason_code: "no_table", text: "The base-rate table could not be read." },
      { kind: "declined", reason_code: "no_bucket", text: "No base-rate bucket holds this revenue." },
      { kind: "declined", reason_code: "thin_bucket", text: "Too few five-year revenue windows at this revenue scale (99) for a median." },
    ],
  );
});

test("an exit multiple 25% above today's that leaves the solve's domain declines with its outcome, and the other side still solves", () => {
  // Net cash is 95 of the 100 price, so at 1.25x today's multiple even -50% a year values above the price.
  const inputs = { call_date: "2026-08-31", listing_timezone: "America/New_York", free_cash_flow: "6000000000", fcf_period_end: "2026-01-25", revenue: "20000000000", shares: "1000000000", net_cash: "95000000000", price: "100", price_date: "2026-08-31", currency: "USD", reporting_currency: "USD", frozen: false };
  const solved = reverseDcf(inputs, { required_return: "0.1" });
  assert.ok(solved.kind === "value");
  assert.deepEqual(solved.exit_sensitivity.map((moved) => [moved.scale, moved.kind, moved.kind === "declined" ? [moved.outcome, moved.reason_code, moved.text] : null]), [
    ["0.75", "value", null],
    ["1.25", "declined", ["below_domain", null, "The price requires free cash flow per share to shrink faster than 50% a year."]],
  ]);
});

test("an exit multiple implies perpetual growth g = (r·X − 1) / (X + 1) in exact rationals, flagged only strictly above the 4% cap", () => {
  const at = (x: ExactRational | string, r = "0.1") => impliedTerminalGrowth(typeof x === "string" ? exact(x) : x, exact(r));
  const fraction = (numerator: string, denominator: string) => divideRationals(exact(numerator), exact(denominator))!;
  // 20x at 10%: (2 − 1) / 21. 15x: (1.5 − 1) / 16.
  assert.deepEqual(at("20"), { kind: "value", growth: fraction("1", "21"), above_long_run_cap: true, at_or_above_required_return: false });
  assert.deepEqual(at("15"), { kind: "value", growth: fraction("1", "32"), above_long_run_cap: false, at_or_above_required_return: false });
  // 52/3 = 1.04 / 0.06 is the multiple at which g is exactly 4%: at the cap is not above it, a hair past it is.
  const atCap = fraction("52", "3");
  assert.deepEqual(at(atCap), { kind: "value", growth: exact("0.04"), above_long_run_cap: false, at_or_above_required_return: false });
  const past = at(addRationals(atCap, exact("0.000001"))!);
  assert.ok(past.kind === "value" && past.above_long_run_cap);
  // The cap moves with r: 20x at 5% implies (1 − 1) / 21 = 0.
  assert.deepEqual(at("20", "0.05"), { kind: "value", growth: exact("0"), above_long_run_cap: false, at_or_above_required_return: false });
  for (const [x, r] of [["0", "0.1"], ["-5", "0.1"], ["20", "0"], ["20", "-0.1"]] as const) {
    assert.deepEqual(at(x, r), { kind: "declined", reason_code: "non_positive_base", text: "Implied perpetual growth needs an exit multiple and a required return above 0." }, `${x}x at ${r}`);
  }
});

test("each scenario shows the perpetual growth its exit implies, flagged above the 4% long-run cap, and the reverse DCF shows today's multiple's", () => {
  const result = computeValuation(DOSSIER, { tickers_or_issuers: ["ACME"], exit_multiples: [15, 20] });
  assert.ok(result.status === "ok");
  const acme = result.companies[0]!;
  assert.ok(acme.status === "ok");
  const shown = (row: object) => {
    assert.ok("terminal_growth" in row, JSON.stringify(row));
    const { terminal_growth, terminal_growth_exact, above_long_run_cap, terminal_growth_flag } = row as Scenario;
    return { terminal_growth, terminal_growth_exact, above_long_run_cap, terminal_growth_flag };
  };
  // 1/32 = 3.125%, shown half-even as the dossier shows a percent; 1/21 = 4.7619...%.
  assert.deepEqual(acme.at_exit_multiples.map(shown), [
    { terminal_growth: "3.12%", terminal_growth_exact: "3.125", above_long_run_cap: false, terminal_growth_flag: undefined },
    { terminal_growth: "4.76%", terminal_growth_exact: "4.7619047619", above_long_run_cap: true, terminal_growth_flag: "The 20.00x exit implies 4.76% perpetual FCF growth, above the 4% long-run growth cap." },
  ]);

  const valuation = DOSSIER.companies[0]!.valuation;
  assert.ok(valuation.status === "ok");
  const solved = reverseDcf(valuation.data.inputs!, { required_return: "0.1" });
  assert.ok(solved.kind === "value");
  const x = solved.todays_multiple;
  const growth = divideRationals(subtractRationals(multiplyRationals(exact("0.1"), x)!, exact("1"))!, addRationals(x, exact("1"))!)!;
  assert.deepEqual(solved.terminal_growth, { kind: "value", growth, above_long_run_cap: true, at_or_above_required_return: false });
  assert.deepEqual(shown(acme.at_todays_multiple), {
    terminal_growth: "7.99%", terminal_growth_exact: decimalText(multiplyRationals(growth, exact("100"))!), above_long_run_cap: true,
    terminal_growth_flag: "The 53.79x exit implies 7.99% perpetual FCF growth, above the 4% long-run growth cap.",
  });
});

test("a declined five-year solve still reports, hashes, and tags the exit's terminal-growth warning, and rounding to 4.00% says before rounding", () => {
  // Positive $8B FCF ($90B OCF − $82B capex) at $178.40: 25x solves, while 20x declines above_domain
  // yet still carries its independent 1/21 = 4.76% terminal-growth warning and tag.
  const thinFcf = ROWS.map((row) => (row.metric_key === "capex" && row.period_kind === "fiscal_y" ? { ...row, value: "82000000000" } : row));
  const thinDossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(thinFcf, { price: PRICE, splits: SPLITS })] });
  const raw = computeValuation(thinDossier, { tickers_or_issuers: ["ACME"] });
  assert.equal(raw.status, "ok");
  const acme = raw.companies[0]!;
  assert.equal(acme.status, "ok");
  const at20x = acme.at_exit_multiples.find((row) => row.exit_multiple === "20.00x") as ({ exit_multiple: string } & DeclinedScenario);
  assert.equal(at20x.status, "declined");
  assert.equal(at20x.reason_code, "above_domain");
  assert.equal(at20x.terminal_growth, "4.76%");
  assert.equal(at20x.terminal_growth_exact, "4.7619047619");
  assert.equal(at20x.above_long_run_cap, true);
  assert.equal(at20x.terminal_growth_flag, "The 20.00x exit implies 4.76% perpetual FCF growth, above the 4% long-run growth cap.");

  const tagged = tagValuation(thinDossier, raw);
  const tagged20x = (tagged.result as { companies: Array<{ at_exit_multiples: Array<{ exit_multiple: string; status?: string; terminal_growth_tag?: string; required_growth_tag?: string }> }> }).companies[0]!.at_exit_multiples.find((row) => row.exit_multiple === "20.00x")!;
  assert.equal(tagged20x.status, "declined");
  assert.equal(tagged20x.required_growth_tag, undefined);
  assert.match(tagged20x.terminal_growth_tag ?? "", /^D\d+$/u);
  const entry = tagged.dossier.entries.get(tagged20x.terminal_growth_tag!) as DerivedEntry;
  const prov = thinDossier.companies[0]!.valuation.status === "ok" ? thinDossier.companies[0]!.valuation.data.provenance! : assert.fail("provenance");
  assert.equal(entry.value_text, "4.76%");
  assert.deepEqual([entry.operand_fact_ids, entry.source_ids], [prov.operand_fact_ids, prov.source_ids]);

  const mutated = structuredClone(raw);
  const target = (mutated.companies[0] as Extract<typeof acme, { status: "ok" }>).at_exit_multiples.find((row) => row.exit_multiple === "20.00x") as { terminal_growth_exact?: string };
  target.terminal_growth_exact = "5.00";
  assert.notEqual(hashJsonValue(mutated as unknown as JsonObject), hashJsonValue(raw as unknown as JsonObject));

  // At $58.40 on the original ACME fixture, today's multiple implies 4.00185...%, which rounds to 4.00% yet exceeds 4% before rounding.
  const hairPast = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(ROWS, { price: ok({ ...BAR, value: "58.40" }), splits: SPLITS })] });
  const md = renderDossierMarkdown(hairPast);
  assert.match(md, /4\.00% \[D\d+\], above the 4% long-run growth cap before rounding\./u);
  const hairRun = computeValuation(hairPast, { tickers_or_issuers: ["ACME"] });
  assert.equal(hairRun.status, "ok");
  const hairToday = (hairRun.companies[0] as Extract<typeof acme, { status: "ok" }>).at_todays_multiple;
  assert.match(hairToday.terminal_growth_flag ?? "", /implies 4\.00% perpetual FCF growth, above the 4% long-run growth cap before rounding\./u);
});

// ACME's FY2026 with 2B of current debt its 10-K states off the balance sheet, or an unread borrowing line: total debt is
// withheld, and the dossier bounds it (spec 2026-12-21). Debt 8B to 10B, so net cash 30B at the widest and 32B at the narrowest.
const faceRead = (lines: Readonly<{ off_face_debt_lines?: string[]; unread_debt_lines?: string[]; liabilities_ceiling?: { value: string; subtracted: string[] } }>) => ok([{
  period_end: "2026-01-25", source_id: stableUuid("valuation-test:10-K"), evidence_ref: "https://www.sec.gov/Archives/edgar/data/1/0001/MetaLinks.json", evidence_hash: "c".repeat(64),
  statement_role: "http://acme.example/role/BalanceSheet", unread_debt_lines: [], off_face_debt_lines: [], finance_lease_lines: {}, unread_debt_amounts: null, liabilities_ceiling: null, failure: null,
  reported_at: "2026-03-01T00:00:00.000Z", observed_at: "2026-03-02T10:00:00.000Z", ...lines,
}]);
const withheldDossier = (faces: ReturnType<typeof faceRead>) => buildTurnDossier({ as_of: AS_OF, companies: [companyRead(
  [...ROWS, fact("long_term_debt_current", "point", "2026-01-25", "2000000000", { fiscal_year: 2026, fiscal_period: "FY" })],
  { price: PRICE, splits: SPLITS, balance_presence: ok({}), balance_faces: faces },
)] });

test("with certified inputs withheld, compute_valuation runs on the conservative end and says so", () => {
  const dossier = withheldDossier(faceRead({ off_face_debt_lines: ["LongTermDebtCurrent"] }));
  const result = computeValuation(dossier, { tickers_or_issuers: ["ACME"], growth_rates: [0.1], exit_multiples: [20] });
  assert.equal(result.status, "ok");
  const [conservative, optimistic] = result.companies;
  assert.ok(conservative?.status === "ok" && optimistic?.status === "ok", JSON.stringify(result.companies));
  assert.deepEqual([conservative.basis, optimistic.basis], ["approximate_conservative", "approximate_optimistic"]);
  assert.deepEqual([conservative.inputs.net_cash, optimistic.inputs.net_cash], ["30000000000", "32000000000"]);
  assert.match(conservative.approximate_note!, /approximate/u);
  assert.match(conservative.approximate_note!, /debt counted at its widest/u);
  assert.match(optimistic.approximate_note!, /debt counted at its narrowest/u);
  const tagged = tagValuation(dossier, result);
  const growthTag = (company: number) => ((tagged.result.companies as JsonObject[])[company]!.at_todays_multiple as JsonObject).required_growth_tag as string;
  const label = (id: string) => (tagged.dossier.entries.get(id) as DerivedEntry).label;
  assert.match(label(growthTag(0)), /approximate \(debt at its widest\)/u);
  assert.match(label(growthTag(1)), /approximate \(debt at its narrowest\)/u);
  const valuation = dossier.companies[0]!.valuation;
  assert.ok(valuation.status === "ok" && valuation.data.approximate);
  assert.deepEqual((tagged.dossier.entries.get(growthTag(0)) as DerivedEntry).operand_fact_ids, valuation.data.approximate.provenance.operand_fact_ids, "the tags rest on the approximate inputs' facts");
});

test("an open conservative end declines with the open lines named, even when the optimistic end exists", () => {
  const result = computeValuation(withheldDossier(faceRead({ unread_debt_lines: ["NotesPayableCurrent"] })), { tickers_or_issuers: ["ACME"] });
  assert.equal(result.status, "ok");
  const [conservative, optimistic] = result.companies;
  assert.ok(conservative?.status === "declined");
  assert.equal(conservative.reason_code, "approximate_open");
  assert.match(conservative.text, /us-gaap:NotesPayableCurrent/u);
  assert.equal(optimistic?.status === "ok" && optimistic.basis, "approximate_optimistic");
  assert.match(optimistic?.status === "ok" ? optimistic.approximate_note! : "", /The end to judge on is open, so this is not the answer\./u);
});

test("certified inputs are unchanged and say basis certified", () => {
  const result = computeValuation(DOSSIER, { tickers_or_issuers: ["ACME", "BURN"] });
  assert.equal(result.status, "ok");
  assert.equal(result.companies.length, 2, "one entry per company asked");
  assert.ok(result.companies.every((company) => company.status !== "ok" || (company.basis === "certified" && company.approximate_note === undefined)));
  const read = computeValuation(withheldDossier(faceRead({})), { tickers_or_issuers: ["ACME"] });
  assert.ok(read.status === "ok" && read.companies.length === 1 && read.companies[0]!.status === "ok" && read.companies[0]!.basis === "certified", "a face that reads in full certifies");
});

test("a conservative end the liabilities ceiling closes is loose: it decides nothing, and the Call is never PASS on it", () => {
  const loose = computeValuation(withheldDossier(faceRead({ unread_debt_lines: ["acme:Borrowings"], liabilities_ceiling: { value: "50000000000", subtracted: ["StockholdersEquity"] } })),
    { tickers_or_issuers: ["ACME"], growth_rates: [0.1], exit_multiples: [20] });
  const [conservative] = loose.status === "ok" ? loose.companies : [];
  assert.ok(conservative?.status === "ok", JSON.stringify(loose));
  assert.ok(conservative.approximate_note!.includes("Loose: debt counted at most at total liabilities. This end decides nothing: the Call is undecided, never PASS on it, and the narrower end is not the answer."), conservative.approximate_note);
  assert.ok(!conservative.approximate_note!.includes("judge on this end"), conservative.approximate_note);
  // The ceiling bounds the unplaced lines in their place: none is counted in full.
  assert.ok(!conservative.approximate_note!.includes("counted in full"), conservative.approximate_note);
  assert.ok(conservative.approximate_note!.includes("only total liabilities bound every debt line whose placement the filing does not prove"), conservative.approximate_note);
  const optimistic = loose.status === "ok" ? loose.companies[1] : undefined;
  assert.ok(optimistic?.status === "ok" && optimistic.approximate_note!.includes("The end to judge on is loose, so this is not the answer."), JSON.stringify(optimistic));
  const lines = computeValuation(withheldDossier(faceRead({ off_face_debt_lines: ["LongTermDebtCurrent"] })), { tickers_or_issuers: ["ACME"], growth_rates: [0.1], exit_multiples: [20] });
  const [summed] = lines.status === "ok" ? lines.companies : [];
  assert.ok(summed?.status === "ok" && summed.approximate_note!.includes("judge on this end"), JSON.stringify(summed));
});

test("value_vs_price uses price as the denominator so overvalued and negative-equity-value cells do not diverge", () => {
  // Net debt larger than operating value produces a negative V per share; margin_of_safety is null while value_vs_price stays bounded.
  const levered = ROWS.map((row) => (row.metric_key === "long_term_debt_noncurrent" ? { ...row, value: "5000000000000" } : row));
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(levered, { price: PRICE, splits: SPLITS })] });
  const result = computeValuation(dossier, { tickers_or_issuers: ["ACME"], growth_rates: [0], exit_multiples: [10] });
  assert.equal(result.status, "ok");
  const acme = result.companies[0]!;
  assert.equal(acme.status, "ok");
  const cell = acme.sensitivity.cells[0]![0]!;
  assert.ok(!("declined" in cell));
  assert.equal(cell.margin_of_safety, null);
  assert.equal(cell.margin_of_safety_exact, null);
  assert.ok(Number(cell.value_per_share_exact) < 0);
  // (V - P) / P < -100% and finite.
  assert.ok(Number(cell.value_vs_price_exact) < -100);
  assert.match(cell.value_vs_price, /^-\d+\.\d%$/u);
});

test("an omitted share_change defaults to last fiscal year's SBC / market cap at the Call date, basis judgment (ADR 0006)", () => {
  const result = computeValuation(DOSSIER, { tickers_or_issuers: ["ACME"], growth_rates: [0.1], exit_multiples: [20] });
  assert.equal(result.status, "ok");
  const acme = result.companies[0]!;
  assert.equal(acme.status, "ok");
  // SBC = $4B, market cap = $178.40 * 24.3B = $4,335.12B -> 0.0922696488% a year.
  const expectedDilution = divideRationals(exact("4000000000"), multiplyRationals(exact("178.4"), exact("24300000000"))!)!;
  assert.equal(acme.share_change, "0.09%");
  assert.equal(acme.share_change_exact, decimalText(expectedDilution));
  assert.equal(acme.share_change_from.basis, "judgment");
  assert.ok(!("default_share_change" in acme), "the applied value is reported, not a separate suggestion");

  // A stated share_change, 0 included, is applied as stated.
  const stated = computeValuation(DOSSIER, { tickers_or_issuers: ["ACME"], growth_rates: [0.1], exit_multiples: [20], share_change: 0 });
  assert.equal(stated.status, "ok");
  const statedAcme = stated.companies[0]!;
  assert.equal(statedAcme.status, "ok");
  assert.equal(statedAcme.share_change, "0.00%");
  assert.equal(statedAcme.share_change_from.basis, "stated");
  const dilutedCell = acme.sensitivity.cells[0]![0]!;
  const undilutedCell = statedAcme.sensitivity.cells[0]![0]!;
  assert.ok(!("declined" in dilutedCell) && !("declined" in undilutedCell));
  assert.ok(Number(dilutedCell.value_per_share_exact) < Number(undilutedCell.value_per_share_exact));

  // The dossier's reverse DCF applies the same default.
  const solved = reverseDcf(acme.inputs, { required_return: "0.1" });
  assert.equal(solved.kind, "value");
  assert.deepEqual([solved.share_change.value, solved.share_change.basis], [expectedDilution, "judgment"]);
  const undiluted = reverseDcf(acme.inputs, { required_return: "0.1", share_change: "0" });
  assert.equal(undiluted.kind, "value");
  assert.equal(undiluted.share_change.basis, "stated");
  assert.equal(compareRationals(solved.required_growth, undiluted.required_growth), 1);

  // Without SBC on file the default is no share change, and it says why.
  const noSbcDossier = buildTurnDossier({ as_of: AS_OF, companies: [companyRead(ROWS.filter((row) => row.metric_key !== "stock_based_compensation"), { price: PRICE, splits: SPLITS })] });
  const noSbc = computeValuation(noSbcDossier, { tickers_or_issuers: ["ACME"], growth_rates: [0.1], exit_multiples: [20] });
  assert.equal(noSbc.status, "ok");
  const noSbcAcme = noSbc.companies[0]!;
  assert.equal(noSbcAcme.status, "ok");
  assert.equal(noSbcAcme.share_change, "0.00%");
  assert.equal(noSbcAcme.share_change_from.basis, "not_on_file");
  assert.match(noSbcAcme.share_change_from.text, /stock-based compensation/u);
});

test("the valuation tool's description states the owner's required return from REQUIRED_RETURN, never a copy (#975)", () => {
  const tool = TOOLS.find((each) => each.name === "compute_valuation")!;
  assert.ok(tool.description.includes(`Defaults: ${Number(REQUIRED_RETURN) * 100}% required return`), tool.description);
});
