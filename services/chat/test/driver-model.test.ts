import assert from "node:assert/strict";
import test from "node:test";

import { buildTurnDossier } from "../src/dossier.ts";
import {
  computeDriverModel,
  computeRiskRewardSkew,
  DRIVER_MODEL_VERSION,
  runDriverModelTool,
  tagDriverModel,
} from "../src/driver-model.ts";
import { AS_OF, companyRead, ok, PRICE_SOURCE, QUARTERS, YEARS } from "./dossier-fixtures.ts";

test("operating_drivers: 5-year exact-rational projection with flat margins, zero dilution, and EV/EBITDA exit", () => {
  // Base revenue = 100, growth = 10% every year for 5 years.
  // Year 1..5 revenue: 110, 121, 133.1, 146.41, 161.051
  // Flat op margin = 20% -> EBIT = 0.2 * rev
  // D&A = 5% rev, CapEx = 5% rev (so D&A - CapEx = 0), cash tax = 25% -> NOPAT = 0.15 * rev = FCF
  // SBC = 2% rev -> FCF-less-SBC = 0.13 * rev
  // EBITDA = (0.20 + 0.05) * rev = 0.25 * rev; Year-5 EBITDA = 0.25 * 161.051 = 40.26275
  // Exit at 10x EV/EBITDA -> Terminal EV = 402.6275
  // Hurdle rate = 10%:
  //   Each year's PV(FCF_t) = 0.15 * 100 * (1.1^t) / (1.1^t) = 15 exactly!
  //   Sum of 5 years PV(FCF) = 75 exactly!
  //   PV(Exit) = 402.6275 / 1.1^5 = 0.25 * 100 * 10 = 250 exactly!
  //   Net cash = 25, shares = 10, current price = 28 -> Implied equity = 75 + 250 + 25 = 350 -> Value/share = $35.00
  //   Price gap = (35 - 28) / 28 = +25.00%
  const result = computeDriverModel({
    mode: "operating_drivers",
    company: "ACME",
    horizon_years: 5,
    base_revenue: "100",
    revenue_growth: "0.10",
    target_operating_margin: "0.20",
    operating_margin_fade: "flat",
    da_pct_revenue: "0.05",
    capex_pct_revenue: "0.05",
    cash_tax_rate: "0.25",
    sbc_pct_revenue: "0.02",
    annual_share_dilution: "0",
    hurdle_rate: "0.10",
    exit_metric: "ev_to_ebitda",
    exit_multiple: "10",
    shares: "10",
    net_cash: "25",
    current_price: "28",
    currency: "USD",
  });

  assert.equal(result.status, "ok");
  assert.equal(result.model_version, DRIVER_MODEL_VERSION);
  assert.equal(result.mode, "operating_drivers");
  assert.equal(result.years.length, 5);

  // ADR 0005: explicit separation of reported_fact vs analyst_assumption vs deterministic_result
  assert.ok(result.inputs.reported_facts.every((item) => item.kind === "reported_fact"));
  assert.ok(result.inputs.analyst_assumptions.every((item) => item.kind === "analyst_assumption"));
  assert.equal(result.value_per_share.kind, "deterministic_result");
  assert.equal(result.price_gap.kind, "deterministic_result");

  // Exact Year-1 and Year-5 checks
  assert.equal(result.years[0]!.revenue.numeric_value, "110");
  assert.equal(result.years[0]!.ebit.numeric_value, "22");
  assert.equal(result.years[0]!.ebitda.numeric_value, "27.5");
  assert.equal(result.years[0]!.fcf.numeric_value, "16.5");
  assert.equal(result.years[0]!.fcf_less_sbc.numeric_value, "14.3");

  assert.equal(result.years[4]!.revenue.numeric_value, "161.051");
  assert.equal(result.years[4]!.ebitda.numeric_value, "40.26275");
  assert.equal(result.terminal_ev.numeric_value, "402.6275");
  assert.equal(result.pv_cash_flows.numeric_value, "75");
  assert.equal(result.pv_exit_value.numeric_value, "250");
  assert.equal(result.net_cash_bridge.numeric_value, "25");
  assert.equal(result.net_cash_bridge.kind, "reported_fact");
  assert.equal(result.implied_equity_value.numeric_value, "350");
  assert.equal(result.value_per_share.numeric_value, "35");
  assert.equal(result.value_per_share.value_text, "$35.00");
  assert.equal(result.price_gap.numeric_value, "25");
  assert.equal(result.price_gap.value_text, "25.00%");

  // Implied IRR at P = 28 should be strictly above 10% (since V(10%) = 35 > 28)
  assert.equal(result.implied_irr.status, "ok");
  assert.equal(result.implied_irr.irr.kind, "deterministic_result");
  const irrNum = Number(result.implied_irr.irr.numeric_value);
  assert.ok(irrNum > 15 && irrNum < 17, `expected IRR around 16%, got ${irrNum}`);

  // When P = V(10%) = 35, Implied IRR must solve back to 10.00% within 0.01%
  const atFair = computeDriverModel({
    mode: "operating_drivers",
    horizon_years: 5,
    base_revenue: "100",
    revenue_growth: "0.10",
    target_operating_margin: "0.20",
    operating_margin_fade: "flat",
    da_pct_revenue: "0.05",
    capex_pct_revenue: "0.05",
    cash_tax_rate: "0.25",
    hurdle_rate: "0.10",
    exit_metric: "ev_to_ebitda",
    exit_multiple: "10",
    shares: "10",
    net_cash: "25",
    current_price: "35",
  });
  assert.equal(atFair.status, "ok");
  assert.equal(atFair.mode, "operating_drivers");
  assert.equal(atFair.price_gap.numeric_value, "0");
  assert.equal(atFair.implied_irr.status, "ok");
  assert.ok(Math.abs(Number(atFair.implied_irr.irr.numeric_value) - 10) <= 0.01);
});

