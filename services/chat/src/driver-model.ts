// Deterministic driver-based valuation, SOTP, normalized mid-cycle, and risk/reward skew
// engine in exact rational arithmetic. Every input and output explicitly carries its ADR 0005
// provenance kind: "reported_fact", "analyst_assumption", or "deterministic_result".

import { canonicalDecimalString, parseFinancialDecimal } from "../../financial-core/src/exact-decimal.ts";
import {
  addRationals,
  compareRationals,
  divideRationals,
  multiplyRationals,
  rationalFromDecimal,
  rationalSign,
  roundRational,
  subtractRationals,
  type ExactRational,
} from "../../financial-core/src/rational.ts";
import {
  decimalText,
  displayValue,
  extendTurnDossier,
  type CompanyDossier,
  type DerivedEntry,
  type DerivedProvenance,
  type DossierUnit,
  type TurnDossier,
  type Unnumbered,
} from "./dossier.ts";
import type { JsonObject } from "../../shared/src/json.ts";

export const DRIVER_MODEL_TOOL = "run_driver_model";
export const DRIVER_MODEL_VERSION = "driver_model.v1";

export type DriverValueKind = "reported_fact" | "analyst_assumption" | "deterministic_result";
export type DecimalInput = number | string;
export type ExitMetric = "ev_to_ebitda" | "ev_to_ebit" | "ev_to_fcf" | "pe";
export type SotpMetric = "revenue" | "ebit" | "ebitda";
export type MidcycleMarginMetric = "operating_margin" | "ebitda_margin";

export type DriverValue = Readonly<{
  kind: DriverValueKind;
  label: string;
  value_text: string;
  numeric_value: string;
  unit: DossierUnit;
  source_tag?: string;
}>;

export type DriverModelInputs = Readonly<{
  reported_facts: ReadonlyArray<DriverValue>;
  analyst_assumptions: ReadonlyArray<DriverValue>;
}>;

type CommonBalanceRequest = Readonly<{
  company?: string;
  shares: DecimalInput;
  net_cash: DecimalInput;
  current_price: DecimalInput;
  currency?: string;
}>;

type CommonResultBase = Readonly<{
  status: "ok";
  model_version: typeof DRIVER_MODEL_VERSION;
  company?: string;
  currency: string;
  inputs: DriverModelInputs;
  net_cash_bridge: DriverValue;
  implied_equity_value: DriverValue;
  value_per_share: DriverValue;
  price_gap: DriverValue;
}>;

export type OperatingDriversRequest = CommonBalanceRequest & Readonly<{
  mode: "operating_drivers";
  horizon_years?: 3 | 5;
  base_revenue: DecimalInput;
  base_operating_margin?: DecimalInput;
  revenue_growth: DecimalInput | ReadonlyArray<DecimalInput>;
  target_operating_margin: DecimalInput;
  operating_margin_fade?: "linear" | "flat";
  da_pct_revenue: DecimalInput;
  capex_pct_revenue: DecimalInput;
  cash_tax_rate: DecimalInput;
  sbc_pct_revenue?: DecimalInput;
  annual_share_dilution?: DecimalInput;
  deduct_sbc_from_fcf?: boolean;
  hurdle_rate: DecimalInput;
  exit_metric: ExitMetric;
  exit_multiple: DecimalInput;
}>;

export type SotpSegmentInput = Readonly<{
  name: string;
  revenue: DecimalInput;
  operating_income?: DecimalInput;
  ebitda?: DecimalInput;
  metric: SotpMetric;
  exit_multiple: DecimalInput;
}>;

export type SotpRequest = CommonBalanceRequest & Readonly<{
  mode: "sotp";
  segments: ReadonlyArray<SotpSegmentInput>;
  corporate_overhead?: DecimalInput;
  corporate_overhead_multiple?: DecimalInput;
}>;

export type NormalizedMidcycleRequest = CommonBalanceRequest & Readonly<{
  mode: "normalized_midcycle";
  normalized_revenue: DecimalInput;
  margin_metric: MidcycleMarginMetric;
  midcycle_margin: DecimalInput;
  target_multiple: DecimalInput;
}>;

export type DriverModelRequest = OperatingDriversRequest | SotpRequest | NormalizedMidcycleRequest;

export type ImpliedIrrResult =
  | Readonly<{ status: "ok"; irr: DriverValue; steps: number }>
  | Readonly<{ status: "declined"; reason_code: "below_domain" | "above_domain" | "non_monotonic" | "numeric_limit_exceeded"; text: string }>;

export type ProjectedYear = Readonly<{
  year: number;
  revenue_growth: DriverValue;
  operating_margin: DriverValue;
  revenue: DriverValue;
  ebit: DriverValue;
  da: DriverValue;
  ebitda: DriverValue;
  capex: DriverValue;
  cash_tax: DriverValue;
  nopat: DriverValue;
  fcf: DriverValue;
  sbc: DriverValue;
  fcf_less_sbc: DriverValue;
  shares: DriverValue;
}>;

export type OperatingDriversResult = CommonResultBase & Readonly<{
  mode: "operating_drivers";
  horizon_years: 3 | 5;
  exit_metric: ExitMetric;
  years: ReadonlyArray<ProjectedYear>;
  terminal_ev: DriverValue;
  pv_cash_flows: DriverValue;
  pv_exit_value: DriverValue;
  implied_irr: ImpliedIrrResult;
}>;

export type SotpSegmentValuation = Readonly<{
  name: string;
  metric: SotpMetric;
  base_value: DriverValue;
  exit_multiple: DriverValue;
  implied_ev: DriverValue;
  share_of_gross_ev: DriverValue | null;
}>;

export type SotpResult = CommonResultBase & Readonly<{
  mode: "sotp";
  segments: ReadonlyArray<SotpSegmentValuation>;
  gross_ev: DriverValue;
  corporate_overhead_deduction: DriverValue;
  net_ev: DriverValue;
}>;

export type NormalizedMidcycleResult = CommonResultBase & Readonly<{
  mode: "normalized_midcycle";
  normalized_earnings: DriverValue;
  implied_ev: DriverValue;
}>;

export type DriverModelDecline = Readonly<{ status: "invalid_arguments" | "declined"; reason_code: string; text: string }>;
export type DriverModelResult = OperatingDriversResult | SotpResult | NormalizedMidcycleResult | DriverModelDecline;

