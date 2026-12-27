// Deterministic driver-based valuation, SOTP, normalized mid-cycle, and risk/reward skew
// engine in exact rational arithmetic, for Pod IC (ADR 0007). Every input carries its ADR 0005
// kind and every model-supplied input its basis; the required return is the owner's fixed setting.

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
  type DossierEntry,
  type DossierUnit,
  type TurnDossier,
  type Unnumbered,
} from "./dossier.ts";
import { REQUIRED_RETURN } from "./valuation-tool.ts";
import { buildPeerCompSheet, CALENDAR_DAYS_APART, PEER_COMP_SHEET_VERSION, type CompCell, type PeerCompMetricKey, type PeerCompSheet } from "./peer-comp-sheet.ts";
import type { JsonObject } from "../../shared/src/json.ts";

export const DRIVER_MODEL_TOOL = "run_driver_model";
export const DRIVER_MODEL_VERSION = "driver_model.v1";

export type DriverValueKind = "reported_fact" | "market_observation" | "owner_policy" | "analyst_assumption" | "deterministic_result";
export type DecimalInput = number | string;
export type ExitMetric = "ev_to_ebitda" | "ev_to_ebit" | "ev_to_fcf";
export type SotpMetric = "revenue" | "ebit";
export type MidcycleMarginMetric = "operating_margin" | "ebitda_margin";

export type DriverValue = Readonly<{
  kind: DriverValueKind;
  label: string;
  value_text: string;
  numeric_value: string;
  unit: DossierUnit;
  // What an agent assumption rests on: "judgment", or the cited range it was anchored to.
  basis?: string;
}>;

// An input and what it is: a dossier figure, or an agent assumption with its basis.
export type Given = Readonly<{ value: DecimalInput; kind: "reported_fact" | "market_observation" | "analyst_assumption"; basis?: string }>;

type CommonBalanceRequest = Readonly<{
  company?: string;
  shares: Given;
  net_cash: Given;
  current_price: Given;
  currency?: string;
}>;

type CommonResultBase = Readonly<{
  status: "ok";
  model_version: typeof DRIVER_MODEL_VERSION;
  company?: string;
  currency: string;
  inputs: ReadonlyArray<DriverValue>;
  implied_equity_value: DriverValue;
  value_per_share: DriverValue;
  price_gap: DriverValue;
}>;

export type OperatingDriversRequest = CommonBalanceRequest & Readonly<{
  mode: "operating_drivers";
  horizon_years?: 3 | 5;
  base_revenue: Given;
  base_operating_margin?: Given;
  revenue_growth: DecimalInput | ReadonlyArray<DecimalInput>;
  target_operating_margin: DecimalInput;
  operating_margin_fade?: "linear" | "flat";
  da_pct_revenue: DecimalInput;
  capex_pct_revenue: DecimalInput;
  cash_tax_rate: DecimalInput;
  sbc_pct_revenue?: DecimalInput;
  annual_share_dilution?: DecimalInput;
  deduct_sbc_from_fcf?: boolean;
  exit_metric: ExitMetric;
  exit_multiple: Given;
}>;

export type SotpSegmentInput = Readonly<{
  name: string;
  metric: SotpMetric;
  base: Given;
  exit_multiple: Given;
}>;

export type SotpRequest = CommonBalanceRequest & Readonly<{
  mode: "sotp";
  segments: ReadonlyArray<SotpSegmentInput>;
  corporate_overhead?: DecimalInput;
  corporate_overhead_multiple?: Given;
}>;