test("operating_drivers: 3-year per-year growth path, linear margin fade, share dilution, and all exit metrics", () => {
  const result = computeDriverModel({
    mode: "operating_drivers",
    horizon_years: 3,
    base_revenue: "1000",
    base_operating_margin: "0.10",
    revenue_growth: ["0.20", "0.15", "0.10"],
    target_operating_margin: "0.25",
    operating_margin_fade: "linear",
    da_pct_revenue: "0.04",
    capex_pct_revenue: "0.06",
    cash_tax_rate: "0.20",
    annual_share_dilution: "0.02",
    hurdle_rate: "0.10",
    exit_metric: "ev_to_ebit",
    exit_multiple: "15",
    shares: "100",
    net_cash: "-200",
    current_price: "35",
  });

  assert.equal(result.status, "ok");
  assert.equal(result.mode, "operating_drivers");
  assert.equal(result.years.length, 3);
  // Linear fade from 10% to 25% over 3 years: 15%, 20%, 25%
  assert.equal(result.years[0]!.operating_margin.numeric_value, "15");
  assert.equal(result.years[1]!.operating_margin.numeric_value, "20");
  assert.equal(result.years[2]!.operating_margin.numeric_value, "25");
  // Revenue: 1200, 1380, 1518
  assert.equal(result.years[0]!.revenue.numeric_value, "1200");
  assert.equal(result.years[1]!.revenue.numeric_value, "1380");
  assert.equal(result.years[2]!.revenue.numeric_value, "1518");
  // Year 3 EBIT = 1518 * 0.25 = 379.5 -> Terminal EV = 379.5 * 15 = 5692.5
  assert.equal(result.years[2]!.ebit.numeric_value, "379.5");
  assert.equal(result.terminal_ev.numeric_value, "5692.5");
  // Share dilution compounds: 100 * 1.02^3 = 106.1208
  assert.equal(result.years[2]!.shares.numeric_value, "106.1208");

  // Also test ev_to_fcf and pe exit metrics
  for (const exit_metric of ["ev_to_fcf", "pe"] as const) {
    const out = computeDriverModel({
      mode: "operating_drivers",
      horizon_years: 3,
      base_revenue: "1000",
      revenue_growth: "0.10",
      target_operating_margin: "0.20",
      operating_margin_fade: "flat",
      da_pct_revenue: "0.05",
      capex_pct_revenue: "0.05",
      cash_tax_rate: "0.20",
      hurdle_rate: "0.10",
      exit_metric,
      exit_multiple: "18",
      shares: "100",
      net_cash: "0",
      current_price: "25",
    });
    assert.equal(out.status, "ok");
    assert.equal(out.mode, "operating_drivers");
    assert.equal(out.exit_metric, exit_metric);
    assert.ok(Number(out.value_per_share.numeric_value) > 0);
  }
});