export type RiskRewardSkewRequest = Readonly<{ bull: DecimalInput; base: DecimalInput; bear: DecimalInput; current_price: DecimalInput; currency?: string }>;
export type SkewClassification = "bracketed" | "all_above_price" | "all_below_price" | "inverted";

export type RiskRewardSkewResult =
  | Readonly<{
    status: "ok";
    model_version: typeof DRIVER_MODEL_VERSION;
    mode: "risk_reward_skew";
    classification: SkewClassification;
    currency: string;
    inputs: DriverModelInputs;
    bull_vs_price: DriverValue;
    base_vs_price: DriverValue;
    bear_vs_price: DriverValue;
    skew_ratio: DriverValue | null;
    note?: string;
  }>
  | Readonly<{ status: "invalid_arguments"; reason_code: string; text: string }>;

// ---------------------------------------------------------------------------
// Exact rational helpers

const parseExact = (raw: unknown): ExactRational | null => {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return null;
    const parsed = parseFinancialDecimal(String(raw));
    return parsed.ok ? rationalFromDecimal(parsed.value) : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "") return null;
    const parsed = parseFinancialDecimal(trimmed);
    return parsed.ok ? rationalFromDecimal(parsed.value) : null;
  }
  return null;
};

const ZERO = parseExact("0")!;
const ONE = parseExact("1")!;
const MINUS_ONE = parseExact("-1")!;
const TWO = parseExact("2")!;
const HUNDRED = parseExact("100")!;
const IRR_LOW = parseExact("-0.5")!;
const IRR_HIGH = parseExact("2")!;
const IRR_BRACKET = parseExact("0.0001")!;
const IRR_MAX_STEPS = 100;
const MAX_SOTP_SEGMENTS = 12;

type Nullable = ExactRational | null;
const lift = (op: (a: ExactRational, b: ExactRational) => Nullable) => (a: Nullable, b: Nullable): Nullable =>
  a === null || b === null ? null : op(a, b);
const add = lift(addRationals);
const sub = lift(subtractRationals);
const mul = lift(multiplyRationals);
const div = lift(divideRationals);

const invalid = (reason_code: string, text: string): DriverModelDecline => ({ status: "invalid_arguments", reason_code, text });
const declined = (reason_code: string, text: string): DriverModelDecline => ({ status: "declined", reason_code, text });

function dv(kind: DriverValueKind, label: string, value: ExactRational, unit: DossierUnit, currency = "USD", sourceTag?: string): DriverValue {
  const shown = unit === "percent" ? mul(value, HUNDRED)! : value;
  const numeric = unit === "percent" ? canonicalDecimalString(roundRational(shown, 10)) : decimalText(shown);
  return {
    kind,
    label,
    value_text: displayValue(shown, unit, currency),
    numeric_value: numeric,
    unit,
    ...(sourceTag ? { source_tag: sourceTag } : {}),
  };
}

function dvPercentValue(kind: DriverValueKind, label: string, pctPoints: ExactRational): DriverValue {
  return {
    kind,
    label,
    value_text: displayValue(pctPoints, "percent"),
    numeric_value: canonicalDecimalString(roundRational(pctPoints, 10)),
    unit: "percent",
  };
}

const inRange = (val: ExactRational | null, min: ExactRational, max: ExactRational): val is ExactRational =>
  val !== null && compareRationals(val, min) >= 0 && compareRationals(val, max) <= 0;

function commonReportedFacts(common: CommonBalance): DriverValue[] {
  return [
    dv("reported_fact", "Shares", common.shares, "shares", common.currency),
    dv("reported_fact", "Net cash", common.netCash, "currency", common.currency),
    dv("reported_fact", "Current share price", common.currentPrice, "per_share", common.currency),
  ];
}

// ---------------------------------------------------------------------------
// Core engine

export function computeDriverModel(request: DriverModelRequest): DriverModelResult {
  if (!request || typeof request !== "object") return invalid("invalid_request", "request must be an object");
  switch (request.mode) {
    case "operating_drivers":
      return computeOperatingDrivers(request);
    case "sotp":
      return computeSotp(request);
    case "normalized_midcycle":
      return computeNormalizedMidcycle(request);
    default: {
      const unknownMode: never = request;
      return invalid("invalid_mode", `unsupported mode ${JSON.stringify((unknownMode as { mode?: unknown }).mode)}`);
    }
  }
}

const normCurrency = (currency?: string) => (currency?.trim() ? currency.trim().toUpperCase() : "USD");

type CommonBalance = Readonly<{ shares: ExactRational; netCash: ExactRational; currentPrice: ExactRational; currency: string }>;

function parseCommonBalance(req: Readonly<{ shares: DecimalInput; net_cash: DecimalInput; current_price: DecimalInput; currency?: string }>): CommonBalance | DriverModelDecline {
  const shares = parseExact(req.shares);
  if (shares === null || rationalSign(shares) <= 0) return invalid("invalid_shares", "shares must be a positive decimal");
  const netCash = parseExact(req.net_cash);
  if (netCash === null) return invalid("invalid_net_cash", "net_cash must be a valid decimal");
  const currentPrice = parseExact(req.current_price);
  if (currentPrice === null || rationalSign(currentPrice) <= 0) return invalid("invalid_price", "current_price must be a positive decimal");
  return { shares, netCash, currentPrice, currency: normCurrency(req.currency) };
}

