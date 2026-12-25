// Working capital & cash conversion cycle, earnings & accrual quality, full enterprise value bridge,
// and credit ratios from filed figures using exact rational arithmetic. Zero database calls and zero
// wall-clock reads; prior periods are matched by end date (never fiscal label), results are invariant
// to FactRow arrival order, and missing balance-sheet lines are never silently treated as zero.

import { canonicalDecimalString } from "../../financial-core/src/exact-decimal.ts";
import { classifyDuration, endsQuartersApart, endsStepsApart } from "../../financial-core/src/periods.ts";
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
import { figureLabel } from "../../financial-core/src/definitions.ts";
import { fixed } from "../../financial-core/src/value-text.ts";
import {
  balancesAt,
  balanceSum,
  displayValue,
  periodLabel,
  provenAbsent,
  rational,
  type BalanceComponentPresence,
  type BalanceFaceRead,
  type BalanceSum,
  type BalanceSumResult,
  type FactRow,
  type SectionStatus,
} from "./dossier.ts";

type IsoDate = string;

export type AccountingQualityDeclineCode =
  | "missing_input"
  | "incompatible_currency"
  | "conflicting_evidence"
  | "absence_unverified"
  | "nonpositive_denominator"
  | "zero_denominator";

export type QualityDecline = Readonly<{
  kind: "declined";
  reason_code: AccountingQualityDeclineCode;
  text: string;
}>;

export type QualityUnit = "days" | "days_delta" | "percent" | "percentage_points" | "currency" | "multiple";

export type QualityValue = Readonly<{
  kind: "value";
  value: ExactRational;
  numeric_value: string;
  display: string;
  unit: QualityUnit;
  currency?: string;
  formula: string;
  period: string;
  operand_fact_ids: ReadonlyArray<string>;
  // The 10-Ks whose balance sheets prove a line absent (provenAbsent): sources of the figure beside its operands'.
  proof_source_ids?: ReadonlyArray<string>;
  // The figure's own name when an operand is filed under a narrower concept than its metric's (interest coverage).
  label?: string;
}>;

export type QualityFigure = QualityValue | QualityDecline;

export type QualityWarningCode = "dso_jump" | "dio_jump" | "high_sloan_accruals";

export type QualityWarning = Readonly<{
  code: QualityWarningCode;
  severity: "red_flag";
  metric: string;
  message: string;
}>;

export type WorkingCapitalSection = Readonly<{
  period: string;
  period_end: IsoDate;
  flow_basis: "FY" | "LTM";
  prior_period: string | null;
  dso: QualityFigure;
  dio: QualityFigure;
  dpo: QualityFigure;
  ccc: QualityFigure;
  dso_yoy_days: QualityFigure;
  dio_yoy_days: QualityFigure;
  dpo_yoy_days: QualityFigure;
  ccc_yoy_days: QualityFigure;
}>;

export type EarningsQualitySection = Readonly<{
  period: string;
  period_end: IsoDate;
  sloan_accruals: QualityFigure;
  fcf_less_sbc: QualityFigure;
  fcf_less_sbc_yield: QualityFigure;
  incremental_operating_margin: QualityFigure;
  rule_of_40: QualityFigure;
  deferred_rev_vs_rev_spread: QualityFigure;
  rd_pct_revenue: QualityFigure;
  sga_pct_revenue: QualityFigure;
}>;

export type EvBridgeUnverifiedLine = "preferred_stock" | "noncontrolling_interest";

export type FullEvBridge =
  | Readonly<{
      kind: "value";
      // The balance sheet the debt, cash, preferred and NCI lines are read at (the LTM EV's); market cap is at its price date.
      balance_date: IsoDate;
      enterprise_value: QualityValue;
      market_cap: QualityValue;
      total_debt: QualityValue;
      cash_and_investments: QualityValue;
      preferred_stock: QualityValue | null;
      noncontrolling_interest: QualityValue | null;
      unverified_lines: ReadonlyArray<EvBridgeUnverifiedLine>;
      notes: ReadonlyArray<string>;
    }>
  | QualityDecline;

export type CreditAndEvSection = Readonly<{
  period: string;
  period_end: IsoDate;
  full_ev_bridge: FullEvBridge;
  net_debt_to_ebitda: QualityFigure;
  interest_coverage: QualityFigure;
}>;

export type AccountingQualityData = Readonly<{
  period: string;
  period_end: IsoDate;
  working_capital: WorkingCapitalSection;
  earnings_quality: EarningsQualitySection;
  credit_and_ev: CreditAndEvSection;
  warnings: ReadonlyArray<QualityWarning>;
}>;

export type MarketCapInput = Readonly<{
  value: string | ExactRational;
  currency: string;
  // The price's session date: the cap is at that date, not at the balance sheet's.
  price_date: IsoDate;
  source_ids?: ReadonlyArray<string>;
}>;

export type AccountingQualityInput = Readonly<{
  rows: ReadonlyArray<FactRow>;
  market_cap?: MarketCapInput | null;
  balance_presence?: SectionStatus<BalanceComponentPresence>;
  balance_faces?: SectionStatus<ReadonlyArray<BalanceFaceRead>>;
  // The balance sheet the valuation's LTM enterprise value takes (ValuationData.ltm_ev_balance_date); the fiscal year's when absent.
  ev_balance_date?: IsoDate;
}>;

type PeriodSnapshot = Readonly<{
  end: IsoDate;
  label: string;
  facts: ReadonlyMap<string, FactRow>;
}>;

type FlowResolution = Readonly<{
  value: ExactRational;
  rows: ReadonlyArray<FactRow>;
  currency: string;
  basis: "FY" | "LTM";
  rule: string;
}>;

const exact = (coefficient: bigint, scale = 0): ExactRational => rationalFromDecimal({ coefficient, scale })!;
const ZERO = exact(0n);
const TWO = exact(2n);
const TEN = exact(10n);
const FIVE = exact(5n);
const HUNDRED = exact(100n);
const DAYS_PER_YEAR = exact(365n);

const add = (a: ExactRational, b: ExactRational): ExactRational => addRationals(a, b)!;
const sub = (a: ExactRational, b: ExactRational): ExactRational => subtractRationals(a, b)!;
const mul = (a: ExactRational, b: ExactRational): ExactRational => multiplyRationals(a, b)!;
const div = (a: ExactRational, b: ExactRational): ExactRational => divideRationals(a, b)!;