export type NormalizedMidcycleRequest = CommonBalanceRequest & Readonly<{
  mode: "normalized_midcycle";
  normalized_revenue: DecimalInput;
  margin_metric: MidcycleMarginMetric;
  midcycle_margin: DecimalInput;
  target_multiple: Given;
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
    inputs: ReadonlyArray<DriverValue>;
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
// The owner's required return (ADR 0006); the agent never picks the rate it discounts at.
const REQUIRED = parseExact(REQUIRED_RETURN)!;
const JUDGMENT = "judgment";
// The driver FCF: no working-capital line is modelled, so a working-capital build or release is not in it.
const FCF_BASIS = "NOPAT + D&A − capex; excludes working-capital change";

type Nullable = ExactRational | null;
const lift = (op: (a: ExactRational, b: ExactRational) => Nullable) => (a: Nullable, b: Nullable): Nullable =>
  a === null || b === null ? null : op(a, b);
const add = lift(addRationals);
const sub = lift(subtractRationals);
const mul = lift(multiplyRationals);
const div = lift(divideRationals);

const invalid = (reason_code: string, text: string): DriverModelDecline => ({ status: "invalid_arguments", reason_code, text });
const declined = (reason_code: string, text: string): DriverModelDecline => ({ status: "declined", reason_code, text });

function dv(kind: DriverValueKind, label: string, value: ExactRational, unit: DossierUnit, currency = "USD", basis?: string): DriverValue {
  const shown = unit === "percent" ? mul(value, HUNDRED)! : value;
  const numeric = unit === "percent" ? canonicalDecimalString(roundRational(shown, 10)) : decimalText(shown);
  return {
    kind,
    label,
    value_text: displayValue(shown, unit, currency),
    numeric_value: numeric,
    unit,
    ...(basis ? { basis } : {}),
  };
}

// An agent assumption the agent chose by judgment.
const assumed = (label: string, value: ExactRational, unit: DossierUnit, currency = "USD") => dv("analyst_assumption", label, value, unit, currency, JUDGMENT);
const givenValue = (label: string, input: Given, value: ExactRational, unit: DossierUnit, currency: string) => dv(input.kind, label, value, unit, currency, input.basis);
const requiredReturnInput = () => dv("owner_policy", "Required return", REQUIRED, "percent", "USD", "the owner's fixed setting (ADR 0006)");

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

type CommonBalance = Readonly<{ shares: ExactRational; netCash: ExactRational; currentPrice: ExactRational; currency: string; inputs: ReadonlyArray<DriverValue> }>;

function parseCommonBalance(req: CommonBalanceRequest): CommonBalance | DriverModelDecline {
  const currency = normCurrency(req.currency);
  const shares = parseExact(req.shares?.value);
  if (shares === null || rationalSign(shares) <= 0) return invalid("invalid_shares", "shares must be a positive decimal");
  const netCash = parseExact(req.net_cash?.value);
  if (netCash === null) return invalid("invalid_net_cash", "net_cash must be a valid decimal");
  const currentPrice = parseExact(req.current_price?.value);
  if (currentPrice === null || rationalSign(currentPrice) <= 0) return invalid("invalid_price", "current_price must be a positive decimal");
  return {
    shares,
    netCash,
    currentPrice,
    currency,
    inputs: [
      givenValue("Shares", req.shares, shares, "shares", currency),
      givenValue("Net cash / (debt)", req.net_cash, netCash, "currency", currency),
      givenValue("Current share price", req.current_price, currentPrice, "per_share", currency),
    ],
  };
}

function positiveMultiple(input: Given | undefined, label: string): ExactRational | DriverModelDecline {
  const multiple = parseExact(input?.value);
  return multiple === null || rationalSign(multiple) <= 0 ? invalid("invalid_multiple", `${label} must be > 0`) : multiple;
}
const isDecline = (value: unknown): value is DriverModelDecline =>
  typeof value === "object" && value !== null && "status" in value && "reason_code" in value;

function computeOperatingDrivers(req: OperatingDriversRequest): OperatingDriversResult | DriverModelDecline {
  const horizon = req.horizon_years ?? 5;
  if (horizon !== 3 && horizon !== 5) return invalid("invalid_horizon", "horizon_years must be 3 or 5");
  const common = parseCommonBalance(req);
  if ("status" in common) return common;
  const { shares: shares0, netCash, currentPrice, currency } = common;

  const baseRevenue = parseExact(req.base_revenue?.value);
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

  const baseMargin = req.base_operating_margin !== undefined ? parseExact(req.base_operating_margin.value) : null;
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
  const exitMultiple = positiveMultiple(req.exit_multiple, "exit_multiple");
  if (isDecline(exitMultiple)) return exitMultiple;
  if (!(["ev_to_ebitda", "ev_to_ebit", "ev_to_fcf"] as const).includes(req.exit_metric)) {
    return invalid("invalid_exit_metric", "exit_metric must be ev_to_ebitda, ev_to_ebit, or ev_to_fcf");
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
      revenue_growth: assumed(`Year-${t} revenue growth`, g, "percent", currency),
      operating_margin: dv(fade === "flat" ? "analyst_assumption" : "deterministic_result", `Year-${t} operating margin`, margin, "percent", currency, fade === "flat" ? JUDGMENT : undefined),
      revenue: dv("deterministic_result", `Year-${t} revenue`, rev, "currency", currency),
      ebit: dv("deterministic_result", `Year-${t} EBIT`, ebit, "currency", currency),
      da: dv("deterministic_result", `Year-${t} D&A`, da, "currency", currency),
      ebitda: dv("deterministic_result", `Year-${t} EBITDA`, ebitda, "currency", currency),
      capex: dv("deterministic_result", `Year-${t} CapEx`, capex, "currency", currency),
      cash_tax: dv("deterministic_result", `Year-${t} cash tax`, tax, "currency", currency),
      nopat: dv("deterministic_result", `Year-${t} NOPAT`, nopat, "currency", currency),
      fcf: dv("deterministic_result", `Year-${t} FCF (${FCF_BASIS})`, fcf, "currency", currency),
      sbc: dv("deterministic_result", `Year-${t} SBC`, sbc, "currency", currency),
      fcf_less_sbc: dv("deterministic_result", `Year-${t} FCF less SBC (${FCF_BASIS})`, fcfLessSbc, "currency", currency),
      shares: dv("deterministic_result", `Year-${t} shares`, sharesT, "shares", currency),
    });

    prevRev = rev;
    prevShares = sharesT;
    finalEbit = ebit;
    finalEbitda = ebitda;
    finalFcf = cfForValuation;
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

  const atRequired = discountAt(REQUIRED);
  if (atRequired === null) return declined("numeric_limit_exceeded", "discounting exceeded exact-arithmetic limits");

  const pvCashFlows = mul(atRequired.pvCfPerShare, shares0);
  const pvExitValue = mul(atRequired.pvExitPerShare, shares0);
  const impliedEquity = mul(atRequired.vps, shares0);
  const priceGap = mul(div(sub(atRequired.vps, currentPrice), currentPrice), HUNDRED);
  if (pvCashFlows === null || pvExitValue === null || impliedEquity === null || priceGap === null) {
    return declined("numeric_limit_exceeded", "valuation outputs exceeded exact-arithmetic limits");
  }

  const impliedIrr = solveImpliedIrr(discountAt, currentPrice, projectedCashFlowsPerShare);

  const inputs: DriverValue[] = [
    givenValue("Base revenue", req.base_revenue, baseRevenue, "currency", currency),
    ...(fade === "linear" ? [givenValue("Base operating margin", req.base_operating_margin!, baseMargin!, "percent", currency)] : []),
    ...common.inputs,
    requiredReturnInput(),
    ...(Array.isArray(req.revenue_growth)
      ? growths.map((g, idx) => assumed(`Year-${idx + 1} revenue growth`, g, "percent", currency))
      : [assumed("Annual revenue growth", growths[0]!, "percent", currency)]),
    assumed("Target operating margin", targetMargin, "percent", currency),
    assumed("D&A % of revenue", daPct, "percent", currency),
    assumed("CapEx % of revenue", capexPct, "percent", currency),
    assumed("Cash tax rate", taxRate, "percent", currency),
    ...(rationalSign(sbcPct) > 0 ? [assumed("SBC % of revenue", sbcPct, "percent", currency)] : []),
    ...(rationalSign(dilution) > 0 ? [assumed("Annual share dilution", dilution, "percent", currency)] : []),
    givenValue(`Exit multiple (${req.exit_metric})`, req.exit_multiple, exitMultiple, "multiple", currency),
  ];

  return {
    status: "ok",
    model_version: DRIVER_MODEL_VERSION,
    mode: "operating_drivers",
    ...(req.company ? { company: req.company } : {}),
    currency,
    horizon_years: horizon,
    exit_metric: req.exit_metric,
    inputs,
    years,
    terminal_ev: dv("deterministic_result", `Year-${horizon} terminal value (${req.exit_metric})`, terminalEv, "currency", currency),
    pv_cash_flows: dv("deterministic_result", `PV of Year-1..Year-${horizon} cash flows`, pvCashFlows, "currency", currency),
    pv_exit_value: dv("deterministic_result", "PV of terminal exit value", pvExitValue, "currency", currency),
    implied_equity_value: dv("deterministic_result", "Implied equity value", impliedEquity, "currency", currency),
    value_per_share: dv("deterministic_result", "Implied value per share", atRequired.vps, "per_share", currency),
    price_gap: dvPercentValue("deterministic_result", "Conditional price gap (V - P) / P", priceGap),
    implied_irr: impliedIrr,
  };
}