function computeOperatingDrivers(req: OperatingDriversRequest): OperatingDriversResult | DriverModelDecline {
  const horizon = req.horizon_years ?? 5;
  if (horizon !== 3 && horizon !== 5) return invalid("invalid_horizon", "horizon_years must be 3 or 5");
  const common = parseCommonBalance(req);
  if ("status" in common) return common;
  const { shares: shares0, netCash, currentPrice, currency } = common;

  const baseRevenue = parseExact(req.base_revenue);
  if (baseRevenue === null || rationalSign(baseRevenue) <= 0) return invalid("invalid_base_revenue", "base_revenue must be a positive decimal");

  const rawGrowths = Array.isArray(req.revenue_growth)
    ? req.revenue_growth
    : Array.from({ length: horizon }, () => req.revenue_growth as DecimalInput);
  if (rawGrowths.length !== horizon) {
    return invalid("invalid_growth_path", `revenue_growth array must have exactly ${horizon} entries`);
  }
  const growths: ExactRational[] = [];
  for (const item of rawGrowths) {
    const parsed = parseExact(item);
    if (parsed === null || compareRationals(parsed, MINUS_ONE) <= 0) {
      return invalid("invalid_growth_rate", "each revenue_growth entry must be greater than -1");
    }
    growths.push(parsed);
  }

  const targetMargin = parseExact(req.target_operating_margin);
  if (!inRange(targetMargin, MINUS_ONE, ONE)) return invalid("invalid_margin", "target_operating_margin must be between -1 and 1");
  const fade = req.operating_margin_fade ?? (req.base_operating_margin !== undefined ? "linear" : "flat");
  if (fade !== "linear" && fade !== "flat") return invalid("invalid_margin_fade", "operating_margin_fade must be 'linear' or 'flat'");

  const baseMargin = req.base_operating_margin !== undefined ? parseExact(req.base_operating_margin) : null;
  if (fade === "linear" && !inRange(baseMargin, MINUS_ONE, ONE)) {
    return invalid("invalid_base_margin", "linear operating_margin_fade requires base_operating_margin between -1 and 1");
  }

  const daPct = parseExact(req.da_pct_revenue);
  if (daPct === null || rationalSign(daPct) < 0) return invalid("invalid_da_pct", "da_pct_revenue must be >= 0");
  const capexPct = parseExact(req.capex_pct_revenue);
  if (capexPct === null || rationalSign(capexPct) < 0) return invalid("invalid_capex_pct", "capex_pct_revenue must be >= 0");
  const taxRate = parseExact(req.cash_tax_rate);
  if (!inRange(taxRate, ZERO, ONE)) return invalid("invalid_tax_rate", "cash_tax_rate must be between 0 and 1");
  const sbcPct = req.sbc_pct_revenue !== undefined ? parseExact(req.sbc_pct_revenue) : ZERO;
  if (sbcPct === null || rationalSign(sbcPct) < 0) return invalid("invalid_sbc_pct", "sbc_pct_revenue must be >= 0");
  const dilution = req.annual_share_dilution !== undefined ? parseExact(req.annual_share_dilution) : ZERO;
  if (dilution === null || rationalSign(dilution) < 0) return invalid("invalid_dilution", "annual_share_dilution must be >= 0 (never net buybacks against issuance)");
  const deductSbc = req.deduct_sbc_from_fcf === true;
  if (deductSbc && rationalSign(dilution) > 0 && rationalSign(sbcPct) > 0) {
    return invalid("sbc_double_count", "cannot both deduct_sbc_from_fcf and apply positive annual_share_dilution; pick one to avoid double-counting SBC");
  }
  const hurdle = parseExact(req.hurdle_rate);
  if (hurdle === null || rationalSign(hurdle) <= 0) return invalid("invalid_hurdle_rate", "hurdle_rate must be > 0");
  const exitMultiple = parseExact(req.exit_multiple);
  if (exitMultiple === null || rationalSign(exitMultiple) <= 0) return invalid("invalid_exit_multiple", "exit_multiple must be > 0");
  if (!(["ev_to_ebitda", "ev_to_ebit", "ev_to_fcf", "pe"] as const).includes(req.exit_metric)) {
    return invalid("invalid_exit_metric", "exit_metric must be ev_to_ebitda, ev_to_ebit, ev_to_fcf, or pe");
  }

  // Project Years 1..N in exact rationals
  const horizonRational = parseExact(String(horizon))!;
  const onePlusDilution = add(ONE, dilution);
  const years: ProjectedYear[] = [];
  const projectedCashFlowsPerShare: ExactRational[] = [];
  let prevRev: ExactRational = baseRevenue;
  let prevShares: ExactRational = shares0;
  let finalEbit: ExactRational = ZERO;
  let finalEbitda: ExactRational = ZERO;
  let finalFcf: ExactRational = ZERO;
  let finalNopat: ExactRational = ZERO;

  for (let t = 1; t <= horizon; t += 1) {
    const g = growths[t - 1]!;
    const rev = mul(prevRev, add(ONE, g));
    const margin = fade === "flat"
      ? targetMargin
      : add(baseMargin!, mul(sub(targetMargin, baseMargin!), div(parseExact(String(t))!, horizonRational)));
    const ebit = mul(rev, margin);
    const da = mul(rev, daPct);
    const ebitda = add(ebit, da);
    const capex = mul(rev, capexPct);
    const tax = ebit !== null && rationalSign(ebit) > 0 ? mul(ebit, taxRate) : ZERO;
    const nopat = sub(ebit, tax);
    const fcf = sub(add(nopat, da), capex);
    const sbc = mul(rev, sbcPct);
    const fcfLessSbc = sub(fcf, sbc);
    const sharesT = mul(prevShares, onePlusDilution);

    if (!rev || !margin || !ebit || !da || !ebitda || !capex || !tax || !nopat || !fcf || !sbc || !fcfLessSbc || !sharesT) {
      return declined("numeric_limit_exceeded", "projection exceeded exact-arithmetic limits");
    }

    const cfForValuation = deductSbc ? fcfLessSbc : fcf;
    const cfPerShare = div(cfForValuation, sharesT);
    if (cfPerShare === null) return declined("numeric_limit_exceeded", "per-share cash flow exceeded exact-arithmetic limits");

    projectedCashFlowsPerShare.push(cfPerShare);
    years.push({
      year: t,
      revenue_growth: dv("analyst_assumption", `Year-${t} revenue growth`, g, "percent", currency),
      operating_margin: dv("analyst_assumption", `Year-${t} operating margin`, margin, "percent", currency),
      revenue: dv("deterministic_result", `Year-${t} revenue`, rev, "currency", currency),
      ebit: dv("deterministic_result", `Year-${t} EBIT`, ebit, "currency", currency),
      da: dv("deterministic_result", `Year-${t} D&A`, da, "currency", currency),
      ebitda: dv("deterministic_result", `Year-${t} EBITDA`, ebitda, "currency", currency),
      capex: dv("deterministic_result", `Year-${t} CapEx`, capex, "currency", currency),
      cash_tax: dv("deterministic_result", `Year-${t} cash tax`, tax, "currency", currency),
      nopat: dv("deterministic_result", `Year-${t} NOPAT`, nopat, "currency", currency),
      fcf: dv("deterministic_result", `Year-${t} FCF`, fcf, "currency", currency),
      sbc: dv("deterministic_result", `Year-${t} SBC`, sbc, "currency", currency),
      fcf_less_sbc: dv("deterministic_result", `Year-${t} FCF less SBC`, fcfLessSbc, "currency", currency),
      shares: dv("deterministic_result", `Year-${t} shares`, sharesT, "shares", currency),
    });

    prevRev = rev;
    prevShares = sharesT;
    finalEbit = ebit;
    finalEbitda = ebitda;
    finalFcf = cfForValuation;
    finalNopat = nopat;
  }

  let exitBase: ExactRational;
  switch (req.exit_metric) {
    case "ev_to_ebitda":
      exitBase = finalEbitda;
      break;
    case "ev_to_ebit":
      exitBase = finalEbit;
      break;
    case "ev_to_fcf":
      exitBase = finalFcf;
      break;
    case "pe":
      exitBase = finalNopat;
      break;
  }
  if (rationalSign(exitBase) <= 0) {
    return declined("non_positive_exit_metric", `Year-${horizon} ${req.exit_metric} base is non-positive, so no terminal multiple applies`);
  }

  const terminalEv = mul(exitBase, exitMultiple);
  const terminalPerShare = div(terminalEv, prevShares);
  const netCashPerShare = div(netCash, shares0);
  if (terminalEv === null || terminalPerShare === null || netCashPerShare === null) {
    return declined("numeric_limit_exceeded", "terminal value exceeded exact-arithmetic limits");
  }

  const discountAt = (rate: ExactRational): Readonly<{ pvCfPerShare: ExactRational; pvExitPerShare: ExactRational; vps: ExactRational }> | null => {
    const onePlusR = add(ONE, rate);
    if (onePlusR === null || rationalSign(onePlusR) <= 0) return null;
    let denom: ExactRational | null = ONE;
    let pvCf: ExactRational | null = ZERO;
    for (let t = 0; t < horizon; t += 1) {
      denom = mul(denom, onePlusR);
      pvCf = add(pvCf, div(projectedCashFlowsPerShare[t]!, denom));
    }
    const pvExit = div(terminalPerShare, denom);
    const vps = add(add(pvCf, pvExit), netCashPerShare);
    if (pvCf === null || pvExit === null || vps === null) return null;
    return { pvCfPerShare: pvCf, pvExitPerShare: pvExit, vps };
  };

  const atHurdle = discountAt(hurdle);
  if (atHurdle === null) return declined("numeric_limit_exceeded", "discounting exceeded exact-arithmetic limits");

  const pvCashFlows = mul(atHurdle.pvCfPerShare, shares0);
  const pvExitValue = mul(atHurdle.pvExitPerShare, shares0);
  const impliedEquity = mul(atHurdle.vps, shares0);
  const priceGap = mul(div(sub(atHurdle.vps, currentPrice), currentPrice), HUNDRED);
  if (pvCashFlows === null || pvExitValue === null || impliedEquity === null || priceGap === null) {
    return declined("numeric_limit_exceeded", "valuation outputs exceeded exact-arithmetic limits");
  }

  const impliedIrr = solveImpliedIrr(discountAt, currentPrice);

  const reportedFacts: DriverValue[] = [
    dv("reported_fact", "Base revenue", baseRevenue, "currency", currency),
    ...(baseMargin !== null ? [dv("reported_fact", "Base operating margin", baseMargin, "percent", currency)] : []),
    ...commonReportedFacts(common),
  ];

  const analystAssumptions: DriverValue[] = [
    ...(Array.isArray(req.revenue_growth)
      ? growths.map((g, idx) => dv("analyst_assumption", `Year-${idx + 1} revenue growth`, g, "percent", currency))
      : [dv("analyst_assumption", "Annual revenue growth", growths[0]!, "percent", currency)]),
    dv("analyst_assumption", "Target operating margin", targetMargin, "percent", currency),
    dv("analyst_assumption", "D&A % of revenue", daPct, "percent", currency),
    dv("analyst_assumption", "CapEx % of revenue", capexPct, "percent", currency),
    dv("analyst_assumption", "Cash tax rate", taxRate, "percent", currency),
    ...(rationalSign(sbcPct) > 0 ? [dv("analyst_assumption", "SBC % of revenue", sbcPct, "percent", currency)] : []),
    ...(rationalSign(dilution) > 0 ? [dv("analyst_assumption", "Annual share dilution", dilution, "percent", currency)] : []),
    dv("analyst_assumption", "Hurdle rate", hurdle, "percent", currency),
    dv("analyst_assumption", `Exit multiple (${req.exit_metric})`, exitMultiple, "multiple", currency),
  ];

  return {
    status: "ok",
    model_version: DRIVER_MODEL_VERSION,
    mode: "operating_drivers",
    ...(req.company ? { company: req.company } : {}),
    currency,
    horizon_years: horizon,
    exit_metric: req.exit_metric,
    inputs: { reported_facts: reportedFacts, analyst_assumptions: analystAssumptions },
    years,
    terminal_ev: dv("deterministic_result", `Year-${horizon} terminal value (${req.exit_metric})`, terminalEv, "currency", currency),
    pv_cash_flows: dv("deterministic_result", `PV of Year-1..Year-${horizon} cash flows`, pvCashFlows, "currency", currency),
    pv_exit_value: dv("deterministic_result", "PV of terminal exit value", pvExitValue, "currency", currency),
    net_cash_bridge: dv("reported_fact", "Net cash / (debt) bridge", netCash, "currency", currency),
    implied_equity_value: dv("deterministic_result", "Implied equity value", impliedEquity, "currency", currency),
    value_per_share: dv("deterministic_result", "Implied value per share", atHurdle.vps, "per_share", currency),
    price_gap: dvPercentValue("deterministic_result", "Conditional price gap (V - P) / P", priceGap),
    implied_irr: impliedIrr,
  };
}