test("operating_drivers: declines invalid inputs and double-counting SBC with dilution", () => {
  const wrongLength = computeDriverModel({
    mode: "operating_drivers",
    horizon_years: 5,
    base_revenue: "100",
    revenue_growth: ["0.1", "0.1"],
    target_operating_margin: "0.2",
    da_pct_revenue: "0.05",
    capex_pct_revenue: "0.05",
    cash_tax_rate: "0.2",
    hurdle_rate: "0.1",
    exit_metric: "ev_to_ebitda",
    exit_multiple: "10",
    shares: "10",
    net_cash: "0",
    current_price: "10",
  });
  assert.equal(wrongLength.status, "invalid_arguments");

  const doubleCount = computeDriverModel({
    mode: "operating_drivers",
    horizon_years: 3,
    base_revenue: "100",
    revenue_growth: "0.1",
    target_operating_margin: "0.2",
    da_pct_revenue: "0.05",
    capex_pct_revenue: "0.05",
    cash_tax_rate: "0.2",
    sbc_pct_revenue: "0.03",
    annual_share_dilution: "0.02",
    deduct_sbc_from_fcf: true,
    hurdle_rate: "0.1",
    exit_metric: "ev_to_fcf",
    exit_multiple: "15",
    shares: "10",
    net_cash: "0",
    current_price: "10",
  });
  assert.equal(doubleCount.status, "invalid_arguments");

  const nonPositiveExit = computeDriverModel({
    mode: "operating_drivers",
    horizon_years: 3,
    base_revenue: "100",
    revenue_growth: "0.05",
    target_operating_margin: "-0.10",
    operating_margin_fade: "flat",
    da_pct_revenue: "0.02",
    capex_pct_revenue: "0.02",
    cash_tax_rate: "0.20",
    hurdle_rate: "0.10",
    exit_metric: "ev_to_ebit",
    exit_multiple: "12",
    shares: "10",
    net_cash: "0",
    current_price: "10",
  });
  assert.equal(nonPositiveExit.status, "declined");
  assert.equal(nonPositiveExit.reason_code, "non_positive_exit_metric");
});

test("sotp: sum-of-the-parts across mixed revenue/ebit/ebitda segments with corporate overhead and net cash bridge", () => {
  const result = computeDriverModel({
    mode: "sotp",
    company: "CONGLOM",
    segments: [
      { name: "Cloud", revenue: "50000000000", operating_income: "20000000000", metric: "ebit", exit_multiple: "20" }, // 400B
      { name: "Ads", revenue: "80000000000", ebitda: "35000000000", metric: "ebitda", exit_multiple: "10" }, // 350B
      { name: "AI Labs", revenue: "5000000000", metric: "revenue", exit_multiple: "10" }, // 50B
    ],
    corporate_overhead: "5000000000",
    corporate_overhead_multiple: "10", // 50B deduction
    shares: "10000000000",
    net_cash: "50000000000", // +50B
    current_price: "64",
    currency: "USD",
  });

  // Gross EV = 400 + 350 + 50 = 800B
  // Net EV = 800 - 50 = 750B
  // Implied Equity = 750 + 50 = 800B
  // Value/share = 800B / 10B = $80.00
  // Price gap = (80 - 64) / 64 = +25.00%
  assert.equal(result.status, "ok");
  assert.equal(result.mode, "sotp");
  assert.equal(result.segments.length, 3);
  assert.equal(result.segments[0]!.implied_ev.numeric_value, "400000000000");
  assert.equal(result.segments[0]!.share_of_gross_ev?.numeric_value, "50");
  assert.equal(result.gross_ev.numeric_value, "800000000000");
  assert.equal(result.corporate_overhead_deduction.numeric_value, "50000000000");
  assert.equal(result.net_ev.numeric_value, "750000000000");
  assert.equal(result.implied_equity_value.numeric_value, "800000000000");
  assert.equal(result.value_per_share.numeric_value, "80");
  assert.equal(result.value_per_share.value_text, "$80.00");
  assert.equal(result.price_gap.numeric_value, "25");
  assert.equal(result.price_gap.value_text, "25.00%");
});

