import assert from "node:assert/strict";
import test from "node:test";

import { stableUuid } from "../src/chat-ids.ts";
import { buildTurnDossier, rational, type FactRow } from "../src/dossier.ts";
import { computeValuation, currentGrowthBaseRates, fcfBaseRate, impliedFcfMargin, reverseDcf } from "../src/valuation-tool.ts";
import { growthBaseRate } from "../../financial-core/src/growth-base-rates.ts";
import { addRationals, compareRationals, divideRationals, multiplyRationals, rationalFromDecimal, roundRational, type ExactRational } from "../../financial-core/src/rational.ts";
import { valuePerShare } from "../../financial-core/src/valuation-model.ts";
import { AS_OF, companyRead, LISTING, ok, PRICE_SOURCE, QUARTERS, YEARS } from "./dossier-fixtures.ts";

const exact = (text: string): ExactRational => rational(text)!;
const PRICE = ok({ value: "178.40", trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "market_bar" as const, as_filed_on: "2026-08-31", currency: "USD" });
const SPLITS = { status: "ok" as const, listing_id: LISTING, timezone: "America/New_York", checked_at: "2026-09-01T12:00:00.000Z", splits: [] };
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

test("the reverse DCF solves the growth whose value per share is the price, and sets it against the FCF base rate", () => {
  const result = computeValuation(DOSSIER, { tickers_or_issuers: ["ACME"] });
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
  const valuation = DOSSIER.companies[0]!.valuation;
  assert.equal(valuation.status, "ok");
  const solved = reverseDcf(valuation.data.inputs!, { required_return: "0.1" });
  assert.equal(solved.kind, "value");
  assert.equal(required_growth, `${(Number(roundRational(solved.required_growth, 3).coefficient) / 10).toFixed(1)}%`);
  const inputs = { call_date: "2026-08-31", listing_timezone: "America/New_York", free_cash_flow: exact("80000000000"), period_end: "2026-01-25", shares: exact("24300000000"), net_cash: exact("32000000000"), price: exact("178.4"), price_date: "2026-08-31", currency: { reporting: "USD", price: "USD" }, required_return: exact("0.1") };
  const atSolved = valuePerShare(inputs, { share_change: exact("0"), exit_multiple: solved.todays_multiple }, solved.required_growth);
  assert.equal(atSolved.kind, "value");
  assert.ok(Math.abs(Number(atSolved.text) - 178.4) < 0.05, atSolved.text);
  // The odds are the table's own count for FY2026 revenue of $200B at that growth.
  const direct = growthBaseRate(currentGrowthBaseRates()!, "fcf", exact("200000000000"), rationalFromDecimal(roundRational(solved.required_growth, 4))!);
  assert.equal(direct.kind, "value");
  assert.deepEqual(base_rate, { kind: "value", bucket: "revenue_50B_plus", n: direct.n, at_or_above: direct.at_or_above, growth: base_rate.kind === "value" ? base_rate.growth : "" });
});