function solveImpliedIrr(
  discountAt: (rate: ExactRational) => Readonly<{ vps: ExactRational }> | null,
  currentPrice: ExactRational,
): ImpliedIrrResult {
  const atLow = discountAt(IRR_LOW);
  const atHigh = discountAt(IRR_HIGH);
  if (atLow === null || atHigh === null) {
    return { status: "declined", reason_code: "numeric_limit_exceeded", text: "Implied IRR exceeded exact-arithmetic limits." };
  }
  // V(r) decreases as r increases: V(low) >= V(high).
  if (compareRationals(atLow.vps, atHigh.vps) < 0) {
    return { status: "declined", reason_code: "non_monotonic", text: "Cash flows do not decrease monotonically with discount rate, so no single IRR applies." };
  }
  if (compareRationals(atLow.vps, currentPrice) < 0) {
    return { status: "declined", reason_code: "below_domain", text: "Implied IRR is below -50% per year." };
  }
  if (compareRationals(atHigh.vps, currentPrice) > 0) {
    return { status: "declined", reason_code: "above_domain", text: "Implied IRR exceeds +200% per year." };
  }

  let low = IRR_LOW;
  let high = IRR_HIGH;
  for (let steps = 1; steps <= IRR_MAX_STEPS; steps += 1) {
    const mid = div(add(low, high), TWO);
    if (mid === null) return { status: "declined", reason_code: "numeric_limit_exceeded", text: "Implied IRR bisection exceeded exact-arithmetic limits." };
    const atMid = discountAt(mid);
    if (atMid === null) return { status: "declined", reason_code: "numeric_limit_exceeded", text: "Implied IRR evaluation exceeded exact-arithmetic limits." };
    // Since V(r) is decreasing: if V(mid) >= P, the root is at or above mid -> raise low.
    if (compareRationals(atMid.vps, currentPrice) >= 0) low = mid;
    else high = mid;
    const width = sub(high, low);
    if (width === null) return { status: "declined", reason_code: "numeric_limit_exceeded", text: "Implied IRR width exceeded exact-arithmetic limits." };
    if (compareRationals(width, IRR_BRACKET) < 0) {
      const solved = div(add(low, high), TWO);
      if (solved === null) return { status: "declined", reason_code: "numeric_limit_exceeded", text: "Implied IRR midpoint exceeded exact-arithmetic limits." };
      return {
        status: "ok",
        irr: dv("deterministic_result", "Implied IRR (where V(r) = P)", solved, "percent"),
        steps,
      };
    }
  }
  return { status: "declined", reason_code: "numeric_limit_exceeded", text: "Implied IRR did not converge within exact-arithmetic step limits." };
}