test("normalized_midcycle: values cyclicals or negative-FCF issuers from normalized revenue, margin, and target multiple", () => {
  // Normalized revenue = 10B, mid-cycle EBITDA margin = 20% -> 2B EBITDA
  // Target EV/EBITDA = 8x -> EV = 16B; net debt = -4B -> Equity = 12B
  // Shares = 400M -> Value/share = $30.00; Current price = $20.00 -> Price gap = +50.00%
  const result = computeDriverModel({
    mode: "normalized_midcycle",
    company: "CYCLICAL",
    normalized_revenue: "10000000000",
    margin_metric: "ebitda_margin",
    midcycle_margin: "0.20",
    target_multiple: "8",
    shares: "400000000",
    net_cash: "-4000000000",
    current_price: "20",
    currency: "USD",
  });

  assert.equal(result.status, "ok");
  assert.equal(result.mode, "normalized_midcycle");
  assert.equal(result.normalized_earnings.numeric_value, "2000000000");
  assert.equal(result.implied_ev.numeric_value, "16000000000");
  assert.equal(result.implied_equity_value.numeric_value, "12000000000");
  assert.equal(result.value_per_share.numeric_value, "30");
  assert.equal(result.value_per_share.value_text, "$30.00");
  assert.equal(result.price_gap.numeric_value, "50");
  assert.equal(result.price_gap.value_text, "50.00%");
});

test("computeRiskRewardSkew: computes exact upside/downside and skew ratio across bracketed, all-above, all-below, and inverted cases", () => {
  const bracketed = computeRiskRewardSkew({ bull: "160", base: "125", bear: "80", current_price: "100" });
  assert.equal(bracketed.status, "ok");
  assert.equal(bracketed.classification, "bracketed");
  assert.equal(bracketed.bull_vs_price.numeric_value, "60");
  assert.equal(bracketed.base_vs_price.numeric_value, "25");
  assert.equal(bracketed.bear_vs_price.numeric_value, "-20");
  // (160 - 100) / (100 - 80) = 60 / 20 = 3.00x
  assert.equal(bracketed.skew_ratio?.numeric_value, "3");
  assert.equal(bracketed.skew_ratio?.value_text, "3.00x");
  assert.equal(bracketed.skew_ratio?.kind, "deterministic_result");

  const above = computeRiskRewardSkew({ bull: "160", base: "130", bear: "105", current_price: "100" });
  assert.equal(above.status, "ok");
  assert.equal(above.classification, "all_above_price");
  assert.equal(above.skew_ratio, null);

  const below = computeRiskRewardSkew({ bull: "95", base: "80", bear: "60", current_price: "100" });
  assert.equal(below.status, "ok");
  assert.equal(below.classification, "all_below_price");
  assert.equal(below.skew_ratio, null);

  const inverted = computeRiskRewardSkew({ bull: "90", base: "110", bear: "120", current_price: "100" });
  assert.equal(inverted.status, "ok");
  assert.equal(inverted.classification, "inverted");
  assert.equal(inverted.skew_ratio, null);
});

test("runDriverModelTool + tagDriverModel: pulls reported facts from a TurnDossier and registers sealable [D#] entries", () => {
  const dossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [
      companyRead([...QUARTERS, ...YEARS], {
        price: ok({ value: "100", trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "price_observation", as_filed_on: null, currency: "USD" }),
        splits: { status: "ok", listing_id: "00000000-0000-4000-8000-000000000001", timezone: "America/New_York", checked_at: AS_OF, splits: [] },
      }),
    ],
  });

  const computed = runDriverModelTool(dossier, {
    company: "ACME",
    mode: "operating_drivers",
    horizon_years: 3,
    revenue_growth: "0.15",
    target_operating_margin: "0.55",
    da_pct_revenue: "0.03",
    capex_pct_revenue: "0.05",
    cash_tax_rate: "0.15",
    hurdle_rate: "0.10",
    exit_metric: "ev_to_ebit",
    exit_multiple: "20",
  });

  assert.equal(computed.status, "ok");
  assert.equal(computed.result.mode, "operating_drivers");
  const tagged = tagDriverModel(dossier, computed);
  const vpsTag = tagged.result.value_per_share_tag;
  assert.match(vpsTag!, /^D\d+$/u);
  const entry = tagged.dossier.entries.get(vpsTag!);
  assert.ok(entry && entry.kind === "derived");
  assert.match(entry.formula, /deterministic_result/u);
  assert.match(entry.formula, /analyst_assumption/u);
  assert.ok(entry.source_ids.includes(PRICE_SOURCE), "carries underlying dossier provenance for sealing");
});
