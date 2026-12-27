import assert from "node:assert/strict";
import test from "node:test";

import { stableUuid } from "../src/chat-ids.ts";
import { resolveDossierCitations } from "../src/citation-resolver.ts";
import { buildTurnDossier, type CompanyRead, type FactRow, type SegmentFactRow } from "../src/dossier.ts";
import {
  computeDriverModel,
  computeRiskRewardSkew,
  DRIVER_MODEL_VERSION,
  runDriverModelTool,
  tagDriverModel,
  type DossierDriverModelRequest,
  type DriverValue,
  type Given,
} from "../src/driver-model.ts";
import { buildPeerCompSheet } from "../src/peer-comp-sheet.ts";
import { AS_OF, companyRead, fact, ok, PRICE_SOURCE, quarter, year } from "./dossier-fixtures.ts";

const filed = (value: string): Given => ({ value, kind: "reported_fact" });
const observed = (value: string): Given => ({ value, kind: "market_observation" });
const assumed = (value: string): Given => ({ value, kind: "analyst_assumption", basis: "peer range in the test" });

test("operating_drivers: 5-year exact-rational projection with flat margins, zero dilution, and EV/EBITDA exit", () => {
  // Base revenue = 100, growth = 10% every year for 5 years.
  // Year 1..5 revenue: 110, 121, 133.1, 146.41, 161.051
  // Flat op margin = 20% -> EBIT = 0.2 * rev
  // D&A = 5% rev, CapEx = 5% rev (so D&A - CapEx = 0), cash tax = 25% -> NOPAT = 0.15 * rev = FCF
  // SBC = 2% rev -> FCF-less-SBC = 0.13 * rev
  // EBITDA = (0.20 + 0.05) * rev = 0.25 * rev; Year-5 EBITDA = 0.25 * 161.051 = 40.26275
  // Exit at 10x EV/EBITDA -> Terminal EV = 402.6275
  // Required return (the owner's) = 10%:
  //   Each year's PV(FCF_t) = 0.15 * 100 * (1.1^t) / (1.1^t) = 15 exactly!
  //   Sum of 5 years PV(FCF) = 75 exactly!
  //   PV(Exit) = 402.6275 / 1.1^5 = 0.25 * 100 * 10 = 250 exactly!
  //   Net cash = 25, shares = 10, current price = 28 -> Implied equity = 75 + 250 + 25 = 350 -> Value/share = $35.00
  //   Price gap = (35 - 28) / 28 = +25.00%
  const result = computeDriverModel({
    mode: "operating_drivers",
    company: "ACME",
    horizon_years: 5,
    base_revenue: filed("100"),
    revenue_growth: "0.10",
    target_operating_margin: "0.20",
    operating_margin_fade: "flat",
    da_pct_revenue: "0.05",
    capex_pct_revenue: "0.05",
    cash_tax_rate: "0.25",
    sbc_pct_revenue: "0.02",
    annual_share_dilution: "0",
    exit_metric: "ev_to_ebitda",
    exit_multiple: assumed("10"),
    shares: filed("10"),
    net_cash: filed("25"),
    current_price: observed("28"),
    currency: "USD",
  });

  assert.equal(result.status, "ok");
  assert.equal(result.model_version, DRIVER_MODEL_VERSION);
  assert.equal(result.mode, "operating_drivers");
  assert.equal(result.years.length, 5);

  // ADR 0005/0007: every input carries its kind; the required return is the owner's, never the agent's.
  const input = (label: string) => result.inputs.find((item) => item.label === label)!;
  assert.deepEqual([input("Base revenue").kind, input("Shares").kind, input("Current share price").kind], ["reported_fact", "reported_fact", "market_observation"]);
  assert.deepEqual(input("Required return"), { kind: "owner_policy", label: "Required return", value_text: "10.00%", numeric_value: "10", unit: "percent", basis: "the owner's fixed setting (ADR 0006)" });
  assert.equal(input("Annual revenue growth").kind, "analyst_assumption");
  assert.equal(input("Annual revenue growth").basis, "judgment");
  assert.equal(input("Exit multiple (ev_to_ebitda)").basis, "peer range in the test");
  assert.equal(result.years[0]!.fcf.label, "Year-1 FCF (NOPAT + D&A − capex; excludes working-capital change)");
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
    base_revenue: filed("100"),
    revenue_growth: "0.10",
    target_operating_margin: "0.20",
    operating_margin_fade: "flat",
    da_pct_revenue: "0.05",
    capex_pct_revenue: "0.05",
    cash_tax_rate: "0.25",
    exit_metric: "ev_to_ebitda",
    exit_multiple: assumed("10"),
    shares: filed("10"),
    net_cash: filed("25"),
    current_price: observed("35"),
  });
  assert.equal(atFair.status, "ok");
  assert.equal(atFair.mode, "operating_drivers");
  assert.equal(atFair.price_gap.numeric_value, "0");
  assert.equal(atFair.implied_irr.status, "ok");
  assert.ok(Math.abs(Number(atFair.implied_irr.irr.numeric_value) - 10) <= 0.01);
});