function computeSotp(req: SotpRequest): SotpResult | DriverModelDecline {
  if (!Array.isArray(req.segments) || req.segments.length === 0 || req.segments.length > MAX_SOTP_SEGMENTS) {
    return invalid("invalid_segments", `segments must contain 1 to ${MAX_SOTP_SEGMENTS} business segments`);
  }
  const inputSegments: ReadonlyArray<SotpSegmentInput> = req.segments;
  const common = parseCommonBalance(req);
  if ("status" in common) return common;
  const { shares, netCash, currentPrice, currency } = common;

  const overhead = req.corporate_overhead !== undefined ? parseExact(req.corporate_overhead) : ZERO;
  if (overhead === null || rationalSign(overhead) < 0) return invalid("invalid_corporate_overhead", "corporate_overhead must be >= 0");
  const overheadMultiple = req.corporate_overhead_multiple !== undefined ? parseExact(req.corporate_overhead_multiple) : ONE;
  if (overheadMultiple === null || rationalSign(overheadMultiple) <= 0) {
    return invalid("invalid_corporate_overhead_multiple", "corporate_overhead_multiple must be > 0");
  }

  const parsedSegments: Array<{ name: string; metric: SotpMetric; base: ExactRational; multiple: ExactRational; ev: ExactRational }> = [];
  let grossEv: ExactRational | null = ZERO;

  for (const segment of inputSegments) {
    if (!segment || typeof segment.name !== "string" || segment.name.trim() === "") {
      return invalid("invalid_segment_name", "each segment must have a non-empty name");
    }
    const multiple = parseExact(segment.exit_multiple);
    if (multiple === null || rationalSign(multiple) <= 0) {
      return invalid("invalid_segment_multiple", `segment ${segment.name} exit_multiple must be > 0`);
    }
    let base: ExactRational | null;
    switch (segment.metric) {
      case "revenue":
        base = parseExact(segment.revenue);
        break;
      case "ebit":
        base = parseExact(segment.operating_income);
        break;
      case "ebitda":
        base = parseExact(segment.ebitda);
        break;
      default: {
        const unknownMetric: never = segment.metric;
        return invalid("invalid_segment_metric", `unsupported segment metric ${JSON.stringify(unknownMetric)}`);
      }
    }
    if (base === null || rationalSign(base) < 0) {
      return invalid("invalid_segment_base", `segment ${segment.name} requires a non-negative ${segment.metric} value`);
    }
    const ev = mul(base, multiple);
    if (ev === null) return declined("numeric_limit_exceeded", `segment ${segment.name} valuation exceeded exact-arithmetic limits`);
    grossEv = add(grossEv, ev);
    parsedSegments.push({ name: segment.name.trim(), metric: segment.metric, base, multiple, ev });
  }

  const overheadDeduction = mul(overhead, overheadMultiple);
  const netEv = sub(grossEv, overheadDeduction);
  const impliedEquity = add(netEv, netCash);
  const vps = div(impliedEquity, shares);
  const priceGap = mul(div(sub(vps, currentPrice), currentPrice), HUNDRED);
  if (!grossEv || !overheadDeduction || !netEv || !impliedEquity || !vps || !priceGap) {
    return declined("numeric_limit_exceeded", "SOTP calculation exceeded exact-arithmetic limits");
  }

  const segments: SotpSegmentValuation[] = parsedSegments.map((seg) => {
    const share = rationalSign(grossEv) > 0 ? div(seg.ev, grossEv) : null;
    return {
      name: seg.name,
      metric: seg.metric,
      base_value: dv("reported_fact", `${seg.name} ${seg.metric}`, seg.base, "currency", currency),
      exit_multiple: dv("analyst_assumption", `${seg.name} exit multiple`, seg.multiple, "multiple", currency),
      implied_ev: dv("deterministic_result", `${seg.name} implied EV`, seg.ev, "currency", currency),
      share_of_gross_ev: share === null ? null : dv("deterministic_result", `${seg.name} share of gross EV`, share, "percent", currency),
    };
  });

  const reportedFacts: DriverValue[] = [
    ...segments.map((seg) => seg.base_value),
    ...commonReportedFacts(common),
  ];
  const analystAssumptions: DriverValue[] = [
    ...segments.map((seg) => seg.exit_multiple),
    ...(rationalSign(overhead) > 0 ? [dv("analyst_assumption", "Corporate overhead", overhead, "currency", currency)] : []),
    ...(rationalSign(overhead) > 0 && compareRationals(overheadMultiple, ONE) !== 0
      ? [dv("analyst_assumption", "Corporate overhead capitalization multiple", overheadMultiple, "multiple", currency)]
      : []),
  ];

  return {
    status: "ok",
    model_version: DRIVER_MODEL_VERSION,
    mode: "sotp",
    ...(req.company ? { company: req.company } : {}),
    currency,
    inputs: { reported_facts: reportedFacts, analyst_assumptions: analystAssumptions },
    segments,
    gross_ev: dv("deterministic_result", "SOTP gross enterprise value", grossEv, "currency", currency),
    corporate_overhead_deduction: dv("deterministic_result", "Corporate overhead deduction", overheadDeduction, "currency", currency),
    net_ev: dv("deterministic_result", "SOTP net enterprise value", netEv, "currency", currency),
    net_cash_bridge: dv("reported_fact", "Net cash / (debt) bridge", netCash, "currency", currency),
    implied_equity_value: dv("deterministic_result", "SOTP implied equity value", impliedEquity, "currency", currency),
    value_per_share: dv("deterministic_result", "SOTP value per share", vps, "per_share", currency),
    price_gap: dvPercentValue("deterministic_result", "Conditional price gap (V - P) / P", priceGap),
  };
}