const byIdentity = (a: FactRow, b: FactRow): number =>
  (a.period_end ?? "").localeCompare(b.period_end ?? "")
  || a.metric_key.localeCompare(b.metric_key)
  || a.period_kind.localeCompare(b.period_kind)
  || (a.period_start ?? "").localeCompare(b.period_start ?? "")
  || a.fact_id.localeCompare(b.fact_id);

function currencyOf(row: Pick<FactRow, "currency">): string {
  return (row.currency ?? "").trim().toUpperCase();
}

function oneCurrency(rows: ReadonlyArray<Pick<FactRow, "currency">>, expected?: string): boolean {
  const codes = new Set(rows.map(currencyOf));
  if (expected !== undefined) {
    const norm = expected.trim().toUpperCase();
    return norm !== "" && codes.size === 1 && codes.has(norm);
  }
  return codes.size <= 1;
}

function sameFactFigure(left: FactRow, right: FactRow): boolean {
  const a = rational(left.value);
  const b = rational(right.value);
  if (a === null || b === null || compareRationals(a, b) !== 0) return false;
  return currencyOf(left) === currencyOf(right);
}

function periodsOf(rows: ReadonlyArray<FactRow>, kind: "fiscal_q" | "fiscal_y"): PeriodSnapshot[] {
  const length = kind === "fiscal_q" ? "quarter" : "annual";
  const byEnd = new Map<IsoDate, Map<string, FactRow>>();
  const conflicted = new Map<IsoDate, Set<string>>();
  for (const row of [...rows].sort(byIdentity)) {
    if (row.period_kind !== kind || row.period_end === null) continue;
    if (
      row.period_start !== null
      && classifyDuration({ kind: "duration", start: row.period_start, end: row.period_end, fiscal_year: null, fiscal_period: null, calendar_version: null }) !== length
    ) {
      continue;
    }
    const metrics = byEnd.get(row.period_end) ?? new Map<string, FactRow>();
    const existing = metrics.get(row.metric_key);
    if (existing === undefined) {
      metrics.set(row.metric_key, row);
    } else if (!sameFactFigure(existing, row)) {
      const bad = conflicted.get(row.period_end) ?? new Set<string>();
      bad.add(row.metric_key);
      conflicted.set(row.period_end, bad);
    }
    byEnd.set(row.period_end, metrics);
  }
  for (const [end, bad] of conflicted) {
    const metrics = byEnd.get(end);
    if (metrics) for (const key of bad) metrics.delete(key);
  }
  return [...byEnd.entries()]
    .filter(([, metrics]) => metrics.size > 0)
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([end, metrics]) => {
      const representative = metrics.get("revenue") ?? [...metrics.values()].sort(byIdentity)[0]!;
      return { end, label: periodLabel(representative), facts: metrics };
    });
}

function uniqueFactIds(rows: ReadonlyArray<FactRow>): string[] {
  return [...new Set(rows.map((row) => row.fact_id))].sort((a, b) => a.localeCompare(b));
}

function numericText(value: ExactRational): string {
  return canonicalDecimalString(roundRational(value, 10));
}

function formatQualityDisplay(value: ExactRational, unit: QualityUnit, currency = "USD"): string {
  switch (unit) {
    case "currency":
      return displayValue(value, "currency", currency);
    case "percent":
      return displayValue(value, "percent");
    case "percentage_points":
      return displayValue(value, "percentage_points");
    case "multiple":
      return displayValue(value, "multiple");
    case "days":
      return `${fixed(roundRational(value, 2), 2)} days`;
    case "days_delta": {
      const text = fixed(roundRational(value, 2), 2);
      const signed = rationalSign(value) > 0 && !text.startsWith("+") ? `+${text}` : text;
      return `${signed} days`;
    }
  }
}

function valueFigure(
  value: ExactRational,
  unit: QualityUnit,
  period: string,
  formula: string,
  operands: ReadonlyArray<FactRow>,
  currency?: string,
): QualityValue {
  const resolvedCurrency = currency ?? (unit === "currency" ? operands[0]?.currency ?? "USD" : undefined);
  return {
    kind: "value",
    value,
    numeric_value: numericText(value),
    display: formatQualityDisplay(value, unit, resolvedCurrency ?? "USD"),
    unit,
    ...(resolvedCurrency !== undefined && unit === "currency" ? { currency: resolvedCurrency } : {}),
    formula,
    period,
    operand_fact_ids: uniqueFactIds(operands),
  };
}

function proved(figure: QualityValue, proof: Readonly<{ sources: ReadonlyArray<string> }>): QualityValue {
  return proof.sources.length > 0 ? { ...figure, proof_source_ids: proof.sources } : figure;
}

function decline(reason_code: AccountingQualityDeclineCode, subject: string, why: string): QualityDecline {
  return { kind: "declined", reason_code, text: `${subject} is not computed: ${why}.` };
}