function solveImpliedIrr(
  discountAt: (rate: ExactRational) => Readonly<{ vps: ExactRational }> | null,
  currentPrice: ExactRational,
  cashFlows: ReadonlyArray<ExactRational>,
): ImpliedIrrResult {
  // With every flow non-negative (the exit value is positive), V(r) falls as r rises, so one root at most. A negative
  // year can make V dip and recover between the bracket's ends, which comparing the ends cannot see.
  if (cashFlows.some((flow) => rationalSign(flow) < 0)) {
    return { status: "declined", reason_code: "non_monotonic", text: "A projected year's cash flow is negative, so value need not fall as the discount rate rises and no single IRR applies." };
  }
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
  const common = parseCommonBalance(req);
  if ("status" in common) return common;
  const { shares, netCash, currentPrice, currency } = common;

  const overhead = req.corporate_overhead !== undefined ? parseExact(req.corporate_overhead) : ZERO;
  if (overhead === null || rationalSign(overhead) < 0) return invalid("invalid_corporate_overhead", "corporate_overhead must be >= 0");
  const overheadMultiple = rationalSign(overhead) > 0 ? positiveMultiple(req.corporate_overhead_multiple, "corporate_overhead_multiple") : ZERO;
  if (isDecline(overheadMultiple)) return overheadMultiple;

  const parsedSegments: Array<{ input: SotpSegmentInput; name: string; base: ExactRational; multiple: ExactRational; ev: ExactRational }> = [];
  let grossEv: ExactRational | null = ZERO;

  for (const segment of req.segments) {
    if (!segment || typeof segment.name !== "string" || segment.name.trim() === "") {
      return invalid("invalid_segment_name", "each segment must have a non-empty name");
    }
    if (segment.metric !== "revenue" && segment.metric !== "ebit") {
      return invalid("invalid_segment_metric", `segment ${segment.name} metric must be revenue or ebit`);
    }
    const multiple = positiveMultiple(segment.exit_multiple, `segment ${segment.name} exit_multiple`);
    if (isDecline(multiple)) return multiple;
    const base = parseExact(segment.base?.value);
    if (base === null || rationalSign(base) < 0) {
      return invalid("invalid_segment_base", `segment ${segment.name} requires a non-negative ${segment.metric} value`);
    }
    const ev = mul(base, multiple);
    if (ev === null) return declined("numeric_limit_exceeded", `segment ${segment.name} valuation exceeded exact-arithmetic limits`);
    grossEv = add(grossEv, ev);
    parsedSegments.push({ input: segment, name: segment.name.trim(), base, multiple, ev });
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
      metric: seg.input.metric,
      base_value: givenValue(`${seg.name} ${seg.input.metric}`, seg.input.base, seg.base, "currency", currency),
      exit_multiple: givenValue(`${seg.name} exit multiple (EV/${seg.input.metric})`, seg.input.exit_multiple, seg.multiple, "multiple", currency),
      implied_ev: dv("deterministic_result", `${seg.name} implied EV`, seg.ev, "currency", currency),
      share_of_gross_ev: share === null ? null : dv("deterministic_result", `${seg.name} share of gross EV`, share, "percent", currency),
    };
  });

  const inputs: DriverValue[] = [
    ...segments.flatMap((seg) => [seg.base_value, seg.exit_multiple]),
    ...common.inputs,
    ...(rationalSign(overhead) > 0
      ? [assumed("Corporate overhead", overhead, "currency", currency), givenValue("Corporate overhead multiple (EV/EBIT)", req.corporate_overhead_multiple!, overheadMultiple, "multiple", currency)]
      : []),
  ];

  return {
    status: "ok",
    model_version: DRIVER_MODEL_VERSION,
    mode: "sotp",
    ...(req.company ? { company: req.company } : {}),
    currency,
    inputs,
    segments,
    gross_ev: dv("deterministic_result", "SOTP gross enterprise value", grossEv, "currency", currency),
    corporate_overhead_deduction: dv("deterministic_result", "Corporate overhead deduction", overheadDeduction, "currency", currency),
    net_ev: dv("deterministic_result", "SOTP net enterprise value", netEv, "currency", currency),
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
  const multiple = positiveMultiple(req.target_multiple, "target_multiple");
  if (isDecline(multiple)) return multiple;

  const earnings = mul(normRev, margin);
  const impliedEv = mul(earnings, multiple);
  const impliedEquity = add(impliedEv, netCash);
  const vps = div(impliedEquity, shares);
  const priceGap = mul(div(sub(vps, currentPrice), currentPrice), HUNDRED);
  if (!earnings || !impliedEv || !impliedEquity || !vps || !priceGap) {
    return declined("numeric_limit_exceeded", "normalized mid-cycle calculation exceeded exact-arithmetic limits");
  }

  const metricName = req.margin_metric === "operating_margin" ? "EBIT" : "EBITDA";
  return {
    status: "ok",
    model_version: DRIVER_MODEL_VERSION,
    mode: "normalized_midcycle",
    ...(req.company ? { company: req.company } : {}),
    currency,
    inputs: [
      ...common.inputs,
      assumed("Normalized mid-cycle revenue", normRev, "currency", currency),
      assumed(`Mid-cycle ${req.margin_metric.replace("_", " ")}`, margin, "percent", currency),
      givenValue(`Target EV/${metricName} multiple`, req.target_multiple, multiple, "multiple", currency),
    ],
    normalized_earnings: dv("deterministic_result", `Normalized mid-cycle ${metricName}`, earnings, "currency", currency),
    implied_ev: dv("deterministic_result", "Normalized mid-cycle implied EV", impliedEv, "currency", currency),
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
    inputs: [
      dv("market_observation", "Current share price", price, "per_share", currency),
      assumed("Bull case value per share", bull, "per_share", currency),
      assumed("Base case value per share", base, "per_share", currency),
      assumed("Bear case value per share", bear, "per_share", currency),
    ],
    bull_vs_price: dvPercentValue("deterministic_result", "Bull case vs current price (Bull - P) / P", bullGap),
    base_vs_price: dvPercentValue("deterministic_result", "Base case vs current price (Base - P) / P", baseGap),
    bear_vs_price: dvPercentValue("deterministic_result", "Bear case vs current price (Bear - P) / P", bearGap),
    skew_ratio: skewRatio,
    ...(note ? { note } : {}),
  };
}