function computeNormalizedMidcycle(req: NormalizedMidcycleRequest): NormalizedMidcycleResult | DriverModelDecline {
  const common = parseCommonBalance(req);
  if ("status" in common) return common;
  const { shares, netCash, currentPrice, currency } = common;
  const normRev = parseExact(req.normalized_revenue);
  if (normRev === null || rationalSign(normRev) <= 0) return invalid("invalid_normalized_revenue", "normalized_revenue must be > 0");
  if (req.margin_metric !== "operating_margin" && req.margin_metric !== "ebitda_margin") {
    return invalid("invalid_margin_metric", "margin_metric must be 'operating_margin' or 'ebitda_margin'");
  }
  const margin = parseExact(req.midcycle_margin);
  if (margin === null || rationalSign(margin) <= 0 || compareRationals(margin, ONE) > 0) {
    return invalid("invalid_midcycle_margin", "midcycle_margin must be in (0, 1]");
  }
  const multiple = parseExact(req.target_multiple);
  if (multiple === null || rationalSign(multiple) <= 0) return invalid("invalid_target_multiple", "target_multiple must be > 0");

  const earnings = mul(normRev, margin);
  const impliedEv = mul(earnings, multiple);
  const impliedEquity = add(impliedEv, netCash);
  const vps = div(impliedEquity, shares);
  const priceGap = mul(div(sub(vps, currentPrice), currentPrice), HUNDRED);
  if (!earnings || !impliedEv || !impliedEquity || !vps || !priceGap) {
    return declined("numeric_limit_exceeded", "normalized mid-cycle calculation exceeded exact-arithmetic limits");
  }

  const metricName = req.margin_metric === "operating_margin" ? "EBIT" : "EBITDA";
  const multipleLabel = req.margin_metric === "operating_margin" ? "Target EV/EBIT multiple" : "Target EV/EBITDA multiple";
  return {
    status: "ok",
    model_version: DRIVER_MODEL_VERSION,
    mode: "normalized_midcycle",
    ...(req.company ? { company: req.company } : {}),
    currency,
    inputs: {
      reported_facts: commonReportedFacts(common),
      analyst_assumptions: [
        dv("analyst_assumption", "Normalized mid-cycle revenue", normRev, "currency", currency),
        dv("analyst_assumption", `Mid-cycle ${req.margin_metric.replace("_", " ")}`, margin, "percent", currency),
        dv("analyst_assumption", multipleLabel, multiple, "multiple", currency),
      ],
    },
    normalized_earnings: dv("deterministic_result", `Normalized mid-cycle ${metricName}`, earnings, "currency", currency),
    implied_ev: dv("deterministic_result", "Normalized mid-cycle implied EV", impliedEv, "currency", currency),
    net_cash_bridge: dv("reported_fact", "Net cash / (debt) bridge", netCash, "currency", currency),
    implied_equity_value: dv("deterministic_result", "Normalized mid-cycle implied equity value", impliedEquity, "currency", currency),
    value_per_share: dv("deterministic_result", "Normalized mid-cycle value per share", vps, "per_share", currency),
    price_gap: dvPercentValue("deterministic_result", "Conditional price gap (V - P) / P", priceGap),
  };
}

// ---------------------------------------------------------------------------
// Bull / Base / Bear Risk/Reward Skew Calculator

export function computeRiskRewardSkew(req: RiskRewardSkewRequest): RiskRewardSkewResult {
  const currency = normCurrency(req.currency);
  const bull = parseExact(req.bull);
  const base = parseExact(req.base);
  const bear = parseExact(req.bear);
  const price = parseExact(req.current_price);
  if (bull === null || base === null || bear === null) {
    return { status: "invalid_arguments", reason_code: "invalid_scenario_values", text: "bull, base, and bear must be valid exact decimals" };
  }
  if (price === null || rationalSign(price) <= 0) {
    return { status: "invalid_arguments", reason_code: "invalid_price", text: "current_price must be a positive decimal" };
  }

  const bullGap = mul(div(sub(bull, price), price), HUNDRED)!;
  const baseGap = mul(div(sub(base, price), price), HUNDRED)!;
  const bearGap = mul(div(sub(bear, price), price), HUNDRED)!;

  let classification: SkewClassification;
  let skewRatio: DriverValue | null = null;
  let note: string | undefined;

  if (compareRationals(bull, base) < 0 || compareRationals(base, bear) < 0 || compareRationals(bull, bear) < 0) {
    classification = "inverted";
    note = "Scenario ordering is inverted (expected bull >= base >= bear); skew ratio is undefined.";
  } else if (compareRationals(bull, price) > 0 && compareRationals(price, bear) > 0) {
    classification = "bracketed";
    const ratio = div(sub(bull, price), sub(price, bear))!;
    skewRatio = dv("deterministic_result", "Risk/reward skew ratio (Bull - P) / (P - Bear)", ratio, "multiple", currency);
  } else if (compareRationals(bear, price) >= 0) {
    classification = "all_above_price";
    note = "All scenarios (including bear) are at or above current price; downside denominator is non-positive.";
  } else {
    classification = "all_below_price";
    note = "All scenarios (including bull) are at or below current price; upside numerator is non-positive.";
  }

  return {
    status: "ok",
    model_version: DRIVER_MODEL_VERSION,
    mode: "risk_reward_skew",
    classification,
    currency,
    inputs: {
      reported_facts: [dv("reported_fact", "Current share price", price, "per_share", currency)],
      analyst_assumptions: [
        dv("analyst_assumption", "Bull case value per share", bull, "per_share", currency),
        dv("analyst_assumption", "Base case value per share", base, "per_share", currency),
        dv("analyst_assumption", "Bear case value per share", bear, "per_share", currency),
      ],
    },
    bull_vs_price: dvPercentValue("deterministic_result", "Bull case vs current price (Bull - P) / P", bullGap),
    base_vs_price: dvPercentValue("deterministic_result", "Base case vs current price (Base - P) / P", baseGap),
    bear_vs_price: dvPercentValue("deterministic_result", "Bear case vs current price (Bear - P) / P", bearGap),
    skew_ratio: skewRatio,
    ...(note ? { note } : {}),
  };
}