test("the sensitivity matrix values each growth and exit multiple exactly, with the margin of safety against the price", () => {
  const result = computeValuation(DOSSIER, { tickers_or_issuers: ["acme"], growth_rates: [0, 0.1, "0.2"], exit_multiples: [10, 20, 25] });
  assert.equal(result.status, "ok");
  const acme = result.companies[0]!;
  assert.equal(acme.status, "ok");
  assert.deepEqual(acme.sensitivity.growth_rates, ["0.00%", "10.00%", "20.00%"]);
  assert.deepEqual(acme.sensitivity.exit_multiples, ["10.00x", "20.00x", "25.00x"]);
  // Checked independently with exact fractions: V(0, 10x) = 34.2387, V(10%, 20x) = 83.6214, V(20%, 25x) = 150.0144.
  assert.deepEqual(acme.sensitivity.cells[0]![0], { value_per_share: "$34.24", margin_of_safety: "-421.0%" });
  assert.deepEqual(acme.sensitivity.cells[1]![1], { value_per_share: "$83.62", margin_of_safety: "-113.3%" });
  assert.deepEqual(acme.sensitivity.cells[2]![2], { value_per_share: "$150.01", margin_of_safety: "-18.9%" });
  assert.deepEqual(acme.at_exit_multiples.map((row) => row.exit_multiple), ["10.00x", "20.00x", "25.00x"]);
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

test("a revenue no bucket holds declines the base rate rather than inventing one", () => {
  assert.deepEqual(fcfBaseRate(exact("0"), exact("0.1")), { kind: "declined", reason_code: "no_bucket", text: "No base-rate bucket holds this revenue." });
});

test("at the growth solved for, the value splits into its three terms, and the exit moves 25% either side of today's multiple", () => {
  const valuation = DOSSIER.companies[0]!.valuation;
  assert.ok(valuation.status === "ok");
  const solved = reverseDcf(valuation.data.inputs!, { required_return: "0.1" });
  assert.ok(solved.kind === "value");
  const inputs = { call_date: "2026-08-31", listing_timezone: "America/New_York", free_cash_flow: exact("80000000000"), period_end: "2026-01-25", shares: exact("24300000000"), net_cash: exact("32000000000"), price: exact("178.4"), price_date: "2026-08-31", currency: { reporting: "USD", price: "USD" }, required_return: exact("0.1") };
  const atSolved = valuePerShare(inputs, { share_change: exact("0"), exit_multiple: solved.todays_multiple }, solved.required_growth);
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
  const valuation = DOSSIER.companies[0]!.valuation;
  assert.ok(valuation.status === "ok");
  const solved = reverseDcf(valuation.data.inputs!, { required_return: "0.1" });
  assert.ok(solved.kind === "value" && solved.implied_fcf_margin.kind === "value");
  const median = growthBaseRate(currentGrowthBaseRates()!, "revenue", exact("200000000000"), exact("0"));
  assert.ok(median.kind === "value");
  const fifth = (value: ExactRational) => [value, value, value, value].reduce((power, next) => multiplyRationals(power, next)!, value);
  const expected = divideRationals(multiplyRationals(exact("80000000000"), fifth(addRationals(exact("1"), solved.required_growth)!))!, multiplyRationals(exact("200000000000"), fifth(addRationals(exact("1"), median.p50)!))!);
  assert.deepEqual(solved.implied_fcf_margin, { kind: "value", margin: expected, revenue_growth: median.p50, bucket: "revenue_50B_plus", n: median.n });
  // 40% today, grown by (1 + g) / (1 + m) a year for five years.
  assert.equal(roundRational(multiplyRationals(expected!, exact("100"))!, 2).coefficient, 4935n);
});

test("the implied margin declines without a table, without a bucket, or on a thin one, and says why", () => {
  const table = currentGrowthBaseRates()!;
  const thin = { ...table, buckets: table.buckets.map((bucket) => ({ ...bucket, metrics: { ...bucket.metrics, revenue: { ...bucket.metrics.revenue, points: bucket.metrics.revenue.points.slice(0, 99) } } })) };
  assert.deepEqual(
    [impliedFcfMargin(exact("80"), exact("200000000000"), exact("0.05"), null), impliedFcfMargin(exact("80"), exact("0"), exact("0.05")), impliedFcfMargin(exact("80"), exact("200000000000"), exact("0.05"), thin)],
    [
      { kind: "declined", reason_code: "no_table", text: "The base-rate table could not be read." },
      { kind: "declined", reason_code: "no_bucket", text: "No base-rate bucket holds this revenue." },
      { kind: "declined", reason_code: "thin_bucket", text: "Too few five-year revenue windows at this revenue scale (99) for a median." },
    ],
  );
});

test("an exit multiple 25% above today's that leaves the solve's domain declines with its outcome, and the other side still solves", () => {
  // Net cash is 95 of the 100 price, so at 1.25x today's multiple even -50% a year values above the price.
  const inputs = { call_date: "2026-08-31", listing_timezone: "America/New_York", free_cash_flow: "6000000000", fcf_period_end: "2026-01-25", revenue: "20000000000", shares: "1000000000", net_cash: "95000000000", price: "100", price_date: "2026-08-31", currency: "USD", reporting_currency: "USD" };
  const solved = reverseDcf(inputs, { required_return: "0.1" });
  assert.ok(solved.kind === "value");
  assert.deepEqual(solved.exit_sensitivity.map((moved) => [moved.scale, moved.kind, moved.kind === "declined" ? [moved.outcome, moved.reason_code, moved.text] : null]), [
    ["0.75", "value", null],
    ["1.25", "declined", ["below_domain", null, "The price requires free cash flow per share to shrink faster than 50% a year."]],
  ]);
});