// ---------------------------------------------------------------------------
// Dossier tool runner & [D#] tagger

// What the model may override: a filed figure it replaces is then its assumption and binds no fact.
type DossierOverrides = Readonly<{ company: string; shares?: DecimalInput; net_cash?: DecimalInput }>;

export type DossierDriverModelRequest =
  | (Omit<OperatingDriversRequest, "base_revenue" | "base_operating_margin" | "exit_multiple" | keyof CommonBalanceRequest> & DossierOverrides & Readonly<{
    base_revenue?: DecimalInput;
    base_operating_margin?: DecimalInput;
    exit_multiple: DecimalInput;
  }>)
  | (Omit<SotpRequest, "segments" | "corporate_overhead_multiple" | keyof CommonBalanceRequest> & DossierOverrides & Readonly<{
    segments: ReadonlyArray<Readonly<{ name: string; metric: SotpMetric; exit_multiple: DecimalInput }>>;
    corporate_overhead_multiple?: DecimalInput;
  }>)
  | (Omit<NormalizedMidcycleRequest, "target_multiple" | keyof CommonBalanceRequest> & DossierOverrides & Readonly<{ target_multiple: DecimalInput }>)
  | (Omit<RiskRewardSkewRequest, "current_price" | "currency"> & Readonly<{ mode: "risk_reward_skew"; company: string }>);

// One end of the peer range an exit multiple was anchored to: the peer comp sheet's cell.
export type AnchorEnd = Readonly<{ company: string; issuer_id: string; value_text: string; numeric_value: string; period: string; tag?: string; formula?: string; provenance: DerivedProvenance }>;
export type MultipleAnchor = Readonly<{ applies_to: string; metric: string; peers: number; low: AnchorEnd; high: AnchorEnd }>;

// An input a run may read from the dossier; a segment by its name on file.
export type InputOnFile = "price" | "shares" | "net_cash" | "base_revenue" | "base_operating_margin" | `segment:${string}`;

export type DriverModelToolOutput =
  | Readonly<{
    status: "ok";
    company: string;
    issuer_id: string;
    as_of: string;
    // The dossier entry each input on file was read from: an override reads none, so binds nothing.
    inputs_read: Readonly<Partial<Record<InputOnFile, string>>>;
    anchors: ReadonlyArray<MultipleAnchor>;
    result: OperatingDriversResult | SotpResult | NormalizedMidcycleResult | Extract<RiskRewardSkewResult, { status: "ok" }>;
  }>
  | DriverModelDecline;