// ---------------------------------------------------------------------------
// Dossier tool runner & [D#] tagger

type DossierOverrides = Readonly<{
  company: string;
  shares?: DecimalInput;
  net_cash?: DecimalInput;
  current_price?: DecimalInput;
  currency?: string;
}>;

export type DossierDriverModelRequest =
  | (Omit<OperatingDriversRequest, "base_revenue" | "shares" | "net_cash" | "current_price" | "currency"> & DossierOverrides & Readonly<{ base_revenue?: DecimalInput }>)
  | (Omit<SotpRequest, "shares" | "net_cash" | "current_price" | "currency"> & DossierOverrides)
  | (Omit<NormalizedMidcycleRequest, "shares" | "net_cash" | "current_price" | "currency"> & DossierOverrides)
  | (Omit<RiskRewardSkewRequest, "current_price" | "currency"> & Readonly<{ mode: "risk_reward_skew"; company: string; current_price?: DecimalInput; currency?: string }>);

export type DriverModelToolOutput =
  | Readonly<{
    status: "ok";
    company: string;
    issuer_id: string;
    as_of: string;
    provenance: DerivedProvenance;
    result: OperatingDriversResult | SotpResult | NormalizedMidcycleResult | Extract<RiskRewardSkewResult, { status: "ok" }>;
  }>
  | DriverModelDecline;

function findDossierCompany(dossier: TurnDossier, name: unknown): CompanyDossier | undefined {
  if (typeof name !== "string" || name.trim() === "") return undefined;
  const wanted = name.trim().toLowerCase();
  return dossier.companies.find((entry) => {
    const profile = entry.profile.status === "ok" ? entry.profile.data : null;
    return [entry.company, entry.issuer_id, profile?.ticker, profile?.legal_name].some((known) => known?.toLowerCase() === wanted);
  });
}

function numericFromEntry(dossier: TurnDossier, id: string | undefined): string | undefined {
  if (!id) return undefined;
  const entry = dossier.entries.get(id);
  return entry && entry.kind !== "claim" ? entry.numeric_value : undefined;
}

function collectProvenance(
  dossier: TurnDossier,
  parts: ReadonlyArray<DerivedProvenance | undefined>,
  entryIds: ReadonlyArray<string | undefined>,
): DerivedProvenance {
  const factIds = new Set<string>();
  const sourceIds = new Set<string>();
  const bindings = new Map<string, DerivedEntry["bindings"][number]>();
  const addPart = (part: DerivedProvenance | undefined) => {
    if (!part) return;
    for (const fid of part.operand_fact_ids) factIds.add(fid);
    for (const sid of part.source_ids) sourceIds.add(sid);
    for (const binding of part.bindings) bindings.set(binding.fact_id, binding);
  };
  for (const part of parts) addPart(part);
  for (const id of entryIds) {
    if (!id) continue;
    const entry = dossier.entries.get(id);
    if (!entry || entry.kind === "claim") continue;
    if (entry.kind === "fact") {
      factIds.add(entry.fact_id);
      sourceIds.add(entry.source_id);
      bindings.set(entry.binding.fact_id, entry.binding);
    } else if (entry.kind === "derived") {
      addPart(entry);
    } else {
      for (const sid of entry.source_ids) sourceIds.add(sid);
    }
  }
  return { operand_fact_ids: [...factIds], source_ids: [...sourceIds], bindings: [...bindings.values()] };
}

export function runDriverModelTool(dossier: TurnDossier, request: DossierDriverModelRequest): DriverModelToolOutput {
  if (!request || typeof request !== "object") return invalid("invalid_request", "request must be an object");
  const company = findDossierCompany(dossier, request.company);
  if (!company) return invalid("not_in_dossier", `${String(request.company ?? "")} is not in the turn dossier; load it first with get_company_dossier`);

  const val = company.valuation.status === "ok" ? company.valuation.data : null;
  const annual = company.annual_financials.status === "ok" ? company.annual_financials.data[0] : undefined;
  const currency = normCurrency(request.currency ?? val?.inputs?.currency ?? "USD");

  const priceId = val?.values.price;
  const sharesId = val?.values.shares ?? annual?.values.diluted_shares;
  const netCashId = annual?.values.net_cash;
  const revId = annual?.values.revenue;
  const opMarginId = annual?.values.operating_margin;

  const currentPrice = request.current_price ?? val?.inputs?.price ?? numericFromEntry(dossier, priceId);
  const shares = ("shares" in request ? request.shares : undefined) ?? val?.inputs?.shares ?? numericFromEntry(dossier, sharesId);
  const netCash = ("net_cash" in request ? request.net_cash : undefined) ?? val?.inputs?.net_cash ?? numericFromEntry(dossier, netCashId);
  const provenance = collectProvenance(dossier, [val?.provenance, val?.base_rate_provenance], [priceId, sharesId, netCashId, revId, opMarginId]);

  const wrap = (result: OperatingDriversResult | SotpResult | NormalizedMidcycleResult | Extract<RiskRewardSkewResult, { status: "ok" }>): DriverModelToolOutput =>
    ({ status: "ok", company: company.company, issuer_id: company.issuer_id, as_of: dossier.as_of, provenance, result });

  if (currentPrice === undefined) return declined("missing_price", `current_price is not on file for ${company.company}`);
  if (request.mode === "risk_reward_skew") {
    const skew = computeRiskRewardSkew({ bull: request.bull, base: request.base, bear: request.bear, current_price: currentPrice, currency });
    return skew.status === "ok" ? wrap(skew) : skew;
  }
  if (shares === undefined) return declined("missing_shares", `shares is not on file for ${company.company}`);
  if (netCash === undefined) return declined("missing_net_cash", `net_cash is not on file for ${company.company}`);

  const common = { company: company.company, shares, net_cash: netCash, current_price: currentPrice, currency };
  let computed: DriverModelResult;
  if (request.mode === "operating_drivers") {
    const baseRevenue = request.base_revenue ?? val?.inputs?.revenue ?? numericFromEntry(dossier, revId);
    if (baseRevenue === undefined) return declined("missing_base_revenue", `base_revenue is not on file for ${company.company}`);
    let baseMargin = request.base_operating_margin;
    if (baseMargin === undefined && opMarginId !== undefined) {
      const marginPct = parseExact(numericFromEntry(dossier, opMarginId));
      if (marginPct !== null) baseMargin = decimalText(div(marginPct, HUNDRED)!);
    }
    computed = computeDriverModel({ ...request, ...common, base_revenue: baseRevenue, ...(baseMargin !== undefined ? { base_operating_margin: baseMargin } : {}) });
  } else {
    computed = computeDriverModel({ ...request, ...common });
  }
  return computed.status === "ok" ? wrap(computed) : computed;
}