function listed(names: ReadonlyArray<string>): string {
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

// Resolves an annual (FY) or trailing twelve-month (LTM) flow ending on `end`.
function annualizedFlowAt(rows: ReadonlyArray<FactRow>, metric: string, end: IsoDate): FlowResolution | null {
  const table = (kind: "fiscal_q" | "fiscal_y") => {
    const length = kind === "fiscal_q" ? "quarter" : "annual";
    const found = new Map<IsoDate, FactRow | null>();
    for (const row of [...rows].sort(byIdentity)) {
      if (row.metric_key !== metric || row.period_kind !== kind || row.period_end === null) continue;
      if (
        row.period_start !== null
        && classifyDuration({ kind: "duration", start: row.period_start, end: row.period_end, fiscal_year: null, fiscal_period: null, calendar_version: null }) !== length
      ) {
        continue;
      }
      const seen = found.get(row.period_end);
      found.set(row.period_end, seen === undefined ? row : seen !== null && sameFactFigure(seen, row) ? seen : null);
    }
    return new Map([...found].sort(([a], [b]) => b.localeCompare(a)));
  };

  const years = table("fiscal_y");
  const quarters = table("fiscal_q");
  const atSteps = (map: ReadonlyMap<IsoDate, FactRow | null>, target: IsoDate, steps: number): FactRow | null => {
    for (const [date, row] of map) {
      if (steps === 0 ? date === target : endsQuartersApart(target, date, steps)) return row;
    }
    return null;
  };

  const exactYear = atSteps(years, end, 0);
  if (exactYear !== null) {
    const val = rational(exactYear.value);
    if (val === null) return null;
    return {
      value: val,
      rows: [exactYear],
      currency: currencyOf(exactYear),
      basis: "FY",
      rule: `${periodLabel(exactYear)} annual flow`,
    };
  }

  type Term = Readonly<{ row: FactRow; sign: 1 | -1 }>;
  let terms: Term[] | null = null;
  let rule = `LTM to ${end} (prior FY + YTD − prior YTD)`;
  for (const k of [1, 2, 3]) {
    const priorYear = atSteps(years, end, k);
    if (priorYear === null) continue;
    const now = Array.from({ length: k }, (_, step) => atSteps(quarters, end, step));
    const ago = now.map((quarter) => (quarter === null ? null : atSteps(quarters, quarter.period_end!, 4)));
    if (![...now, ...ago].some((row) => row === null)) {
      terms = [
        { row: priorYear, sign: 1 },
        ...now.map((row) => ({ row: row!, sign: 1 as const })),
        ...ago.map((row) => ({ row: row!, sign: -1 as const })),
      ];
      break;
    }
  }
  if (terms === null) {
    const four = [0, 1, 2, 3].map((step) => atSteps(quarters, end, step));
    if (!four.some((row) => row === null)) {
      terms = four.map((row) => ({ row: row!, sign: 1 as const }));
      rule = `LTM to ${end} (sum of 4 consecutive fiscal quarters)`;
    }
  }
  if (terms === null) return null;
  const used = terms.map((term) => term.row);
  if (!oneCurrency(used)) return null;
  const scopeKeys = new Set(used.map((row) => [...(row.concept_scopes ?? [])].sort((a, b) => a.localeCompare(b)).join(",")));
  if (scopeKeys.size > 1) return null;
  let total = ZERO;
  for (const term of terms) {
    const amount = rational(term.row.value);
    if (amount === null) return null;
    total = term.sign === 1 ? add(total, amount) : sub(total, amount);
  }
  return { value: total, rows: used, currency: currencyOf(used[0]!), basis: "LTM", rule };
}

function cogsFlowAt(rows: ReadonlyArray<FactRow>, end: IsoDate): FlowResolution | null {
  const direct = annualizedFlowAt(rows, "cost_of_revenue", end);
  if (direct !== null) return direct;
  const rev = annualizedFlowAt(rows, "revenue", end);
  const gp = annualizedFlowAt(rows, "gross_profit", end);
  if (rev === null || gp === null || rev.currency !== gp.currency) return null;
  return {
    value: sub(rev.value, gp.value),
    rows: [...rev.rows, ...gp.rows],
    currency: rev.currency,
    basis: rev.basis === "LTM" || gp.basis === "LTM" ? "LTM" : "FY",
    rule: `revenue − gross profit (${rev.rule})`,
  };
}

function workingCapitalAt(
  rows: ReadonlyArray<FactRow>,
  end: IsoDate,
  periodName: string,
): Readonly<{ dso: QualityFigure; dio: QualityFigure; dpo: QualityFigure; ccc: QualityFigure; flowBasis: "FY" | "LTM" }> {
  const balances = balancesAt(rows, end);
  const rev = annualizedFlowAt(rows, "revenue", end);
  const cogs = cogsFlowAt(rows, end);
  const flowBasis: "FY" | "LTM" = rev?.basis === "LTM" || cogs?.basis === "LTM" ? "LTM" : "FY";

  const turnDays = (
    subject: string,
    balanceKey: string,
    balanceName: string,
    flow: FlowResolution | null,
    flowName: string,
  ): QualityFigure => {
    const balRow = balances.get(balanceKey);
    const missing: string[] = [];
    if (balRow === undefined) missing.push(`${balanceName} at ${end}`);
    if (flow === null) missing.push(`${flowName} (${periodName})`);
    if (missing.length > 0) return decline("missing_input", subject, `${listed(missing)} ${missing.length === 1 ? "is" : "are"} not on file`);
    const balVal = rational(balRow!.value);
    if (balVal === null) return decline("missing_input", subject, `${balanceName} at ${end} is not a valid decimal`);
    if (currencyOf(balRow!) !== flow!.currency) {
      return decline("incompatible_currency", subject, `${balanceName} at ${end} and ${flowName} are not in one currency`);
    }
    if (rationalSign(flow!.value) <= 0) {
      return decline("nonpositive_denominator", subject, `${flowName} (${periodName}) is not positive`);
    }
    const days = mul(div(balVal, flow!.value), DAYS_PER_YEAR);
    return valueFigure(
      days,
      "days",
      periodName,
      `(${balanceName} at ${end} / ${flowName} [${flow!.rule}]) × 365`,
      [balRow!, ...flow!.rows],
    );
  };

  const dso = turnDays("DSO", "accounts_receivable", "accounts receivable", rev, "revenue");
  const dio = turnDays("DIO", "inventory", "inventory", cogs, "cost of revenue");
  const dpo = turnDays("DPO", "accounts_payable", "accounts payable", cogs, "cost of revenue");

  const ccc: QualityFigure = (() => {
    if (dso.kind === "value" && dio.kind === "value" && dpo.kind === "value") {
      const value = sub(add(dso.value, dio.value), dpo.value);
      return {
        kind: "value",
        value,
        numeric_value: numericText(value),
        display: formatQualityDisplay(value, "days"),
        unit: "days",
        formula: "DSO + DIO − DPO",
        period: periodName,
        operand_fact_ids: [...new Set([...dso.operand_fact_ids, ...dio.operand_fact_ids, ...dpo.operand_fact_ids])].sort((a, b) => a.localeCompare(b)),
      };
    }
    const missingParts = [
      ...(dso.kind === "declined" ? ["DSO"] : []),
      ...(dio.kind === "declined" ? ["DIO"] : []),
      ...(dpo.kind === "declined" ? ["DPO"] : []),
    ];
    const firstFailure = [dso, dio, dpo].find((part): part is QualityDecline => part.kind === "declined")!;
    return decline(firstFailure.reason_code, "Cash conversion cycle (CCC)", `${listed(missingParts)} ${missingParts.length === 1 ? "is" : "are"} not computed (missing balance-sheet lines are never assumed zero)`);
  })();

  return { dso, dio, dpo, ccc, flowBasis };
}

function deltaDays(
  subject: string,
  current: QualityFigure,
  prior: QualityFigure | null,
  priorPeriod: string | null,
  span: string,
): QualityFigure {
  if (current.kind === "declined") return decline(current.reason_code, subject, `${subject.replace(/ YoY$/u, "")} for the current period is not computed`);
  if (prior === null || priorPeriod === null) return decline("missing_input", subject, "no prior-year period matched by end date is on file");
  if (prior.kind === "declined") return decline(prior.reason_code, subject, `${subject.replace(/ YoY$/u, "")} for ${priorPeriod} is not computed`);
  const diff = sub(current.value, prior.value);
  return {
    kind: "value",
    value: diff,
    numeric_value: numericText(diff),
    display: formatQualityDisplay(diff, "days_delta"),
    unit: "days_delta",
    formula: `${current.period} − ${prior.period}`,
    period: span,
    operand_fact_ids: [...new Set([...current.operand_fact_ids, ...prior.operand_fact_ids])].sort((a, b) => a.localeCompare(b)),
  };
}

function sumFailure(side: string, end: IsoDate, sum: Exclude<BalanceSumResult, BalanceSum>): Readonly<{ code: AccountingQualityDeclineCode; why: string }> {
  if (sum.status === "missing") return { code: "missing_input", why: `${side} at ${end} is not on file` };
  switch (sum.reason) {
    case "debt_withheld":
      return { code: "absence_unverified", why: sum.text };
    case "conflict":
      return { code: "conflicting_evidence", why: `the ${side} lines at ${end} conflict or overlap, so they cannot be summed` };
    case "mixed_currency":
      return { code: "incompatible_currency", why: `the ${side} lines at ${end} are in different currencies` };
    case "missing":
      return { code: "missing_input", why: `a ${side} line reported before is missing or ineligible at ${end}, so it cannot be read as zero` };
  }
}

function resolveMarketCap(input: MarketCapInput | null | undefined): Readonly<{ value: ExactRational; currency: string; price_date: IsoDate }> | null {
  if (input == null) return null;
  const value = typeof input.value === "string" ? rational(input.value) : input.value;
  const currency = input.currency.trim().toUpperCase();
  if (value === null || currency === "") return null;
  return { value, currency, price_date: input.price_date };
}

/**
 * Computes exact-rational Working Capital & CCC, Earnings & Accrual Quality,
 * Credit & Full Enterprise Value Bridge, and quantitative red-flag warnings
 * directly from FactRow[].
 */
export function computeAccountingQuality(input: AccountingQualityInput): SectionStatus<AccountingQualityData> {
  const { rows } = input;
  const years = periodsOf(rows, "fiscal_y");
  const quarters = periodsOf(rows, "fiscal_q");
  const latestYear = years[0];
  if (latestYear === undefined) return { status: "not_on_file" };
  const priorYear = years.find((period) => endsStepsApart(latestYear.end, period.end, 12)) ?? null;
  const warnings: QualityWarning[] = [];

  // --- Working Capital & Cash Conversion Cycle ---
  // Prefer a newer quarter when both balance-sheet WC lines and LTM flows exist at that quarter end.
  const latestQuarter = quarters[0];
  const wcKeys = ["accounts_receivable", "inventory", "accounts_payable"] as const;
  const useQuarterLtm = latestQuarter !== undefined
    && latestQuarter.end > latestYear.end
    && wcKeys.some((key) => balancesAt(rows, latestQuarter.end).has(key))
    && (annualizedFlowAt(rows, "revenue", latestQuarter.end) !== null || cogsFlowAt(rows, latestQuarter.end) !== null);

  const wcEnd = useQuarterLtm ? latestQuarter.end : latestYear.end;
  const wcPeriodLabel = useQuarterLtm ? `LTM to ${latestQuarter.end}` : latestYear.label;
  const wcCurrent = workingCapitalAt(rows, wcEnd, wcPeriodLabel);

  const wcPriorPeriod = useQuarterLtm
    ? quarters.find((q) => endsStepsApart(wcEnd, q.end, 12)) ?? null
    : priorYear;
  const wcPriorLabel = wcPriorPeriod === null
    ? null
    : useQuarterLtm ? `LTM to ${wcPriorPeriod.end}` : wcPriorPeriod.label;
  const wcPrior = wcPriorPeriod === null ? null : workingCapitalAt(rows, wcPriorPeriod.end, wcPriorLabel!);
  const wcSpan = wcPriorLabel === null ? wcPeriodLabel : `${wcPriorLabel} to ${wcPeriodLabel}`;

  const dsoYoy = deltaDays("DSO YoY", wcCurrent.dso, wcPrior?.dso ?? null, wcPriorLabel, wcSpan);
  const dioYoy = deltaDays("DIO YoY", wcCurrent.dio, wcPrior?.dio ?? null, wcPriorLabel, wcSpan);
  const dpoYoy = deltaDays("DPO YoY", wcCurrent.dpo, wcPrior?.dpo ?? null, wcPriorLabel, wcSpan);
  const cccYoy = deltaDays("CCC YoY", wcCurrent.ccc, wcPrior?.ccc ?? null, wcPriorLabel, wcSpan);

  if (dsoYoy.kind === "value" && compareRationals(dsoYoy.value, TEN) > 0) {
    warnings.push({
      code: "dso_jump",
      severity: "red_flag",
      metric: "dso_yoy_days",
      message: `DSO jumped ${dsoYoy.display} YoY (> +10.00 days threshold): potential revenue pull-forward or collection deterioration.`,
    });
  }
  if (dioYoy.kind === "value" && compareRationals(dioYoy.value, TEN) > 0) {
    warnings.push({
      code: "dio_jump",
      severity: "red_flag",
      metric: "dio_yoy_days",
      message: `DIO jumped ${dioYoy.display} YoY (> +10.00 days threshold): potential inventory buildup or demand slowdown.`,
    });
  }

  const working_capital: WorkingCapitalSection = {
    period: wcPeriodLabel,
    period_end: wcEnd,
    flow_basis: wcCurrent.flowBasis,
    prior_period: wcPriorLabel,
    dso: wcCurrent.dso,
    dio: wcCurrent.dio,
    dpo: wcCurrent.dpo,
    ccc: wcCurrent.ccc,
    dso_yoy_days: dsoYoy,
    dio_yoy_days: dioYoy,
    dpo_yoy_days: dpoYoy,
    ccc_yoy_days: cccYoy,
  };

  // --- Earnings & Accrual Quality ---
  const fyEnd = latestYear.end;
  const fyLabel = latestYear.label;
  const fyBalances = balancesAt(rows, fyEnd);
  const balanceDates = [...new Set(rows.flatMap((row) =>
    row.metric_key === "total_assets" && row.period_end !== null && (row.period_kind === "point" || row.period_kind === "fiscal_y")
      ? [row.period_end]
      : [],
  ))].sort((a, b) => b.localeCompare(a));

  const sloanAccruals: QualityFigure = (() => {
    const niRow = latestYear.facts.get("net_income_consolidated") ?? latestYear.facts.get("net_income");
    const ocfRow = latestYear.facts.get("operating_cash_flow");
    const closeAssets = fyBalances.get("total_assets");
    const openEnd = balanceDates.find((date) => endsStepsApart(fyEnd, date, 12));
    const openAssets = openEnd === undefined ? undefined : balancesAt(rows, openEnd).get("total_assets");
    const missing: string[] = [];
    if (niRow === undefined) missing.push(`${fyLabel} net income`);
    if (ocfRow === undefined) missing.push(`${fyLabel} operating cash flow`);
    if (closeAssets === undefined) missing.push(`total assets at ${fyEnd}`);
    if (openAssets === undefined) missing.push(`opening total assets a year before ${fyEnd}`);
    if (missing.length > 0) return decline("missing_input", "Sloan accruals", `${listed(missing)} ${missing.length === 1 ? "is" : "are"} not on file`);
    const used = [niRow!, ocfRow!, openAssets!, closeAssets!];
    if (!oneCurrency(used)) return decline("incompatible_currency", "Sloan accruals", `${fyLabel} net income, OCF, and total assets are not in one currency`);
    const avgAssets = div(add(rational(openAssets!.value)!, rational(closeAssets!.value)!), TWO);
    if (rationalSign(avgAssets) <= 0) return decline("nonpositive_denominator", "Sloan accruals", `average total assets for ${fyLabel} is not positive`);
    const ratioPct = mul(div(sub(rational(niRow!.value)!, rational(ocfRow!.value)!), avgAssets), HUNDRED);
    const niName = niRow!.metric_key === "net_income_consolidated" ? "consolidated net income" : "net income";
    return valueFigure(
      ratioPct,
      "percent",
      fyLabel,
      `(${niName} − operating cash flow) / average total assets (${openEnd} and ${fyEnd})`,
      used,
    );
  })();

  if (sloanAccruals.kind === "value" && compareRationals(sloanAccruals.value, FIVE) > 0) {
    warnings.push({
      code: "high_sloan_accruals",
      severity: "red_flag",
      metric: "sloan_accruals",
      message: `Sloan accruals ratio of ${sloanAccruals.display} exceeds +5.00%: earnings are accrual-heavy relative to operating cash flow.`,
    });
  }

  const fcfLessSbc: QualityFigure = (() => {
    const ocfRow = latestYear.facts.get("operating_cash_flow");
    const capexRow = latestYear.facts.get("capex");
    const sbcRow = latestYear.facts.get("stock_based_compensation") ?? latestYear.facts.get("stock_based_compensation_expense");
    const missing: string[] = [];
    if (ocfRow === undefined) missing.push(`${fyLabel} operating cash flow`);
    if (capexRow === undefined) missing.push(`${fyLabel} capex`);
    if (sbcRow === undefined) missing.push(`${fyLabel} stock-based compensation`);
    if (missing.length > 0) return decline("missing_input", "FCF less SBC", `${listed(missing)} ${missing.length === 1 ? "is" : "are"} not on file`);
    const used = [ocfRow!, capexRow!, sbcRow!];
    if (!oneCurrency(used)) return decline("incompatible_currency", "FCF less SBC", `${fyLabel} OCF, capex, and SBC are not in one currency`);
    const fcf = sub(rational(ocfRow!.value)!, rational(capexRow!.value)!);
    const netFcf = sub(fcf, rational(sbcRow!.value)!);
    return valueFigure(netFcf, "currency", fyLabel, "(operating cash flow − capex) − stock-based compensation", used, currencyOf(ocfRow!));
  })();

  const marketCap = resolveMarketCap(input.market_cap);

  const fcfLessSbcYield: QualityFigure = (() => {
    if (fcfLessSbc.kind === "declined") return decline(fcfLessSbc.reason_code, "FCF less SBC yield", "FCF less SBC is not computed");
    if (marketCap === null) return decline("missing_input", "FCF less SBC yield", "market cap is not on file");
    if (rationalSign(marketCap.value) <= 0) return decline("nonpositive_denominator", "FCF less SBC yield", "market cap is not positive");
    if ((fcfLessSbc.currency ?? "") !== marketCap.currency) {
      return decline("incompatible_currency", "FCF less SBC yield", `FCF less SBC (${fcfLessSbc.currency ?? "unknown"}) and market cap (${marketCap.currency}) are not in one currency`);
    }
    const yieldPct = mul(div(fcfLessSbc.value, marketCap.value), HUNDRED);
    return {
      kind: "value",
      value: yieldPct,
      numeric_value: numericText(yieldPct),
      display: formatQualityDisplay(yieldPct, "percent"),
      unit: "percent",
      formula: "(FCF − SBC) / market cap",
      period: `${fyLabel}, market cap at ${marketCap.price_date}`,
      operand_fact_ids: fcfLessSbc.operand_fact_ids,
    };
  })();

  const incrementalOperatingMargin: QualityFigure = (() => {
    if (priorYear === null) return decline("missing_input", "Incremental operating margin", `no fiscal year ending a year before ${fyLabel} is on file`);
    const revCurr = latestYear.facts.get("revenue");
    const revPrior = priorYear.facts.get("revenue");
    const ebitCurr = latestYear.facts.get("operating_income");
    const ebitPrior = priorYear.facts.get("operating_income");
    const missing: string[] = [];
    if (revCurr === undefined) missing.push(`${fyLabel} revenue`);
    if (revPrior === undefined) missing.push(`${priorYear.label} revenue`);
    if (ebitCurr === undefined) missing.push(`${fyLabel} operating income`);
    if (ebitPrior === undefined) missing.push(`${priorYear.label} operating income`);
    if (missing.length > 0) return decline("missing_input", "Incremental operating margin", `${listed(missing)} ${missing.length === 1 ? "is" : "are"} not on file`);
    const used = [ebitCurr!, ebitPrior!, revCurr!, revPrior!];
    if (!oneCurrency(used)) return decline("incompatible_currency", "Incremental operating margin", `${priorYear.label} and ${fyLabel} revenue and operating income are not in one currency`);
    const deltaRev = sub(rational(revCurr!.value)!, rational(revPrior!.value)!);
    if (rationalSign(deltaRev) === 0) return decline("zero_denominator", "Incremental operating margin", `revenue did not change from ${priorYear.label} to ${fyLabel}`);
    const deltaEbit = sub(rational(ebitCurr!.value)!, rational(ebitPrior!.value)!);
    const pct = mul(div(deltaEbit, deltaRev), HUNDRED);
    const directionNote = rationalSign(deltaRev) < 0 ? " (revenue contracted YoY)" : "";
    return valueFigure(
      pct,
      "percent",
      `${priorYear.label} to ${fyLabel}`,
      `(operating income ${fyLabel} − ${priorYear.label}) / (revenue ${fyLabel} − ${priorYear.label})${directionNote}`,
      used,
    );
  })();

  const ruleOf40: QualityFigure = (() => {
    if (priorYear === null) return decline("missing_input", "Rule of 40", `no fiscal year ending a year before ${fyLabel} is on file`);
    const revCurr = latestYear.facts.get("revenue");
    const revPrior = priorYear.facts.get("revenue");
    const ocfRow = latestYear.facts.get("operating_cash_flow");
    const capexRow = latestYear.facts.get("capex");
    const missing: string[] = [];
    if (revCurr === undefined) missing.push(`${fyLabel} revenue`);
    if (revPrior === undefined) missing.push(`${priorYear.label} revenue`);
    if (ocfRow === undefined) missing.push(`${fyLabel} operating cash flow`);
    if (capexRow === undefined) missing.push(`${fyLabel} capex`);
    if (missing.length > 0) return decline("missing_input", "Rule of 40", `${listed(missing)} ${missing.length === 1 ? "is" : "are"} not on file`);
    const used = [revCurr!, revPrior!, ocfRow!, capexRow!];
    if (!oneCurrency(used)) return decline("incompatible_currency", "Rule of 40", `${priorYear.label} and ${fyLabel} revenue and cash flow figures are not in one currency`);
    const r0 = rational(revPrior!.value)!;
    const r1 = rational(revCurr!.value)!;
    if (rationalSign(r0) <= 0 || rationalSign(r1) <= 0) return decline("nonpositive_denominator", "Rule of 40", "revenue is not positive in both years");
    const revGrowthPct = mul(div(sub(r1, r0), r0), HUNDRED);
    const fcf = sub(rational(ocfRow!.value)!, rational(capexRow!.value)!);
    const fcfMarginPct = mul(div(fcf, r1), HUNDRED);
    return valueFigure(
      add(revGrowthPct, fcfMarginPct),
      "percent",
      fyLabel,
      `revenue YoY growth (${priorYear.label} to ${fyLabel}) + FCF margin (${fyLabel})`,
      used,
    );
  })();

  const deferredRevVsRevSpread: QualityFigure = (() => {
    if (priorYear === null) return decline("missing_input", "Deferred revenue vs. revenue growth spread", `no fiscal year ending a year before ${fyLabel} is on file`);
    const revCurr = latestYear.facts.get("revenue");
    const revPrior = priorYear.facts.get("revenue");
    const priorBalances = balancesAt(rows, priorYear.end);
    const drCurr = fyBalances.get("deferred_revenue");
    const drPrior = priorBalances.get("deferred_revenue");
    const rpoCurr = fyBalances.get("remaining_performance_obligations");
    const rpoPrior = priorBalances.get("remaining_performance_obligations");

    const useDr = drCurr !== undefined && drPrior !== undefined;
    const useRpo = !useDr && rpoCurr !== undefined && rpoPrior !== undefined;
    const leadCurr = useDr ? drCurr : useRpo ? rpoCurr : undefined;
    const leadPrior = useDr ? drPrior : useRpo ? rpoPrior : undefined;
    const leadName = useDr ? "deferred revenue" : "remaining performance obligations (RPO)";

    const missing: string[] = [];
    if (revCurr === undefined) missing.push(`${fyLabel} revenue`);
    if (revPrior === undefined) missing.push(`${priorYear.label} revenue`);
    if (leadCurr === undefined || leadPrior === undefined) missing.push(`current and prior-year deferred revenue or RPO (${priorYear.end} and ${fyEnd})`);
    if (missing.length > 0) return decline("missing_input", "Deferred revenue vs. revenue growth spread", `${listed(missing)} ${missing.length === 1 ? "is" : "are"} not on file`);

    const used = [leadCurr!, leadPrior!, revCurr!, revPrior!];
    if (!oneCurrency(used)) return decline("incompatible_currency", "Deferred revenue vs. revenue growth spread", `${leadName} and revenue are not in one currency`);
    const l0 = rational(leadPrior!.value)!;
    const l1 = rational(leadCurr!.value)!;
    const r0 = rational(revPrior!.value)!;
    const r1 = rational(revCurr!.value)!;
    if (rationalSign(l0) <= 0) return decline("nonpositive_denominator", "Deferred revenue vs. revenue growth spread", `${priorYear.label} ${leadName} is not positive`);
    if (rationalSign(r0) <= 0) return decline("nonpositive_denominator", "Deferred revenue vs. revenue growth spread", `${priorYear.label} revenue is not positive`);
    const leadGrowthPct = mul(div(sub(l1, l0), l0), HUNDRED);
    const revGrowthPct = mul(div(sub(r1, r0), r0), HUNDRED);
    return valueFigure(
      sub(leadGrowthPct, revGrowthPct),
      "percentage_points",
      `${priorYear.label} to ${fyLabel}`,
      `${leadName} YoY growth % − revenue YoY growth % (percentage points)`,
      used,
    );
  })();

  const pctOfRevenue = (subject: string, metricKey: string, lineName: string): QualityFigure => {
    const lineRow = latestYear.facts.get(metricKey);
    const revRow = latestYear.facts.get("revenue");
    const missing: string[] = [];
    if (lineRow === undefined) missing.push(`${fyLabel} ${lineName}`);
    if (revRow === undefined) missing.push(`${fyLabel} revenue`);
    if (missing.length > 0) return decline("missing_input", subject, `${listed(missing)} ${missing.length === 1 ? "is" : "are"} not on file`);
    const used = [lineRow!, revRow!];
    if (!oneCurrency(used)) return decline("incompatible_currency", subject, `${fyLabel} ${lineName} and revenue are not in one currency`);
    const revVal = rational(revRow!.value)!;
    if (rationalSign(revVal) <= 0) return decline("nonpositive_denominator", subject, `${fyLabel} revenue is not positive`);
    return valueFigure(mul(div(rational(lineRow!.value)!, revVal), HUNDRED), "percent", fyLabel, `${lineName} / revenue`, used);
  };

  const earnings_quality: EarningsQualitySection = {
    period: fyLabel,
    period_end: fyEnd,
    sloan_accruals: sloanAccruals,
    fcf_less_sbc: fcfLessSbc,
    fcf_less_sbc_yield: fcfLessSbcYield,
    incremental_operating_margin: incrementalOperatingMargin,
    rule_of_40: ruleOf40,
    deferred_rev_vs_rev_spread: deferredRevVsRevSpread,
    rd_pct_revenue: pctOfRevenue("R&D % of revenue", "research_and_development", "R&D expense"),
    sga_pct_revenue: pctOfRevenue("SG&A % of revenue", "sga_expense", "SG&A expense"),
  };

  // --- Credit & Full Enterprise Value Bridge ---
  const sumsAt = (end: IsoDate, balances: ReadonlyMap<string, FactRow>): Readonly<{ cash: BalanceSumResult; debt: BalanceSumResult }> => {
    const debtRow = balances.get("total_debt");
    return {
      cash: balanceSum(balances, "cash", rows, end, input.balance_presence),
      debt: debtRow !== undefined
        ? { status: "ok", value: rational(debtRow.value)!, rows: [debtRow], absent: [], leases: [] }
        : balanceSum(balances, "debt", rows, end, input.balance_presence, input.balance_faces),
    };
  };
  const { cash: cashSum, debt: debtSum } = sumsAt(fyEnd, fyBalances);
  // The bridge sits beside the valuation's LTM EV, so it takes that EV's balance sheet, not the fiscal year's.
  const bridgeEnd = input.ev_balance_date ?? fyEnd;
  const bridgeBalances = bridgeEnd === fyEnd ? fyBalances : balancesAt(rows, bridgeEnd);
  const bridgeSums = bridgeEnd === fyEnd ? { cash: cashSum, debt: debtSum } : sumsAt(bridgeEnd, bridgeBalances);

  const fullEvBridge: FullEvBridge = (() => {
    const { cash: cashSum, debt: debtSum } = bridgeSums;
    if (marketCap === null) return decline("missing_input", "Full enterprise value bridge", "market cap is not on file");
    if (rationalSign(marketCap.value) <= 0) return decline("nonpositive_denominator", "Full enterprise value bridge", "market cap is not positive");
    if (debtSum.status !== "ok") {
      const f = sumFailure("total debt", bridgeEnd, debtSum);
      return decline(f.code, "Full enterprise value bridge", f.why);
    }
    if (cashSum.status !== "ok") {
      const f = sumFailure("cash and investments", bridgeEnd, cashSum);
      return decline(f.code, "Full enterprise value bridge", f.why);
    }
    const baseBalanceRows = [...debtSum.rows, ...cashSum.rows];
    if (baseBalanceRows.length > 0 && !oneCurrency(baseBalanceRows, marketCap.currency)) {
      return decline("incompatible_currency", "Full enterprise value bridge", `market cap (${marketCap.currency}) and balance-sheet debt/cash lines are not in one currency`);
    }

    const prefRow = bridgeBalances.get("preferred_stock");
    const nciRow = bridgeBalances.get("noncontrolling_interest");
    const extraRows = [prefRow, nciRow].filter((row): row is FactRow => row !== undefined);
    if (extraRows.length > 0 && !oneCurrency(extraRows, marketCap.currency)) {
      return decline("incompatible_currency", "Full enterprise value bridge", `preferred stock or noncontrolling interest is not in ${marketCap.currency}`);
    }

    // No balance-sheet read records preferred stock or NCI as absent (balance_line_absences covers cash and debt lines), so
    // a line not on file is never counted as zero: the bridge leaves it out and its label names it.
    let ev = sub(add(marketCap.value, debtSum.value), cashSum.value);
    const formulaParts = ["market cap", "+ certified total debt", "− certified cash and investments"];
    const extra = (row: FactRow | undefined, name: string): QualityValue | null => {
      if (row === undefined) return null;
      const val = rational(row.value)!;
      ev = add(ev, val);
      formulaParts.push(`+ ${name}`);
      return valueFigure(val, "currency", `at ${bridgeEnd}`, `${name} on balance sheet`, [row], marketCap.currency);
    };
    const preferredFigure = extra(prefRow, "preferred stock");
    const nciFigure = extra(nciRow, "noncontrolling interest");
    const excluded = ([[prefRow, "preferred_stock", "preferred stock"], [nciRow, "noncontrolling_interest", "noncontrolling interest"]] as const)
      .filter(([row]) => row === undefined);
    const unverified = excluded.map(([, key]) => key);
    const excludedNames = listed(excluded.map(([, , name]) => name));
    const notes = excluded.map(([, , name]) => `${name[0]!.toUpperCase()}${name.slice(1)} at ${bridgeEnd} is not on file and no balance-sheet read proves it absent, so the enterprise value leaves it out (not assumed zero).`);

    const proven = provenAbsent(formulaParts.join(" "), [cashSum, debtSum]);
    if (proven.notes.length > 0) notes.push(...proven.notes);
    const allOperands = [...baseBalanceRows, ...extraRows];
    const enterpriseValue = proved(valueFigure(
      ev, "currency", `balance sheet at ${bridgeEnd}, market cap at ${marketCap.price_date}`,
      excluded.length === 0 ? proven.formula : `${proven.formula}; leaves out ${excludedNames}, not on file`, allOperands, marketCap.currency,
    ), proven);
    const debtProof = provenAbsent("certified total debt", [debtSum]);
    const cashProof = provenAbsent("certified cash and investments", [cashSum]);

    return {
      kind: "value",
      balance_date: bridgeEnd,
      enterprise_value: excluded.length === 0 ? enterpriseValue : { ...enterpriseValue, label: `Enterprise value excluding ${excludedNames} (not on file)` },
      market_cap: valueFigure(marketCap.value, "currency", `at ${marketCap.price_date}`, "market cap input", [], marketCap.currency),
      total_debt: proved(valueFigure(debtSum.value, "currency", `at ${bridgeEnd}`, debtProof.formula, debtSum.rows, marketCap.currency), debtProof),
      cash_and_investments: proved(valueFigure(cashSum.value, "currency", `at ${bridgeEnd}`, cashProof.formula, cashSum.rows, marketCap.currency), cashProof),
      preferred_stock: preferredFigure,
      noncontrolling_interest: nciFigure,
      unverified_lines: unverified,
      notes,
    };
  })();

  const netDebtToEbitda: QualityFigure = (() => {
    if (debtSum.status !== "ok") {
      const f = sumFailure("total debt", fyEnd, debtSum);
      return decline(f.code, "Net debt / EBITDA", f.why);
    }
    if (cashSum.status !== "ok") {
      const f = sumFailure("cash and investments", fyEnd, cashSum);
      return decline(f.code, "Net debt / EBITDA", f.why);
    }
    const ebitRow = latestYear.facts.get("operating_income");
    const daRow = latestYear.facts.get("depreciation_and_amortization");
    const missing: string[] = [];
    if (ebitRow === undefined) missing.push(`${fyLabel} operating income`);
    if (daRow === undefined) missing.push(`${fyLabel} depreciation and amortization`);
    if (missing.length > 0) return decline("missing_input", "Net debt / EBITDA", `${listed(missing)} ${missing.length === 1 ? "is" : "are"} not on file`);
    const used = [...debtSum.rows, ...cashSum.rows, ebitRow!, daRow!];
    if (!oneCurrency(used)) return decline("incompatible_currency", "Net debt / EBITDA", `${fyLabel} debt, cash, operating income, and D&A are not in one currency`);
    const ebitda = add(rational(ebitRow!.value)!, rational(daRow!.value)!);
    if (rationalSign(ebitda) <= 0) return decline("nonpositive_denominator", "Net debt / EBITDA", `${fyLabel} EBITDA (operating income + D&A) is not positive`);
    const netDebt = sub(debtSum.value, cashSum.value);
    const proven = provenAbsent("(certified total debt − certified cash) / (operating income + D&A)", [cashSum, debtSum]);
    return proved(valueFigure(div(netDebt, ebitda), "multiple", fyLabel, proven.formula, used), proven);
  })();

  const interestCoverage: QualityFigure = (() => {
    const ebitRow = latestYear.facts.get("operating_income");
    const intRow = latestYear.facts.get("interest_expense");
    const missing: string[] = [];
    if (ebitRow === undefined) missing.push(`${fyLabel} operating income`);
    if (intRow === undefined) missing.push(`${fyLabel} interest expense`);
    if (missing.length > 0) return decline("missing_input", "Interest coverage", `${listed(missing)} ${missing.length === 1 ? "is" : "are"} not on file`);
    const used = [ebitRow!, intRow!];
    if (!oneCurrency(used)) return decline("incompatible_currency", "Interest coverage", `${fyLabel} operating income and interest expense are not in one currency`);
    const intVal = rational(intRow!.value)!;
    if (rationalSign(intVal) <= 0) return decline("nonpositive_denominator", "Interest coverage", `${fyLabel} interest expense is not positive`);
    // Interest filed under a narrower concept (nonoperating, or on debt alone) is named, so the coverage reads as what it divides by.
    const interestName = figureLabel("interest_expense", intRow!.concept_scopes ?? [])!.replace(/^I/u, "i");
    const formula = `operating income / ${interestName}`;
    return { ...valueFigure(div(rational(ebitRow!.value)!, intVal), "multiple", fyLabel, formula, used), label: `Interest coverage (${formula})` };
  })();

  return {
    status: "ok",
    data: {
      period: fyLabel,
      period_end: fyEnd,
      working_capital,
      earnings_quality,
      credit_and_ev: {
        period: fyLabel,
        period_end: fyEnd,
        full_ev_bridge: fullEvBridge,
        net_debt_to_ebitda: netDebtToEbitda,
        interest_coverage: interestCoverage,
      },
      warnings,
    },
  };
}

/** Renders the accounting quality, working capital, EV bridge, and credit analysis as Markdown lines. */
export function accountingQualityMarkdown(data: AccountingQualityData): string[] {
  const fmt = (label: string, fig: QualityFigure): string =>
    fig.kind === "value" ? `- ${fig.label ?? label} (${fig.period}): ${fig.display}` : `- ${fig.text}`;
  const wc = data.working_capital;
  const eq = data.earnings_quality;
  const ce = data.credit_and_ev;

  const out: string[] = [
    `### Working capital & cash conversion cycle (${wc.period}, ${wc.flow_basis} flows)`,
    fmt("DSO", wc.dso),
    fmt("DIO", wc.dio),
    fmt("DPO", wc.dpo),
    fmt("Cash conversion cycle (CCC)", wc.ccc),
    fmt("DSO YoY change", wc.dso_yoy_days),
    fmt("DIO YoY change", wc.dio_yoy_days),
    fmt("DPO YoY change", wc.dpo_yoy_days),
    fmt("CCC YoY change", wc.ccc_yoy_days),
    "",
    `### Earnings & accrual quality (${eq.period})`,
    fmt("Sloan accruals ((NI − OCF) / Avg Assets)", eq.sloan_accruals),
    fmt("FCF less SBC", eq.fcf_less_sbc),
    fmt("FCF less SBC yield", eq.fcf_less_sbc_yield),
    fmt("Incremental operating margin (ΔEBIT / ΔRev)", eq.incremental_operating_margin),
    fmt("Rule of 40 (Rev growth + FCF margin)", eq.rule_of_40),
    fmt("Deferred revenue / RPO vs. revenue growth spread", eq.deferred_rev_vs_rev_spread),
    fmt("R&D % of revenue", eq.rd_pct_revenue),
    fmt("SG&A % of revenue", eq.sga_pct_revenue),
    "",
    `### Credit & full enterprise value bridge (${ce.period})`,
  ];

  if (ce.full_ev_bridge.kind === "declined") {
    out.push(`- ${ce.full_ev_bridge.text}`);
  } else {
    const b = ce.full_ev_bridge;
    const bridgeParts = [
      `Market cap ${b.market_cap.display}`,
      `+ Total debt ${b.total_debt.display}`,
      `− Cash & investments ${b.cash_and_investments.display}`,
      ...(b.preferred_stock ? [`+ Preferred stock ${b.preferred_stock.display}`] : []),
      ...(b.noncontrolling_interest ? [`+ Noncontrolling interest ${b.noncontrolling_interest.display}`] : []),
    ];
    out.push(`- ${b.enterprise_value.label ?? "Full enterprise value bridge"} (${b.enterprise_value.period}): ${b.enterprise_value.display} = ${bridgeParts.join(" ")}`);
    for (const note of b.notes) out.push(`  - Note: ${note}`);
  }

  out.push(
    fmt("Net debt / EBITDA", ce.net_debt_to_ebitda),
    fmt("Interest coverage", ce.interest_coverage),
  );

  if (data.warnings.length > 0) {
    out.push("", "### Accounting quality warnings");
    for (const warning of data.warnings) {
      out.push(`- RED FLAG [${warning.code}]: ${warning.message}`);
    }
  }

  return out;
}