// The peer multiple each exit multiple is anchored to (ADR 0007), only where both sides measure the same thing (#975).
const EXIT_ANCHOR: Readonly<Record<Exclude<ExitMetric, "ev_to_fcf">, PeerCompMetricKey>> = { ev_to_ebitda: "ev_to_ltm_ebitda", ev_to_ebit: "ev_to_ltm_ebit" };
// The peers' EV / LTM FCF takes operating cash flow, working capital included, so it does not measure the driver FCF.
const FCF_EXIT_BASIS = "judgment; no peer anchor: the driver FCF (NOPAT + D&A − capex, less SBC when the run deducts it) leaves out working capital, while the peers' EV / LTM FCF (operating cash flow − capex) includes it";
// Whole-company peer multiples are not a segment's peers', and no segment peers are on file (#975).
const SEGMENT_BASIS = "judgment; no segment peer range";
const MIDCYCLE_ANCHOR: Readonly<Record<MidcycleMarginMetric, PeerCompMetricKey>> = { operating_margin: "ev_to_ltm_ebit", ebitda_margin: "ev_to_ltm_ebitda" };
const MIN_ANCHOR_PEERS = 2;

function findDossierCompany(dossier: TurnDossier, name: unknown): CompanyDossier | undefined {
  if (typeof name !== "string" || name.trim() === "") return undefined;
  const wanted = name.trim().toLowerCase();
  return dossier.companies.find((entry) => {
    const profile = entry.profile.status === "ok" ? entry.profile.data : null;
    return [entry.company, entry.issuer_id, profile?.ticker, profile?.legal_name].some((known) => known?.toLowerCase() === wanted);
  });
}

function collectProvenance(dossier: TurnDossier, entryIds: ReadonlyArray<string>): DerivedProvenance {
  const factIds = new Set<string>();
  const sourceIds = new Set<string>();
  const bindings = new Map<string, DerivedEntry["bindings"][number]>();
  for (const id of entryIds) {
    const entry = dossier.entries.get(id);
    if (!entry || entry.kind === "claim") continue;
    if (entry.kind === "fact") {
      factIds.add(entry.fact_id);
      sourceIds.add(entry.source_id);
      bindings.set(entry.binding.fact_id, entry.binding);
    } else if (entry.kind === "derived") {
      for (const fid of entry.operand_fact_ids) factIds.add(fid);
      for (const sid of entry.source_ids) sourceIds.add(sid);
      for (const binding of entry.bindings) bindings.set(binding.fact_id, binding);
    } else {
      for (const sid of entry.source_ids) sourceIds.add(sid);
    }
  }
  return { operand_fact_ids: [...factIds], source_ids: [...sourceIds], bindings: [...bindings.values()] };
}

// The currency an amount on file is in, as it was booked; null when it names none.
function amountCurrency(entry: Exclude<DossierEntry, { kind: "claim" }>): string | null {
  return entry.kind === "series" ? null : entry.currency?.trim().toUpperCase() || null;
}