export type TaggedDriverModelResult = Readonly<{
  dossier: TurnDossier;
  result: JsonObject & {
    value_per_share_tag?: string;
    price_gap_tag?: string;
    implied_irr_tag?: string;
    skew_ratio_tag?: string;
  };
}>;

/**
 * Registers every deterministic output figure of a driver model or risk/reward skew run into the
 * TurnDossier as [D#] entries with explicit ADR 0005 provenance ("deterministic_result from
 * analyst_assumption" + underlying reported-fact bindings), returning the updated dossier and
 * JSON payload with sibling `*_tag` fields.
 */
export function tagDriverModel(
  dossier: TurnDossier,
  output: Extract<DriverModelToolOutput, { status: "ok" }>,
): TaggedDriverModelResult {
  const period = `driver model as of ${output.as_of.slice(0, 10)}`;
  const entries: Array<Unnumbered<DerivedEntry>> = [];
  const walk = (tag: (value: DriverValue, formulaDetail: string) => string): JsonObject => {
    const res = output.result;
    if (res.mode === "operating_drivers") {
      return {
        ...res,
        years: res.years.map((y) => ({
          ...y,
          revenue_tag: tag(y.revenue, `projected Year-${y.year} revenue`),
          ebit_tag: tag(y.ebit, `projected Year-${y.year} EBIT`),
          ebitda_tag: tag(y.ebitda, `projected Year-${y.year} EBITDA`),
          fcf_tag: tag(y.fcf, `projected Year-${y.year} FCF`),
          fcf_less_sbc_tag: tag(y.fcf_less_sbc, `projected Year-${y.year} FCF less SBC`),
        })),
        terminal_ev_tag: tag(res.terminal_ev, `Year-${res.horizon_years} terminal value on ${res.exit_metric}`),
        pv_cash_flows_tag: tag(res.pv_cash_flows, `PV of Year-1..Year-${res.horizon_years} cash flows`),
        pv_exit_value_tag: tag(res.pv_exit_value, "PV of terminal exit value"),
        implied_equity_value_tag: tag(res.implied_equity_value, "PV(cash flows) + PV(exit value) + net cash"),
        value_per_share_tag: tag(res.value_per_share, "implied equity value / shares"),
        price_gap_tag: tag(res.price_gap, "(implied value per share - current price) / current price"),
        ...(res.implied_irr.status === "ok"
          ? { implied_irr_tag: tag(res.implied_irr.irr, "bisection solver over discount rate r where V(r) = P") }
          : {}),
      } as unknown as JsonObject;
    }
    if (res.mode === "sotp") {
      return {
        ...res,
        segments: res.segments.map((seg) => ({
          ...seg,
          implied_ev_tag: tag(seg.implied_ev, `SOTP segment ${seg.name} ${seg.metric} * exit multiple`),
          ...(seg.share_of_gross_ev ? { share_of_gross_ev_tag: tag(seg.share_of_gross_ev, `SOTP segment ${seg.name} share of gross EV`) } : {}),
        })),
        gross_ev_tag: tag(res.gross_ev, "sum of SOTP segment EVs"),
        net_ev_tag: tag(res.net_ev, "gross EV - corporate overhead deduction"),
        implied_equity_value_tag: tag(res.implied_equity_value, "SOTP net EV + net cash"),
        value_per_share_tag: tag(res.value_per_share, "SOTP implied equity value / shares"),
        price_gap_tag: tag(res.price_gap, "(SOTP value per share - current price) / current price"),
      } as unknown as JsonObject;
    }
    if (res.mode === "normalized_midcycle") {
      return {
        ...res,
        normalized_earnings_tag: tag(res.normalized_earnings, "normalized mid-cycle revenue * mid-cycle margin"),
        implied_ev_tag: tag(res.implied_ev, "normalized earnings * target multiple"),
        implied_equity_value_tag: tag(res.implied_equity_value, "implied EV + net cash"),
        value_per_share_tag: tag(res.value_per_share, "normalized mid-cycle implied equity value / shares"),
        price_gap_tag: tag(res.price_gap, "(normalized mid-cycle value per share - current price) / current price"),
      } as unknown as JsonObject;
    }
    return {
      ...res,
      bull_vs_price_tag: tag(res.bull_vs_price, "(bull value per share - current price) / current price"),
      base_vs_price_tag: tag(res.base_vs_price, "(base value per share - current price) / current price"),
      bear_vs_price_tag: tag(res.bear_vs_price, "(bear value per share - current price) / current price"),
      ...(res.skew_ratio ? { skew_ratio_tag: tag(res.skew_ratio, "(bull - price) / (price - bear)") } : {}),
    } as unknown as JsonObject;
  };

  walk((value, formulaDetail) => {
    entries.push({
      kind: "derived",
      company: output.company,
      issuer_id: output.issuer_id,
      label: `${value.label} (${value.kind})`,
      period,
      value_text: value.value_text,
      numeric_value: value.numeric_value,
      unit: value.unit,
      formula: `${DRIVER_MODEL_VERSION} [${value.kind} from analyst_assumption]: ${formulaDetail}`,
      primary_fact_id: null,
      ...output.provenance,
    });
    return "";
  });
  const extended = extendTurnDossier(dossier, { derived: entries });
  const ids = extended.derived.values();
  return {
    dossier: extended.dossier,
    result: walk(() => ids.next().value!) as TaggedDriverModelResult["result"],
  };
}