test("operating_drivers: a path with a negative year's cash flow declines its IRR, since value need not fall as the rate rises", () => {
  // Capex at 30% of revenue: FCF = 15% + 5% - 30% = -10% of revenue each year, while the EBITDA exit stays positive.
  const burning = computeDriverModel({
    mode: "operating_drivers",
    horizon_years: 5,
    base_revenue: filed("100"),
    revenue_growth: "0.10",
    target_operating_margin: "0.20",
    operating_margin_fade: "flat",
    da_pct_revenue: "0.05",
    capex_pct_revenue: "0.30",
    cash_tax_rate: "0.25",
    exit_metric: "ev_to_ebitda",
    exit_multiple: assumed("10"),
    shares: filed("10"),
    net_cash: filed("25"),
    current_price: observed("20"),
  });
  assert.equal(burning.status, "ok");
  if (burning.status !== "ok" || burning.mode !== "operating_drivers") return;
  assert.ok(Number(burning.years[0]!.fcf.numeric_value) < 0);
  assert.equal(burning.implied_irr.status, "declined");
  assert.equal(burning.implied_irr.status === "declined" ? burning.implied_irr.reason_code : null, "non_monotonic");
});

test("operating_drivers: 3-year per-year growth path, linear margin fade, share dilution, and the FCF exit", () => {
  const result = computeDriverModel({
    mode: "operating_drivers",
    horizon_years: 3,
    base_revenue: filed("1000"),
    base_operating_margin: filed("0.10"),
    revenue_growth: ["0.20", "0.15", "0.10"],
    target_operating_margin: "0.25",
    operating_margin_fade: "linear",
    da_pct_revenue: "0.04",
    capex_pct_revenue: "0.06",
    cash_tax_rate: "0.20",
    annual_share_dilution: "0.02",
    exit_metric: "ev_to_ebit",
    exit_multiple: assumed("15"),
    shares: filed("100"),
    net_cash: filed("-200"),
    current_price: observed("35"),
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

  // Also test the ev_to_fcf exit metric
  for (const exit_metric of ["ev_to_fcf"] as const) {
    const out = computeDriverModel({
      mode: "operating_drivers",
      horizon_years: 3,
      base_revenue: filed("1000"),
      revenue_growth: "0.10",
      target_operating_margin: "0.20",
      operating_margin_fade: "flat",
      da_pct_revenue: "0.05",
      capex_pct_revenue: "0.05",
      cash_tax_rate: "0.20",
      exit_metric,
      exit_multiple: assumed("18"),
      shares: filed("100"),
      net_cash: filed("0"),
      current_price: observed("25"),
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
    base_revenue: filed("100"),
    revenue_growth: ["0.1", "0.1"],
    target_operating_margin: "0.2",
    da_pct_revenue: "0.05",
    capex_pct_revenue: "0.05",
    cash_tax_rate: "0.2",
    exit_metric: "ev_to_ebitda",
    exit_multiple: assumed("10"),
    shares: filed("10"),
    net_cash: filed("0"),
    current_price: observed("10"),
  });
  assert.equal(wrongLength.status, "invalid_arguments");

  const doubleCount = computeDriverModel({
    mode: "operating_drivers",
    horizon_years: 3,
    base_revenue: filed("100"),
    revenue_growth: "0.1",
    target_operating_margin: "0.2",
    da_pct_revenue: "0.05",
    capex_pct_revenue: "0.05",
    cash_tax_rate: "0.2",
    sbc_pct_revenue: "0.03",
    annual_share_dilution: "0.02",
    deduct_sbc_from_fcf: true,
    exit_metric: "ev_to_fcf",
    exit_multiple: assumed("15"),
    shares: filed("10"),
    net_cash: filed("0"),
    current_price: observed("10"),
  });
  assert.equal(doubleCount.status, "invalid_arguments");

  const nonPositiveExit = computeDriverModel({
    mode: "operating_drivers",
    horizon_years: 3,
    base_revenue: filed("100"),
    revenue_growth: "0.05",
    target_operating_margin: "-0.10",
    operating_margin_fade: "flat",
    da_pct_revenue: "0.02",
    capex_pct_revenue: "0.02",
    cash_tax_rate: "0.20",
    exit_metric: "ev_to_ebit",
    exit_multiple: assumed("12"),
    shares: filed("10"),
    net_cash: filed("0"),
    current_price: observed("10"),
  });
  assert.equal(nonPositiveExit.status, "declined");
  assert.equal(nonPositiveExit.reason_code, "non_positive_exit_metric");
});

test("sotp: sum-of-the-parts across revenue and ebit segments with corporate overhead and net cash bridge", () => {
  const result = computeDriverModel({
    mode: "sotp",
    company: "CONGLOM",
    segments: [
      { name: "Cloud", metric: "ebit", base: filed("20000000000"), exit_multiple: assumed("20") }, // 400B
      { name: "Ads", metric: "ebit", base: filed("35000000000"), exit_multiple: assumed("10") }, // 350B
      { name: "AI Labs", metric: "revenue", base: filed("5000000000"), exit_multiple: assumed("10") }, // 50B
    ],
    corporate_overhead: "5000000000",
    corporate_overhead_multiple: assumed("10"), // 50B deduction
    shares: filed("10000000000"),
    net_cash: filed("50000000000"), // +50B
    current_price: observed("64"),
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
    target_multiple: assumed("8"),
    shares: filed("400000000"),
    net_cash: filed("-4000000000"),
    current_price: observed("20"),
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

// Three companies, as the peer comp sheet tests build them. ALPHA (the subject): EV 900B; BETA:
// EV/FCF 25x, EV/LTM revenue 10x, EV/EBIT 20x, EV/EBITDA 16.67x; GAMMA: EV/FCF 20x, EV/revenue 4x,
// EV/EBIT 25x, no D&A so no EV/EBITDA.
// `currency` is the filings' currency and `priceCurrency` the price's, both USD unless given.
type IssuerFigures = Readonly<{ fyEnd: string; revenue: string; operatingIncome: string; da?: string; ocf: string; capex?: string; shares: string; cash: string; debt: string; price: string; currency?: string; priceCurrency?: string }>;
function issuer(ticker: string, o: IssuerFigures, segments: ReadonlyArray<SegmentFactRow> = [], more: Partial<CompanyRead> = {}, extra: ReadonlyArray<FactRow> = []): CompanyRead {
  const listingId = stableUuid(`driver-test:listing:${ticker}`);
  const rows: FactRow[] = [
    ...year(o.fyEnd, 2026, {
      revenue: o.revenue, operating_income: o.operatingIncome, ...(o.da ? { depreciation_and_amortization: o.da } : {}),
      net_income: o.operatingIncome, net_income_consolidated: o.operatingIncome, operating_cash_flow: o.ocf, ...(o.capex ? { capex: o.capex } : {}),
      weighted_average_diluted_shares: o.shares, income_tax_expense: "0", pretax_income: o.operatingIncome,
    }),
    fact("cash_and_equivalents", "point", o.fyEnd, o.cash, { fiscal_year: 2026, fiscal_period: "FY" }),
    fact("total_debt", "point", o.fyEnd, o.debt, { fiscal_year: 2026, fiscal_period: "FY" }),
    fact("shares_outstanding", "point", "2026-07-01", o.shares, { fiscal_year: 2026, fiscal_period: "Q2", reported_at: "2026-07-15T00:00:00.000Z" }),
    ...extra,
  ].map((row) => ({ ...row, ...(o.currency && row.currency !== null ? { currency: o.currency } : {}), fact_id: stableUuid(`driver-test:fact:${ticker}:${row.metric_key}:${row.period_kind}:${row.period_end}`), source_id: stableUuid(`driver-test:source:${ticker}`) }));
  return companyRead(rows, {
    issuer_id: stableUuid(`driver-test:${ticker}`),
    company: ticker,
    profile: ok({ ticker, legal_name: `${ticker} Corp`, cik: "00001", sector: "Technology", industry: "Semiconductors", listing_id: listingId, exchange: "XNAS", listing_timezone: "America/New_York" }),
    price: ok({ value: o.price, trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "price_observation", as_filed_on: null, currency: o.priceCurrency ?? "USD" }),
    splits: { status: "ok", listing_id: listingId, timezone: "America/New_York", checked_at: AS_OF, splits: [] },
    ...(segments.length > 0 ? { segments: ok(segments) } : {}),
    ...more,
  });
}

const segmentRow = (name: string, kind: FactRow["period_kind"], end: string, value: string): SegmentFactRow =>
  ({ ...fact("revenue", kind, end, value, { fiscal_year: 2026, fiscal_period: kind === "fiscal_y" ? "FY" : "Q4" }), fact_id: stableUuid(`driver-test:segment:${name}:${kind}`), segment_name: name });

const ALPHA = { fyEnd: "2026-06-30", revenue: "100000000000", operatingIncome: "40000000000", da: "10000000000", ocf: "40000000000", capex: "10000000000", shares: "10000000000", cash: "100000000000", debt: "0", price: "100" };
const alphaRead = (segments: ReadonlyArray<SegmentFactRow> = []) => issuer("ALPHA", ALPHA, segments);

// The peers' fiscal years end within 45 days of ALPHA's 2026-06-30, so the sheet calendarizes them with it.
const BETA = { fyEnd: "2026-07-26", revenue: "50000000000", operatingIncome: "25000000000", da: "5000000000", ocf: "25000000000", capex: "5000000000", shares: "5000000000", cash: "50000000000", debt: "50000000000", price: "100" };
const GAMMA = { fyEnd: "2026-06-30", revenue: "200000000000", operatingIncome: "32000000000", ocf: "50000000000", capex: "10000000000", shares: "20000000000", cash: "0", debt: "200000000000", price: "30" };

function peerDossier(alphaSegments: ReadonlyArray<SegmentFactRow> = []) {
  return buildTurnDossier({
    as_of: AS_OF,
    companies: [
      alphaRead(alphaSegments),
      issuer("BETA", BETA),
      issuer("GAMMA", GAMMA),
    ],
  });
}

const drivers = (overrides: Partial<Extract<DossierDriverModelRequest, { mode: "operating_drivers" }>> = {}): DossierDriverModelRequest => ({
  company: "ALPHA", mode: "operating_drivers", horizon_years: 3, revenue_growth: "0.10", target_operating_margin: "0.40",
  da_pct_revenue: "0.10", capex_pct_revenue: "0.10", cash_tax_rate: "0.15", exit_metric: "ev_to_ebit", exit_multiple: "22", ...overrides,
});
const alphaFactIds = () => new Set((alphaRead().facts as { data: ReadonlyArray<FactRow> }).data.map((row) => row.fact_id));
const declineOf = (run: unknown) => run as { status: string; reason_code: string; text: string };

test("runDriverModelTool: binds only the dossier figures it used, and anchors the exit multiple to the peer range", () => {
  const dossier = peerDossier();
  const run = runDriverModelTool(dossier, drivers());
  assert.equal(run.status, "ok", JSON.stringify(run));
  const input = (label: string) => run.result.inputs.find((item) => item.label === label)!;
  assert.equal(input("Current share price").kind, "market_observation");
  assert.equal(input("Base revenue").kind, "reported_fact");
  assert.equal(input("Required return").kind, "owner_policy");
  assert.equal(input("Exit multiple (ev_to_ebit)").kind, "analyst_assumption");
  assert.equal(input("Exit multiple (ev_to_ebit)").basis, "anchored to the peer EV / LTM EBIT 20.00x (BETA) to 25.00x (GAMMA) across 2 peers");
  assert.equal(run.anchors.length, 1);
  assert.deepEqual([run.anchors[0]!.low.company, run.anchors[0]!.high.company], ["BETA", "GAMMA"]);

  // Its figures rest on ALPHA's filings alone; the peers' figures back the anchor, not the value.
  const tagged = tagDriverModel(dossier, run);
  const gap = tagged.dossier.entries.get(tagged.result.price_gap_tag!);
  assert.ok(gap?.kind === "derived");
  const alpha = alphaFactIds();
  assert.ok(gap.operand_fact_ids.length > 0);
  assert.ok(gap.operand_fact_ids.every((id) => alpha.has(id)), "no peer fact backs ALPHA's value");
  assert.ok(gap.operand_fact_ids.includes(stableUuid("driver-test:fact:ALPHA:revenue:fiscal_y:2026-06-30")));
  const vps = tagged.dossier.entries.get(tagged.result.value_per_share_tag!);
  assert.ok(vps?.kind === "derived");
  assert.deepEqual(vps.operand_fact_ids, gap.operand_fact_ids, "the price adds a source, no fact");
  assert.match(vps.formula, /^driver_model\.v1 \[deterministic_result from analyst_assumption\]/u);
  const anchors = tagged.result.anchors as unknown as Array<{ low: object; low_tag: string; high_tag: string }>;
  assert.deepEqual(Object.keys(anchors[0]!.low), ["company", "value_text", "period"], "the model reads what it cites, not the provenance");
  assert.equal(tagged.dossier.entries.get(anchors[0]!.low_tag)?.company, "BETA");
  assert.equal(tagged.dossier.entries.get(anchors[0]!.high_tag)?.company, "GAMMA");
  const high = tagged.dossier.entries.get(anchors[0]!.high_tag);
  assert.ok(high?.kind === "derived" || high?.kind === "fact");
  assert.equal(high.value_text, "25.00x");
});

test("runDriverModelTool: anchors only to peers the sheet calendarizes with the subject, as its statistics do", () => {
  // GAMMA's latest figures end six months before ALPHA's: the sheet leaves it out of its statistics, so it anchors nothing.
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [alphaRead(), issuer("BETA", BETA), issuer("GAMMA", { ...GAMMA, fyEnd: "2025-12-31" })] });
  const run = runDriverModelTool(dossier, drivers());
  assert.equal(run.status, "declined", JSON.stringify(run));
  assert.equal((run as { reason_code: string }).reason_code, "no_peer_anchor");
  assert.match((run as { text: string }).text, /GAMMA ends 2025-12-31, more than 45 days from 2026-06-30/u);
});

test("runDriverModelTool: anchors when the quarters on file stop before a later fiscal year, as between a 10-K and the next 10-Q", () => {
  // Quarters only through Q3 (2025-09-30) beside a fiscal year ending 2025-12-31: the multiples are the fiscal year's, and so
  // is the sheet's latest twelve months.
  const throughQ3 = (revenue: string): FactRow[] => [
    ...year("2024-12-31", 2025, { revenue }),
    ...["03-31", "06-30", "09-30"].flatMap((day, index) => [
      ...quarter(`2025-${day}`, 2026, `Q${index + 1}`, { revenue: String(BigInt(revenue) / 4n) }),
      ...quarter(`2024-${day}`, 2025, `Q${index + 1}`, { revenue: String(BigInt(revenue) / 4n) }),
    ]),
  ];
  const fyEnd = "2025-12-31";
  const dossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [
      issuer("ALPHA", { fyEnd, revenue: "100000000000", operatingIncome: "40000000000", da: "10000000000", ocf: "40000000000", capex: "10000000000", shares: "10000000000", cash: "100000000000", debt: "0", price: "100" }, [], {}, throughQ3("100000000000")),
      issuer("BETA", { ...BETA, fyEnd }, [], {}, throughQ3(BETA.revenue)),
      issuer("GAMMA", { ...GAMMA, fyEnd }, [], {}, throughQ3(GAMMA.revenue)),
    ],
  });
  const run = runDriverModelTool(dossier, drivers());
  assert.equal(run.status, "ok", JSON.stringify(run));
  assert.equal(run.result.inputs.find((item) => item.label === "Exit multiple (ev_to_ebit)")!.basis, "anchored to the peer EV / LTM EBIT 20.00x (BETA) to 25.00x (GAMMA) across 2 peers");
});

test("runDriverModelTool: anchors to the peers the sheet's statistics count, though the target's revenue LTM ends earlier", () => {
  // All three close 2025-12-31 and have filed through 2026-06-30. ALPHA's year-ago revenue quarters are not on file, so its
  // revenue, and the sheet's reference end, stay at the fiscal year; its operating income forms an LTM to 2026-06-30, as
  // the peers' do, so its EV / LTM EBIT and theirs cover one period and the row's statistics count both peers.
  const halves = (values: Readonly<Record<string, string>>, yearAgo: Readonly<Record<string, string>>): FactRow[] => ["03-31", "06-30"].flatMap((day, index) => [
    ...quarter(`2026-${day}`, 2026, `Q${index + 1}`, values),
    ...quarter(`2025-${day}`, 2025, `Q${index + 1}`, yearAgo),
  ]);
  const quarterOf = (o: Readonly<{ revenue: string; operatingIncome: string }>) => ({ revenue: String(BigInt(o.revenue) / 4n), operating_income: String(BigInt(o.operatingIncome) / 4n) });
  const fyEnd = "2025-12-31";
  const alpha = { fyEnd, revenue: "100000000000", operatingIncome: "40000000000", da: "10000000000", ocf: "40000000000", capex: "10000000000", shares: "10000000000", cash: "100000000000", debt: "0", price: "100" };
  const dossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [
      issuer("ALPHA", alpha, [], {}, halves(quarterOf(alpha), { operating_income: quarterOf(alpha).operating_income })),
      issuer("BETA", { ...BETA, fyEnd }, [], {}, halves(quarterOf(BETA), quarterOf(BETA))),
      issuer("GAMMA", { ...GAMMA, fyEnd }, [], {}, halves(quarterOf(GAMMA), quarterOf(GAMMA))),
    ],
  });
  const sheet = buildPeerCompSheet(dossier, { target: "ALPHA" });
  assert.equal(sheet.status, "ok");
  assert.equal(sheet.reference_ltm_end_date, fyEnd);
  const ebit = sheet.metrics.find((m) => m.key === "ev_to_ltm_ebit")!;
  assert.deepEqual(ebit.cells.map((cell) => cell.status === "ok" ? [cell.company, cell.period_end, cell.in_statistics] : [cell.company]), [
    ["ALPHA", "2026-06-30", true], ["BETA", "2026-06-30", true], ["GAMMA", "2026-06-30", true],
  ]);
  assert.ok(ebit.peer_median !== null);

  const run = runDriverModelTool(dossier, drivers({ exit_metric: "ev_to_ebit", exit_multiple: "20" }));
  assert.equal(run.status, "ok", JSON.stringify(run));
  assert.equal(run.anchors[0]!.peers, 2);
});

test("runDriverModelTool: an override is the agent's assumption and binds no fact", () => {
  const dossier = peerDossier();
  const run = runDriverModelTool(dossier, drivers({ base_revenue: "150000000000", shares: "9000000000", operating_margin_fade: "flat" }));
  assert.equal(run.status, "ok", JSON.stringify(run));
  for (const label of ["Base revenue", "Shares"]) {
    const overridden: DriverValue = run.result.inputs.find((item) => item.label === label)!;
    assert.equal(overridden.kind, "analyst_assumption", label);
    assert.equal(overridden.basis, "judgment; overrides the figure on file", label);
  }
  assert.equal(run.result.inputs.some((item) => item.label === "Base operating margin"), false, "a flat margin reads no base margin");
  const tagged = tagDriverModel(dossier, run);
  const gap = tagged.dossier.entries.get(tagged.result.price_gap_tag!);
  assert.ok(gap?.kind === "derived");
  assert.equal(gap.operand_fact_ids.includes(stableUuid("driver-test:fact:ALPHA:revenue:fiscal_y:2026-06-30")), false);
  assert.equal(gap.operand_fact_ids.includes(stableUuid("driver-test:fact:ALPHA:shares_outstanding:point:2026-07-01")), false);
});

test("runDriverModelTool: declines an exit multiple outside the peer range, or with no range to anchor it", () => {
  const dossier = peerDossier();
  const outside = runDriverModelTool(dossier, drivers({ exit_multiple: "30" }));
  assert.equal(outside.status, "declined");
  assert.equal((outside as { reason_code: string }).reason_code, "exit_multiple_outside_anchor");
  assert.match((outside as { text: string }).text, /30\.00x is outside the peer EV \/ LTM EBIT 20\.00x \(BETA\) to 25\.00x \(GAMMA\)/u);

  // GAMMA files no D&A, so EV/EBITDA is on file for one peer only.
  const onePeer = runDriverModelTool(dossier, drivers({ exit_metric: "ev_to_ebitda", exit_multiple: "16" }));
  assert.equal(onePeer.status, "declined");
  assert.equal((onePeer as { reason_code: string }).reason_code, "no_peer_anchor");

  const alone = runDriverModelTool(buildTurnDossier({ as_of: AS_OF, companies: [issuer("ALPHA", { fyEnd: "2026-06-30", revenue: "100000000000", operatingIncome: "40000000000", ocf: "40000000000", capex: "10000000000", shares: "10000000000", cash: "100000000000", debt: "0", price: "100" })] }), drivers());
  assert.equal(alone.status, "declined");
  assert.equal((alone as { reason_code: string }).reason_code, "no_peer_anchor");

  const stale = runDriverModelTool(dossier, drivers({ exit_metric: "pe" as never }));
  assert.equal((stale as { reason_code?: string }).reason_code, "invalid_exit_metric", "a P/E exit is gone, never anchored to EV/EBIT");

  const midcycle = runDriverModelTool(dossier, { company: "ALPHA", mode: "normalized_midcycle", normalized_revenue: "100000000000", margin_metric: "operating_margin", midcycle_margin: "0.3", target_multiple: "19" });
  assert.equal((midcycle as { reason_code?: string }).reason_code, "exit_multiple_outside_anchor", "EV/EBIT peers are 20x to 25x");
});

test("runDriverModelTool: an EV/FCF exit is the agent's judgment with no peer anchor, since the driver FCF leaves out working capital (#975)", () => {
  // Peers' EV/LTM FCF is 20x to 25x; 30x would be outside it, and a lone company has no peers at all. Neither is checked.
  const alone = buildTurnDossier({ as_of: AS_OF, companies: [alphaRead()] });
  for (const dossier of [peerDossier(), alone]) {
    const run = runDriverModelTool(dossier, drivers({ exit_metric: "ev_to_fcf", exit_multiple: "30" }));
    assert.equal(run.status, "ok", JSON.stringify(run));
    const exit = run.result.inputs.find((item) => item.label === "Exit multiple (ev_to_fcf)")!;
    assert.deepEqual([exit.kind, exit.numeric_value], ["analyst_assumption", "30"]);
    assert.equal(exit.basis, "judgment; no peer anchor: the driver FCF (NOPAT + D&A − capex, less SBC when the run deducts it) leaves out working capital, while the peers' EV / LTM FCF (operating cash flow − capex) includes it");
    assert.deepEqual(run.anchors, []);
  }
  // A missing FCF multiple declines as any missing multiple does; there is no default.
  const missing = declineOf(runDriverModelTool(peerDossier(), drivers({ exit_metric: "ev_to_fcf", exit_multiple: undefined as never })));
  assert.deepEqual([missing.status, missing.reason_code], ["invalid_arguments", "invalid_multiple"]);
});

test("runDriverModelTool sotp: a segment multiple is the agent's judgment with no segment peer range, never whole-company peers' (#975)", () => {
  const segments = [segmentRow("Data Center", "fiscal_y", "2026-06-30", "60000000000")];
  // Whole-company peers' EV/LTM revenue is 4x to 10x; 30x is no longer checked against it, and no peers are needed.
  for (const dossier of [peerDossier(segments), buildTurnDossier({ as_of: AS_OF, companies: [alphaRead(segments)] })]) {
    const run = runDriverModelTool(dossier, { company: "ALPHA", mode: "sotp", segments: [{ name: "Data Center", metric: "revenue", exit_multiple: "30" }] });
    assert.equal(run.status, "ok", JSON.stringify(run));
    assert.equal(run.result.mode, "sotp");
    const multiple = run.result.segments[0]!.exit_multiple;
    assert.deepEqual([multiple.kind, multiple.numeric_value, multiple.basis], ["analyst_assumption", "30", "judgment; no segment peer range"]);
    assert.deepEqual(run.anchors, []);
  }
  const missing = declineOf(runDriverModelTool(peerDossier(segments), { company: "ALPHA", mode: "sotp", segments: [{ name: "Data Center", metric: "revenue", exit_multiple: undefined as never }] }));
  assert.deepEqual([missing.status, missing.reason_code], ["invalid_arguments", "invalid_multiple"]);
});

test("runDriverModelTool sotp: segment bases come from the dossier's annual segment rows, never the model", () => {
  // The review's probe: an invented 999B Data Center revenue, with no segments on file.
  const probe = { company: "ALPHA", mode: "sotp", segments: [{ name: "Data Center", revenue: 999e9, metric: "revenue", exit_multiple: 10 }] } as unknown as DossierDriverModelRequest;
  const none = runDriverModelTool(peerDossier(), probe);
  assert.equal(none.status, "declined");
  assert.equal((none as { reason_code: string }).reason_code, "no_segments");

  const quarterly = runDriverModelTool(peerDossier([segmentRow("Data Center", "fiscal_q", "2026-06-30", "15000000000")]), probe);
  assert.equal((quarterly as { reason_code?: string }).reason_code, "segment_not_annual");

  const dossier = peerDossier([segmentRow("Data Center", "fiscal_y", "2026-06-30", "60000000000"), segmentRow("Gaming", "fiscal_y", "2026-06-30", "40000000000")]);
  const unknown = runDriverModelTool(dossier, { company: "ALPHA", mode: "sotp", segments: [{ name: "Automotive", metric: "revenue", exit_multiple: "8" }] });
  assert.equal((unknown as { reason_code?: string }).reason_code, "segment_not_on_file");

  const run = runDriverModelTool(dossier, { ...probe, segments: [{ name: "data center", revenue: 999e9, metric: "revenue", exit_multiple: 8 }] } as unknown as DossierDriverModelRequest);
  assert.equal(run.status, "ok", JSON.stringify(run));
  assert.equal(run.result.mode, "sotp");
  const segment = run.result.segments[0]!;
  assert.equal(segment.name, "Data Center");
  assert.deepEqual([segment.base_value.kind, segment.base_value.numeric_value], ["reported_fact", "60000000000"]);
  assert.equal(segment.implied_ev.numeric_value, "480000000000", "60B on file at 8x, not the 999B the model sent");
  const tagged = tagDriverModel(dossier, run);
  const vps = tagged.dossier.entries.get(tagged.result.value_per_share_tag!);
  assert.ok(vps?.kind === "derived" && vps.operand_fact_ids.includes(stableUuid("driver-test:segment:Data Center:fiscal_y")));

  const twice = runDriverModelTool(dossier, { company: "ALPHA", mode: "sotp", segments: [{ name: "Gaming", metric: "revenue", exit_multiple: "8" }, { name: "gaming", metric: "revenue", exit_multiple: "8" }] });
  assert.equal((twice as { reason_code?: string }).reason_code, "duplicate_segment");
  const ebitda = runDriverModelTool(dossier, { company: "ALPHA", mode: "sotp", segments: [{ name: "Gaming", metric: "ebitda" as never, exit_multiple: "8" }] });
  assert.equal((ebitda as { reason_code?: string }).reason_code, "invalid_segment_metric");

  const overhead = runDriverModelTool(dossier, { company: "ALPHA", mode: "sotp", segments: [{ name: "Gaming", metric: "revenue", exit_multiple: "8" }], corporate_overhead: "1000000000" });
  assert.equal((overhead as { reason_code?: string }).reason_code, "invalid_multiple", "an overhead multiple needs an anchor too");
});

const midcycle: DossierDriverModelRequest = { company: "ALPHA", mode: "normalized_midcycle", normalized_revenue: "100000000000", margin_metric: "operating_margin", midcycle_margin: "0.3", target_multiple: "20" };

test("runDriverModelTool: declines a price and filed figures in different currencies, and labels a run by the currency it read", () => {
  // TSM: a USD ADR price over TWD financials.
  const tsm = buildTurnDossier({ as_of: AS_OF, companies: [issuer("ALPHA", { ...ALPHA, currency: "TWD" }), issuer("BETA", BETA), issuer("GAMMA", GAMMA)] });
  for (const request of [drivers(), midcycle]) {
    const mixed = declineOf(runDriverModelTool(tsm, request));
    assert.equal(mixed.status, "declined", JSON.stringify(mixed));
    assert.equal(mixed.reason_code, "incompatible_currency");
    assert.match(mixed.text, /USD/u);
    assert.match(mixed.text, /TWD/u);
  }

  // A EUR company whose reverse DCF declines (no capex on file), so the valuation has no inputs.
  const eur = buildTurnDossier({ as_of: AS_OF, companies: [issuer("ALPHA", { ...ALPHA, capex: undefined, currency: "EUR", priceCurrency: "EUR" }), issuer("BETA", BETA), issuer("GAMMA", GAMMA)] });
  const valuation = eur.companies[0]!.valuation;
  assert.ok(valuation.status === "ok" && valuation.data.inputs === null);
  const run = runDriverModelTool(eur, midcycle);
  assert.equal(run.status, "ok", JSON.stringify(run));
  assert.equal(run.result.currency, "EUR");
  assert.ok("value_per_share" in run.result);
  assert.match(run.result.value_per_share.value_text, / EUR$/u);
});

test("runDriverModelTool: uses only the valuation's share count, and declines with its reason when the valuation withholds it", () => {
  // NVDA: a post-split price over pre-split diluted shares, with the split history not on file.
  const nvda = buildTurnDossier({
    as_of: AS_OF,
    companies: [issuer("ALPHA", { ...ALPHA, shares: "1000000000" }, [], { splits: { status: "gap", reason_code: "split_history_missing" } }), issuer("BETA", BETA), issuer("GAMMA", GAMMA)],
  });
  const alpha = nvda.companies[0]!;
  assert.ok(alpha.valuation.status === "ok" && alpha.valuation.data.values.price !== undefined && alpha.valuation.data.values.shares === undefined);
  assert.ok(alpha.annual_financials.status === "ok" && alpha.annual_financials.data[0]!.values.diluted_shares !== undefined);

  const run = declineOf(runDriverModelTool(nvda, drivers()));
  assert.equal(run.status, "declined", JSON.stringify(run));
  assert.equal(run.reason_code, "shares_withheld");
  assert.match(run.text, /split history is not verified/u);
  assert.equal("result" in run, false, "no value per share comes out");

  const overridden = runDriverModelTool(nvda, drivers({ shares: "10000000000" }));
  assert.equal(overridden.status, "ok", JSON.stringify(overridden));
  assert.equal(overridden.result.inputs.find((item) => item.label === "Shares")!.kind, "analyst_assumption");
});

test("tagDriverModel: each [D#] figure binds only the filed inputs it depends on", () => {
  const dossier = peerDossier([segmentRow("Data Center", "fiscal_y", "2026-06-30", "60000000000"), segmentRow("Gaming", "fiscal_y", "2026-06-30", "40000000000")]);
  const factOf = (metric: string, kind: string, end: string) => stableUuid(`driver-test:fact:ALPHA:${metric}:${kind}:${end}`);
  const shares = factOf("shares_outstanding", "point", "2026-07-01");
  const netCash = [factOf("cash_and_equivalents", "point", "2026-06-30"), factOf("total_debt", "point", "2026-06-30")];
  const dataCenter = stableUuid("driver-test:segment:Data Center:fiscal_y");
  const gaming = stableUuid("driver-test:segment:Gaming:fiscal_y");
  const tagged = (request: DossierDriverModelRequest) => {
    const run = runDriverModelTool(dossier, request);
    assert.equal(run.status, "ok", JSON.stringify(run));
    const out = tagDriverModel(dossier, run);
    return { result: out.result as unknown as Record<string, unknown>, entry: (tag: unknown) => {
      const entry = out.dossier.entries.get(tag as string);
      assert.ok(entry?.kind === "derived");
      return entry;
    }, dossier: out.dossier };
  };

  // The mid-cycle's earnings and EV are the agent's assumptions alone: they bind no filed fact or source.
  const mid = tagged(midcycle);
  for (const key of ["normalized_earnings_tag", "implied_ev_tag"]) {
    const entry = mid.entry(mid.result[key]);
    assert.deepEqual([entry.operand_fact_ids, entry.source_ids, entry.bindings], [[], [], []], key);
  }
  assert.deepEqual([...mid.entry(mid.result.value_per_share_tag).operand_fact_ids].sort(), [...netCash, shares].sort());
  assert.equal(mid.entry(mid.result.value_per_share_tag).source_ids.includes(PRICE_SOURCE), false, "a value per share does not rest on the price");
  assert.ok(mid.entry(mid.result.price_gap_tag).source_ids.includes(PRICE_SOURCE));
  // A figure resting on nothing filed cites as plain text with nothing to seal.
  const earnings = mid.entry(mid.result.normalized_earnings_tag);
  const cited = resolveDossierCitations(`Mid-cycle EBIT is ${earnings.value_text} [${earnings.id}].`, mid.dossier);
  assert.deepEqual([cited.warnings, cited.provenance_fact_refs, cited.source_refs], [[], [], []]);

  // A SOTP segment's EV binds its own segment fact alone; the value per share binds every segment, net cash and shares.
  const sotp = tagged({ company: "ALPHA", mode: "sotp", segments: [{ name: "Data Center", metric: "revenue", exit_multiple: "8" }, { name: "Gaming", metric: "revenue", exit_multiple: "8" }] });
  const segments = sotp.result.segments as Array<Record<string, unknown>>;
  assert.deepEqual(sotp.entry(segments[0]!.implied_ev_tag).operand_fact_ids, [dataCenter]);
  assert.deepEqual(sotp.entry(segments[1]!.implied_ev_tag).operand_fact_ids, [gaming]);
  assert.deepEqual([...sotp.entry(sotp.result.value_per_share_tag).operand_fact_ids].sort(), [dataCenter, gaming, ...netCash, shares].sort());

  // A projected year's revenue binds the base revenue alone, never shares, net cash or the price.
  const op = tagged(drivers());
  const years = op.result.years as Array<Record<string, unknown>>;
  const revenue = op.entry(years[0]!.revenue_tag);
  assert.deepEqual(revenue.operand_fact_ids, [factOf("revenue", "fiscal_y", "2026-06-30")]);
  assert.equal(revenue.source_ids.includes(PRICE_SOURCE), false);
  assert.ok(op.entry(op.result.value_per_share_tag).operand_fact_ids.includes(shares));
});

test("runDriverModelTool: takes net cash from the newest balance sheet on file, as the valuation's enterprise value does", () => {
  // A fiscal year ending 2025-12-31 with 100B net cash, then a 10-Q at 2026-06-30 holding 40B cash and 10B debt.
  const fyEnd = "2025-12-31";
  const laterQuarter: FactRow[] = [
    ...quarter("2026-06-30", 2026, "Q2", { revenue: "25000000000" }),
    fact("cash_and_equivalents", "point", "2026-06-30", "40000000000", { fiscal_year: 2026, fiscal_period: "Q2" }),
    fact("total_debt", "point", "2026-06-30", "10000000000", { fiscal_year: 2026, fiscal_period: "Q2" }),
  ];
  const dossier = buildTurnDossier({ as_of: AS_OF, companies: [issuer("ALPHA", { ...ALPHA, fyEnd }, [], {}, laterQuarter), issuer("BETA", { ...BETA, fyEnd }), issuer("GAMMA", { ...GAMMA, fyEnd })] });
  const run = runDriverModelTool(dossier, midcycle);
  assert.equal(run.status, "ok", JSON.stringify(run));
  const netCash = run.result.inputs.find((item) => item.label === "Net cash / (debt)")!;
  assert.equal(netCash.numeric_value, "30000000000", JSON.stringify(netCash)); // 40B − 10B, not the fiscal year's 100B
  const entry = dossier.entries.get(run.inputs_read.net_cash!);
  assert.ok(entry?.kind === "derived" && entry.period === "balance sheet 2026-06-30", JSON.stringify(entry));

  // With the share count withheld (split history not on file), a run that overrides it still reads the 10-Q's net cash (#975).
  const withheld = buildTurnDossier({
    as_of: AS_OF,
    companies: [issuer("ALPHA", { ...ALPHA, fyEnd }, [], { splits: { status: "gap", reason_code: "split_history_missing" } }, laterQuarter), issuer("BETA", { ...BETA, fyEnd }), issuer("GAMMA", { ...GAMMA, fyEnd })],
  });
  const valuation = withheld.companies[0]!.valuation;
  assert.ok(valuation.status === "ok" && valuation.data.values.shares === undefined && valuation.data.values.enterprise_value === undefined);
  const overridden = runDriverModelTool(withheld, { ...midcycle, shares: "10000000000" });
  assert.equal(overridden.status, "ok", JSON.stringify(overridden));
  assert.equal(overridden.result.inputs.find((item) => item.label === "Net cash / (debt)")!.numeric_value, "30000000000");
  const read = withheld.entries.get(overridden.inputs_read.net_cash!);
  assert.ok(read?.kind === "derived" && read.period === "balance sheet 2026-06-30", JSON.stringify(read));
});

test("a derived amount whose rows name no currency is read in none, never as USD (#975)", () => {
  // ALPHA's balance sheet and cash flow rows name no currency, so its net cash and free cash flow print "$" but name none.
  const alpha = issuer("ALPHA", ALPHA);
  const facts = alpha.facts as Extract<CompanyRead["facts"], { status: "ok" }>;
  const unnamed = new Set(["cash_and_equivalents", "total_debt", "operating_cash_flow", "capex"]);
  const dossier = buildTurnDossier({
    as_of: AS_OF,
    companies: [
      { ...alpha, facts: { ...facts, data: facts.data.map((row) => (unnamed.has(row.metric_key) ? { ...row, currency: null } : row)) } },
      issuer("BETA", BETA), issuer("GAMMA", GAMMA),
    ],
  });
  const annual = dossier.companies[0]!.annual_financials;
  assert.ok(annual.status === "ok");
  const netCash = dossier.entries.get(annual.data[0]!.values.net_cash!);
  assert.ok(netCash?.kind === "derived" && netCash.currency === undefined && netCash.value_text.startsWith("$"), JSON.stringify(netCash));

  const run = declineOf(runDriverModelTool(dossier, midcycle));
  assert.equal(run.status, "declined", JSON.stringify(run));
  assert.equal(run.reason_code, "incompatible_currency");
  assert.match(run.text, /Net cash .* is in no named currency/u);

  const sheet = buildPeerCompSheet(dossier, { target: "ALPHA" });
  assert.equal(sheet.status, "ok");
  const margin = sheet.metrics.find((metric) => metric.key === "ltm_fcf_margin")!.cells.find((cell) => cell.company === "ALPHA")!;
  assert.equal(margin.status, "missing", JSON.stringify(margin));
});