export function runDriverModelTool(dossier: TurnDossier, request: DossierDriverModelRequest): DriverModelToolOutput {
  if (!request || typeof request !== "object") return invalid("invalid_request", "request must be an object");
  const company = findDossierCompany(dossier, request.company);
  if (!company) return invalid("not_in_dossier", `${String(request.company ?? "")} is not in the turn dossier; load it first with get_company_dossier`);

  const val = company.valuation.status === "ok" ? company.valuation.data : null;
  const annual = company.annual_financials.status === "ok" ? company.annual_financials.data[0] : undefined;
  const read: Partial<Record<InputOnFile, string>> = {};
  const anchors: MultipleAnchor[] = [];

  // A dossier figure, as the kind it is, recorded as read for its input; or the model's override of it, an assumption.
  const onFile = (input: InputOnFile, id: string | undefined, kind: Given["kind"], scale?: ExactRational): Given | undefined => {
    const entry = id === undefined ? undefined : dossier.entries.get(id);
    if (!entry || entry.kind === "claim") return undefined;
    const value = parseExact(entry.numeric_value);
    if (value === null) return undefined;
    read[input] = id!;
    return { value: decimalText(scale ? div(value, scale)! : value), kind };
  };
  const overridden = (value: DecimalInput | undefined, filed: () => Given | undefined): Given | undefined =>
    value === undefined ? filed() : { value, kind: "analyst_assumption", basis: "judgment; overrides the figure on file" };

  // The model's multiple where nothing anchors it: its judgment, with the basis saying why.
  const unanchored = (raw: DecimalInput | undefined, appliesTo: string, basis: string): Given | DriverModelDecline => {
    const multiple = parseExact(raw);
    if (multiple === null || rationalSign(multiple) <= 0) return invalid("invalid_multiple", `${appliesTo} must be > 0`);
    return { value: decimalText(multiple), kind: "analyst_assumption", basis };
  };

  let sheet: PeerCompSheet | DriverModelDecline | undefined;
  // The model's multiple, anchored to the peer range of the same multiple, or a decline naming why not.
  const anchored = (raw: DecimalInput | undefined, key: PeerCompMetricKey, appliesTo: string): Given | DriverModelDecline => {
    const multiple = parseExact(raw);
    if (multiple === null || rationalSign(multiple) <= 0) return invalid("invalid_multiple", `${appliesTo} must be > 0`);
    if (sheet === undefined) {
      const built = buildPeerCompSheet(dossier, { target: company.company });
      sheet = built.status === "ok" ? built : declined("no_peer_anchor", `no peer comp sheet: ${built.reason}`);
    }
    if (isDecline(sheet)) return sheet;
    const row = sheet.metrics.find((metric) => metric.key === key)!;
    const reported = row.cells
      .filter((cell): cell is Extract<CompCell, { status: "ok" }> => cell.status === "ok" && cell.issuer_id !== company.issuer_id)
      .map((cell) => ({ cell, value: parseExact(cell.value.numeric_value) }))
      .filter((peer): peer is { cell: Extract<CompCell, { status: "ok" }>; value: ExactRational } => peer.value !== null && rationalSign(peer.value) > 0)
      .sort((a, b) => compareRationals(a.value, b.value) || a.cell.issuer_id.localeCompare(b.cell.issuer_id));
    // The peers the row's statistics count: a peer they leave out anchors nothing.
    const peers = reported.filter((peer) => peer.cell.in_statistics);
    if (peers.length < MIN_ANCHOR_PEERS) {
      const stale = reported.filter((peer) => !peer.cell.in_statistics)
        .map((peer) => `${peer.cell.company} ends ${peer.cell.period_end ?? "undated"}, more than ${CALENDAR_DAYS_APART} days from ${peer.cell.reference_end ?? "the sheet's undated reference end"}`);
      return declined("no_peer_anchor", `${appliesTo} has no anchor: ${row.label} is on file for ${peers.length} calendarized peer${peers.length === 1 ? "" : "s"} of ${company.company} in the dossier, and a range needs ${MIN_ANCHOR_PEERS}${stale.length > 0 ? ` (left out: ${stale.join("; ")})` : ""}; load peers with get_company_dossier, or leave this scenario out and say why`);
    }
    const low = peers[0]!;
    const high = peers.at(-1)!;
    const range = `${row.label} ${low.cell.value.value_text} (${low.cell.company}) to ${high.cell.value.value_text} (${high.cell.company}) across ${peers.length} peers`;
    // Inside the range as the sheet prints it (two decimals), so a multiple read off the sheet is inside.
    const printed = (value: ExactRational) => rationalFromDecimal(roundRational(value, 2))!;
    if (compareRationals(multiple, printed(low.value)) < 0 || compareRationals(multiple, printed(high.value)) > 0) {
      return declined("exit_multiple_outside_anchor", `${appliesTo} of ${displayValue(multiple, "multiple")} is outside the peer ${range}; pick a multiple inside it, or leave this scenario out and say why`);
    }
    const end = ({ cell }: typeof low): AnchorEnd => ({
      company: cell.company, issuer_id: cell.issuer_id, value_text: cell.value.value_text, numeric_value: cell.value.numeric_value, period: cell.period,
      ...(cell.tag !== undefined ? { tag: cell.tag } : {}), ...(cell.formula !== undefined ? { formula: cell.formula } : {}), provenance: cell.value.provenance,
    });
    anchors.push({ applies_to: appliesTo, metric: row.label, peers: peers.length, low: end(low), high: end(high) });
    return { value: decimalText(multiple), kind: "analyst_assumption", basis: `anchored to the peer ${range}` };
  };

  const price = onFile("price", val?.values.price, "market_observation");
  if (price === undefined) return declined("missing_price", `no share price is on file for ${company.company}`);
  // The run is in the price's currency, and every amount on file it reads must be too: the model converts none.
  const runCurrency = (): string | DriverModelDecline => {
    const amounts = Object.values(read).flatMap((id) => (id === undefined ? [] : [dossier.entries.get(id) as Exclude<DossierEntry, { kind: "claim" }>])).filter((entry) => entry.unit === "currency" || entry.unit === "per_share");
    const priceCurrency = amountCurrency(dossier.entries.get(read.price!) as Exclude<DossierEntry, { kind: "claim" }>);
    if (priceCurrency === null) return declined("unknown_currency", `the share price on file for ${company.company} names no currency`);
    for (const entry of amounts) {
      const currency = amountCurrency(entry);
      if (currency !== priceCurrency) {
        return declined("incompatible_currency", `${company.company}'s share price on file is in ${priceCurrency} while its ${entry.label} (${entry.period}) is in ${currency ?? "no named currency"}, and the driver model converts no currency`);
      }
    }
    return priceCurrency;
  };
  const wrap = (result: Extract<DriverModelToolOutput, { status: "ok" }>["result"]): DriverModelToolOutput =>
    ({ status: "ok", company: company.company, issuer_id: company.issuer_id, as_of: dossier.as_of, inputs_read: read, anchors, result });

  if (request.mode === "risk_reward_skew") {
    const currency = runCurrency();
    if (isDecline(currency)) return currency;
    const skew = computeRiskRewardSkew({ bull: request.bull, base: request.base, bear: request.bear, current_price: price.value, currency });
    return skew.status === "ok" ? wrap(skew) : skew;
  }
  // Only the valuation's share count, on the price's split basis; when it withholds one, its reverse DCF says why.
  const shares = overridden(request.shares, () => onFile("shares", val?.values.shares, "reported_fact"));
  if (shares === undefined) {
    const why = val?.reverse_dcf.kind === "declined" ? val.reverse_dcf.text : "no share count is on file";
    return declined("shares_withheld", `${company.company}'s share count is withheld: ${why}`);
  }
  // Net cash from the newest balance sheet on file, a 10-Q's over the fiscal year's, as the valuation's enterprise value takes it.
  const netCash = overridden(request.net_cash, () => onFile("net_cash", val?.values.ltm_ev_net_cash ?? annual?.values.net_cash, "reported_fact"));
  if (netCash === undefined) return declined("missing_net_cash", `no certified net cash is on file for ${company.company}`);
  const common = { company: company.company, shares, net_cash: netCash, current_price: price };

  let model: DriverModelRequest;
  if (request.mode === "operating_drivers") {
    const baseRevenue = overridden(request.base_revenue, () => onFile("base_revenue", annual?.values.revenue, "reported_fact"));
    if (baseRevenue === undefined) return declined("missing_base_revenue", `no annual revenue is on file for ${company.company}`);
    const baseMargin = request.operating_margin_fade === "flat"
      ? undefined
      : overridden(request.base_operating_margin, () => onFile("base_operating_margin", annual?.values.operating_margin, "reported_fact", HUNDRED));
    const exitLabel = `Exit multiple (${request.exit_metric})`;
    const exitMultiple = request.exit_metric === "ev_to_fcf"
      ? unanchored(request.exit_multiple, exitLabel, FCF_EXIT_BASIS)
      : Object.hasOwn(EXIT_ANCHOR, request.exit_metric)
        ? anchored(request.exit_multiple, EXIT_ANCHOR[request.exit_metric], exitLabel)
        : invalid("invalid_exit_metric", "exit_metric must be ev_to_ebitda, ev_to_ebit, or ev_to_fcf");
    if (isDecline(exitMultiple)) return exitMultiple;
    model = {
      ...request, ...common, base_revenue: baseRevenue, exit_multiple: exitMultiple,
      ...(baseMargin !== undefined ? { base_operating_margin: baseMargin } : { base_operating_margin: undefined }),
    };
  } else if (request.mode === "sotp") {
    const segmentsOnFile = company.segments.status === "ok" ? company.segments.data : null;
    if (segmentsOnFile === null) return declined("no_segments", `no segment figures are on file for ${company.company}, so there is no sum of the parts`);
    if (!Array.isArray(request.segments as unknown)) return invalid("invalid_segments", "segments must be an array");
    const segments: SotpSegmentInput[] = [];
    for (const segment of request.segments) {
      if (segment?.metric !== "revenue" && segment?.metric !== "ebit") return invalid("invalid_segment_metric", "each segment's metric must be revenue or ebit");
      const row = segmentsOnFile.rows.find((each) => each.name.toLowerCase() === String(segment.name ?? "").trim().toLowerCase());
      if (!row) return declined("segment_not_on_file", `${String(segment.name ?? "")} is not a segment on file for ${company.company}; on file: ${segmentsOnFile.rows.map((each) => each.name).join(", ")}`);
      if (segments.some((each) => each.name === row.name)) return invalid("duplicate_segment", `${row.name} is named twice; a sum of the parts counts each segment once`);
      const id = segment.metric === "ebit" ? row.operating_income : row.revenue;
      if (id === undefined) return declined("segment_metric_not_on_file", `${row.name} operating income is not on file for ${company.company}`);
      const entry = dossier.entries.get(id);
      // A sum of the parts capitalizes a year's figure; a quarter's would understate it four times over.
      if (entry?.kind !== "fact" || entry.binding.period_kind !== "fiscal_y") {
        return declined("segment_not_annual", `${company.company}'s segment figures on file are for ${segmentsOnFile.period}, not a fiscal year, so there is no sum of the parts`);
      }
      const multiple = unanchored(segment.exit_multiple, `${row.name} exit multiple (EV/${segment.metric})`, SEGMENT_BASIS);
      if (isDecline(multiple)) return multiple;
      segments.push({ name: row.name, metric: segment.metric, base: onFile(`segment:${row.name.trim()}`, id, "reported_fact")!, exit_multiple: multiple });
    }
    const overheadMultiple = request.corporate_overhead !== undefined && Number(request.corporate_overhead) > 0
      ? anchored(request.corporate_overhead_multiple, "ev_to_ltm_ebit", "Corporate overhead multiple (EV/EBIT)")
      : undefined;
    if (isDecline(overheadMultiple)) return overheadMultiple;
    model = { ...request, ...common, segments, ...(overheadMultiple ? { corporate_overhead_multiple: overheadMultiple } : { corporate_overhead_multiple: undefined }) };
  } else {
    if (!Object.hasOwn(MIDCYCLE_ANCHOR, request.margin_metric)) return invalid("invalid_margin_metric", "margin_metric must be 'operating_margin' or 'ebitda_margin'");
    const targetMultiple = anchored(request.target_multiple, MIDCYCLE_ANCHOR[request.margin_metric], "Target multiple");
    if (isDecline(targetMultiple)) return targetMultiple;
    model = { ...request, ...common, target_multiple: targetMultiple };
  }
  const currency = runCurrency();
  if (isDecline(currency)) return currency;
  const computed = computeDriverModel({ ...model, currency });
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
 * TurnDossier as [D#] entries, each carrying only the dossier figures it depends on, and each end of an
 * exit multiple's peer anchor as the peer figure it is, returning the updated dossier and JSON
 * payload with sibling `*_tag` fields.
 */
export function tagDriverModel(
  dossier: TurnDossier,
  output: Extract<DriverModelToolOutput, { status: "ok" }>,
): TaggedDriverModelResult {
  const period = `driver model as of ${output.as_of.slice(0, 10)}`;
  const entries: Array<Unnumbered<DerivedEntry>> = [];
  // Each figure names the inputs on file it depends on; one resting on assumptions alone binds nothing.
  const walk = (tag: (value: DriverValue, formulaDetail: string, dependsOn: ReadonlyArray<InputOnFile>) => string, anchorTag: (end: AnchorEnd, metric: string) => string): JsonObject => {
    const res = output.result;
    // What the memo cites of each anchor; its provenance rides on the tagged entries.
    const end = ({ company, value_text, period }: AnchorEnd) => ({ company, value_text, period });
    const anchors = output.anchors.map((anchor) => ({
      ...anchor, low: end(anchor.low), high: end(anchor.high), low_tag: anchorTag(anchor.low, anchor.metric), high_tag: anchorTag(anchor.high, anchor.metric),
    }));
    if (res.mode === "operating_drivers") {
      // Shares cancel out of the PVs: the per-share flows and exit are scaled back by the same count.
      const operations = ["base_revenue", "base_operating_margin"] as const;
      const equity = [...operations, "net_cash"] as const;
      const perShare = [...equity, "shares"] as const;
      const priced = [...perShare, "price"] as const;
      return {
        ...res,
        anchors,
        years: res.years.map((y) => ({
          ...y,
          revenue_tag: tag(y.revenue, `projected Year-${y.year} revenue`, ["base_revenue"]),
          ebit_tag: tag(y.ebit, `projected Year-${y.year} EBIT`, operations),
          ebitda_tag: tag(y.ebitda, `projected Year-${y.year} EBITDA`, operations),
          fcf_tag: tag(y.fcf, `projected Year-${y.year} FCF = ${FCF_BASIS}`, operations),
          fcf_less_sbc_tag: tag(y.fcf_less_sbc, `projected Year-${y.year} FCF less SBC`, operations),
        })),
        terminal_ev_tag: tag(res.terminal_ev, `Year-${res.horizon_years} terminal value on ${res.exit_metric}`, operations),
        pv_cash_flows_tag: tag(res.pv_cash_flows, `PV of Year-1..Year-${res.horizon_years} cash flows at the required return`, operations),
        pv_exit_value_tag: tag(res.pv_exit_value, "PV of terminal exit value at the required return", operations),
        implied_equity_value_tag: tag(res.implied_equity_value, "PV(cash flows) + PV(exit value) + net cash", equity),
        value_per_share_tag: tag(res.value_per_share, "implied equity value / shares", perShare),
        price_gap_tag: tag(res.price_gap, "(implied value per share - current price) / current price", priced),
        ...(res.implied_irr.status === "ok"
          ? { implied_irr_tag: tag(res.implied_irr.irr, "bisection solver over discount rate r where V(r) = P", priced) }
          : {}),
      } as unknown as JsonObject;
    }
    if (res.mode === "sotp") {
      const segments = res.segments.map((seg): InputOnFile => `segment:${seg.name}`);
      return {
        ...res,
        anchors,
        segments: res.segments.map((seg, index) => ({
          ...seg,
          implied_ev_tag: tag(seg.implied_ev, `SOTP segment ${seg.name} ${seg.metric} * exit multiple`, [segments[index]!]),
          ...(seg.share_of_gross_ev ? { share_of_gross_ev_tag: tag(seg.share_of_gross_ev, `SOTP segment ${seg.name} share of gross EV`, segments) } : {}),
        })),
        gross_ev_tag: tag(res.gross_ev, "sum of SOTP segment EVs", segments),
        net_ev_tag: tag(res.net_ev, "gross EV - corporate overhead deduction", segments),
        implied_equity_value_tag: tag(res.implied_equity_value, "SOTP net EV + net cash", [...segments, "net_cash"]),
        value_per_share_tag: tag(res.value_per_share, "SOTP implied equity value / shares", [...segments, "net_cash", "shares"]),
        price_gap_tag: tag(res.price_gap, "(SOTP value per share - current price) / current price", [...segments, "net_cash", "shares", "price"]),
      } as unknown as JsonObject;
    }
    if (res.mode === "normalized_midcycle") {
      return {
        ...res,
        anchors,
        normalized_earnings_tag: tag(res.normalized_earnings, "normalized mid-cycle revenue * mid-cycle margin", []),
        implied_ev_tag: tag(res.implied_ev, "normalized earnings * target multiple", []),
        implied_equity_value_tag: tag(res.implied_equity_value, "implied EV + net cash", ["net_cash"]),
        value_per_share_tag: tag(res.value_per_share, "normalized mid-cycle implied equity value / shares", ["net_cash", "shares"]),
        price_gap_tag: tag(res.price_gap, "(normalized mid-cycle value per share - current price) / current price", ["net_cash", "shares", "price"]),
      } as unknown as JsonObject;
    }
    return {
      ...res,
      bull_vs_price_tag: tag(res.bull_vs_price, "(bull value per share - current price) / current price", ["price"]),
      base_vs_price_tag: tag(res.base_vs_price, "(base value per share - current price) / current price", ["price"]),
      bear_vs_price_tag: tag(res.bear_vs_price, "(bear value per share - current price) / current price", ["price"]),
      ...(res.skew_ratio ? { skew_ratio_tag: tag(res.skew_ratio, "(bull - price) / (price - bear)", ["price"]) } : {}),
    } as unknown as JsonObject;
  };

  walk(
    (value, formulaDetail, dependsOn) => {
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
        ...collectProvenance(dossier, dependsOn.flatMap((input) => output.inputs_read[input] ?? [])),
      });
      return "";
    },
    (end, metric) => {
      if (end.tag !== undefined) return end.tag;
      entries.push({
        kind: "derived",
        company: end.company,
        issuer_id: end.issuer_id,
        label: metric,
        period: end.period,
        value_text: end.value_text,
        numeric_value: end.numeric_value,
        unit: "multiple",
        formula: `${PEER_COMP_SHEET_VERSION}: ${end.formula ?? `${metric} derived for peer comp sheet`}`,
        primary_fact_id: null,
        ...end.provenance,
      });
      return "";
    },
  );
  const extended = extendTurnDossier(dossier, { derived: entries });
  const ids = extended.derived.values();
  const next = () => ids.next().value!;
  return {
    dossier: extended.dossier,
    result: walk(next, (end) => end.tag ?? next()) as TaggedDriverModelResult["result"],
  };
}
