// The verified-finance release gate's fixtures.
//
// Golden cases: plans over bound inputs, and selections over candidate
// disclosures, whose expected outcomes are computed here from the source
// tokens with an independent exact-rational oracle (BigInt; no production
// arithmetic, rounding, or selection code). Each case names the reviewed rule
// it exercises.
//
// Mutants: a correct sealed unit tampered one way at a time — a changed
// result, unit, period, cutoff, definition, peer count, P/E assumption, or a
// number written as words — always with valid source and fact ids. The verifier must reject every
// one; a verifier that rejects everything fails the valid baseline instead.

import {
  hashCanonical,
  validateFinancialPlan,
  type FinancialPlan,
  type GraphEvaluation,
  type LocalId,
  type ReportedMetricNode,
  type SlotBinding,
} from "../services/financial-core/src/index.ts";
import { mutable as mutablePlan, planFixture, scenarioPlanFixture } from "../services/financial-core/test/fixtures.ts";
import { boundInput, type InputSpec } from "../services/financial-core/test/operand-fixtures.ts";
import { addRational, compareRational, divideRational, multiplyRational, rational, reduce, type Rational } from "../services/financial-core/test/rational-oracle.ts";
import type { InputCandidate } from "../services/financial-engine/src/ports.ts";
import type { SelectionPolicy, SlotSelection } from "../services/financial-engine/src/select-inputs.ts";
import type { FinancialUnitRecords } from "../services/snapshot/src/financial-verifier-loader.ts";
import type { FinancialSealContext } from "../services/snapshot/src/financial-verifier.ts";
import { mutable, SCENARIO_SEAL_CONTEXT, scenarioRecords, SEAL_CONTEXT, validRecords } from "../services/snapshot/test/financial-fixtures.ts";

// --- independent oracle extensions -----------------------------------------

function subtractRational(a: Rational, b: Rational): Rational {
  return reduce({ n: a.n * b.d - b.n * a.d, d: a.d * b.d });
}

/** Rounds to `digits` significant digits, ties to even (numeric-policy.v1 as documented, not as implemented). */
function roundSignificant(value: Rational, digits: number): Rational {
  if (value.n === 0n) return value;
  const negative = value.n < 0n;
  const magnitude = { n: negative ? -value.n : value.n, d: value.d };
  let exponent = 0; // 10^exponent <= magnitude < 10^(exponent + 1)
  while (compareRational(magnitude, { n: 10n ** BigInt(exponent + 1), d: 1n }) >= 0) exponent += 1;
  while (compareRational(magnitude, { n: 1n, d: 10n ** BigInt(-exponent) }) < 0) exponent -= 1;
  const shift = digits - 1 - exponent;
  const scaled = shift >= 0 ? { n: magnitude.n * 10n ** BigInt(shift), d: magnitude.d } : { n: magnitude.n, d: magnitude.d * 10n ** BigInt(-shift) };
  let quotient = scaled.n / scaled.d;
  const twice = 2n * (scaled.n % scaled.d);
  if (twice > scaled.d || (twice === scaled.d && quotient % 2n === 1n)) quotient += 1n;
  const rounded = shift >= 0 ? reduce({ n: quotient, d: 10n ** BigInt(shift) }) : reduce({ n: quotient * 10n ** BigInt(-shift), d: 1n });
  return negative ? { n: -rounded.n, d: rounded.d } : rounded;
}

/** A quotient as the policy presents it: exact when it terminates within 50 significant digits, otherwise rounded. */
function policyQuotient(numerator: string, denominator: string): { value: Rational; exact: boolean } {
  const exact = divideRational(rational(numerator), rational(denominator));
  const rounded = roundSignificant(exact, 50);
  return { value: rounded, exact: compareRational(rounded, exact) === 0 };
}

// --- golden computation cases ------------------------------------------------

export type GoldenCategory =
  | "exact_source_token" | "calendar_53_week" | "restatement" | "public_versus_ingestion" | "date_only_uncertainty"
  | "negative_base" | "zero_denominator" | "precision_limit" | "partial_cohort" | "eps_scenarios";

export type GoldenExpectation =
  | Readonly<{ kind: "value"; value: Rational; exact: boolean }>
  | Readonly<{ kind: "gap"; reason_code: string }>
  | Readonly<{ kind: "predicate"; outcome: boolean }>
  | Readonly<{ kind: "ranking"; requested: number; evaluated: number; complete: boolean; extreme: ReadonlyArray<string> | null }>;

export type ComputationCase = Readonly<{
  id: string;
  category: GoldenCategory;
  rule: string;
  plan: FinancialPlan;
  bindings: ReadonlyMap<LocalId, SlotBinding>;
  expected: Readonly<Record<string, GoldenExpectation>>;
}>;

type Node = Record<string, unknown> & { node_id: string };
const HASH = "c".repeat(64);

const reported = (nodeId: string, slot: string, metric: string, fiscalYear = 2023, fiscalPeriod = "FY"): Node => ({
  node_id: nodeId, operation: "reported_metric", operation_version: "reported_metric.v1", subject_slot: slot, metric_key: metric,
  period: { kind: "fiscal_period", fiscal_year: fiscalYear, fiscal_period: fiscalPeriod },
});

function plan(operations: Node[], outputs: string[], thresholds: ReadonlyArray<{ id: string; value: string; unit: unknown }> = [], slots = ["a", "b"]): FinancialPlan {
  const base = planFixture();
  const members = [
    ...base.subjects.members,
    { slot_id: "c", subject_ref: { kind: "issuer", id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, display_order: 2, role: "peer" },
  ].filter((member) => slots.includes(member.slot_id));
  const metrics = [...new Set(operations.flatMap((node) => (typeof node.metric_key === "string" ? [node.metric_key] : [])))];
  const validated = validateFinancialPlan({
    ...base,
    subjects: { ...base.subjects, requested_count: members.length, resolved_count: members.length, members },
    metric_definitions: metrics.map((key) => ({ metric_key: key, definition_version: `${key}.v1` })),
    operations: operations.map((node) => ({ operation_version: `${String(node.operation)}.v1`, ...node })),
    outputs: outputs.map((nodeId) => ({ output_id: `out_${nodeId}`, node_id: nodeId, unit_id: "section" })),
    thresholds: thresholds.map((threshold) => ({ threshold_id: threshold.id, value: threshold.value, unit: threshold.unit, attribution: { kind: "user_request", ref: "chat:turn:1" } })),
  });
  if (!validated.ok) throw new Error(`golden plan is invalid: ${JSON.stringify(validated.issues)}`);
  return validated.value;
}

function bound(nodeId: string, spec: InputSpec): [LocalId, SlotBinding] {
  const input = { ...boundInput(spec), input_slot: nodeId };
  return [nodeId, { status: "bound", input, payload_hash: hashCanonical("bound_input", input), candidate_set_digest: HASH }];
}

const gapBinding = (nodeId: string, reason: string): [LocalId, SlotBinding] =>
  [nodeId, { status: "gap", reason_code: reason as never, candidate_set_digest: HASH }];

const FY = (year: number) => ({ start: `${year}-01-01`, end: `${year}-12-31`, fiscal_year: year, fiscal_period: "FY" as const });
const value = (token: string): GoldenExpectation => ({ kind: "value", value: rational(token), exact: true });
const quotient = (numerator: string, denominator: string): GoldenExpectation => ({ kind: "value", ...policyQuotient(numerator, denominator) });

function fcfCase(id: string, category: GoldenCategory, rule: string, ocf: string, capex: string, expected: GoldenExpectation): ComputationCase {
  return {
    id, category, rule,
    plan: plan([reported("ocf", "a", "operating_cash_flow"), reported("capex", "a", "capex"), { node_id: "fcf", operation: "free_cash_flow", operating_cash_flow: "ocf", capex: "capex" }], ["fcf"], [], ["a"]),
    bindings: new Map([bound("ocf", { metric: "operating_cash_flow", value: ocf, ...FY(2023) }), bound("capex", { metric: "capex", value: capex, ...FY(2023) })]),
    expected: { out_fcf: expected },
  };
}

const CASH_SIDE = ["cash_and_equivalents", "marketable_securities_current", "marketable_securities_noncurrent", "short_term_investments", "debt_securities_current", "marketable_securities"];
const DEBT_SIDE = [
  "long_term_debt_current", "long_term_debt_noncurrent", "commercial_paper", "short_term_borrowings",
  "other_short_term_borrowings", "long_term_debt_and_lease_current", "long_term_debt_and_lease_noncurrent", "debt_current",
];
// Each total a filing may report beside the lines inside it (ADR 0006, net_cash.v2 and total_debt.v2).
const INSIDE: Readonly<Record<string, ReadonlyArray<string>>> = {
  marketable_securities: ["marketable_securities_current", "marketable_securities_noncurrent"],
  short_term_borrowings: ["other_short_term_borrowings"],
  long_term_debt_and_lease_current: ["long_term_debt_current"],
  long_term_debt_and_lease_noncurrent: ["long_term_debt_noncurrent"],
  debt_current: ["long_term_debt_current", "commercial_paper", "short_term_borrowings", "other_short_term_borrowings", "long_term_debt_and_lease_current"],
};
const AAPL_FY2026_BALANCES: Readonly<Record<string, string>> = {
  cash_and_equivalents: "36305000000", marketable_securities_current: "20417000000", marketable_securities_noncurrent: "80213000000",
  commercial_paper: "1997000000", long_term_debt_current: "9906000000", long_term_debt_noncurrent: "68208000000",
};

const CISCO_FY2026_BALANCES: Readonly<Record<string, string>> = {
  cash_and_equivalents: "7218000000", short_term_investments: "8700000000",
  debt_current: "10161000000", long_term_debt_current: "3500000000", long_term_debt_noncurrent: "19372000000",
};

const AAPL_WITHOUT_NONCURRENT = Object.fromEntries(Object.entries(AAPL_FY2026_BALANCES).filter(([key]) => key !== "marketable_securities_noncurrent"));

/** Cash and securities less debt (ADR 0006), from the balances reported; a key not given is unreported, and a line inside a reported total counts in the total. */
function oracleNetCash(balances: Readonly<Record<string, string>>): { net_cash: Rational; total_debt: Rational } {
  const counted = (key: string) => key in balances && !Object.entries(INSIDE).some(([total, lines]) => total in balances && lines.includes(key));
  const sum = (keys: string[]) => keys.filter(counted).reduce((total, key) => addRational(total, rational(balances[key]!)), rational("0"));
  return { net_cash: subtractRational(sum(CASH_SIDE), sum(DEBT_SIDE)), total_debt: sum(DEBT_SIDE) };
}

function balanceSumCase(id: string, category: GoldenCategory, rule: string, balances: Readonly<Record<string, string>>, expected: Readonly<Record<"out_net_cash" | "out_total_debt", GoldenExpectation>>): ComputationCase {
  const wired = (keys: string[]) => Object.fromEntries(keys.map((key) => [key, key]));
  const yearEnd = { kind: "instant" as const, end: "2023-12-31", fiscal_year: 2023, fiscal_period: "FY" as const };
  return {
    id, category, rule,
    plan: plan([
      ...[...CASH_SIDE, ...DEBT_SIDE].map((key) => reported(key, "a", key)),
      { node_id: "net_cash", operation: "net_cash", operation_version: "net_cash.v2", ...wired([...CASH_SIDE, ...DEBT_SIDE]) },
      { node_id: "total_debt", operation: "total_debt", operation_version: "total_debt.v2", ...wired(DEBT_SIDE) },
    ], ["net_cash", "total_debt"], [], ["a"]),
    bindings: new Map([...CASH_SIDE, ...DEBT_SIDE].map((key) => key in balances ? bound(key, { metric: key, value: balances[key]!, ...yearEnd }) : gapBinding(key, "missing_input"))),
    expected,
  };
}

const balanceValues = (balances: Readonly<Record<string, string>>) => {
  const oracle = oracleNetCash(balances);
  return { out_net_cash: { kind: "value", value: oracle.net_cash, exact: true }, out_total_debt: { kind: "value", value: oracle.total_debt, exact: true } } as const;
};

// A 52/53-week fiscal year: Q4 runs 14 weeks (98 days) and is still one quarter.
const QUARTERS_53_WEEK = [
  { fiscal_period: "Q1" as const, start: "2023-01-01", end: "2023-04-01", value: "90753000000.25" },
  { fiscal_period: "Q2" as const, start: "2023-04-02", end: "2023-07-01", value: "81797000000" },
  { fiscal_period: "Q3" as const, start: "2023-07-02", end: "2023-09-30", value: "89498000000" },
  { fiscal_period: "Q4" as const, start: "2023-10-01", end: "2024-01-06", value: "119575000000.75" },
];

function trailingSumCase(id: string, rule: string, quarters: typeof QUARTERS_53_WEEK, expected: GoldenExpectation): ComputationCase {
  const nodes = quarters.map((quarter) => reported(`q_${quarter.fiscal_period.toLowerCase()}`, "a", "revenue", 2023, quarter.fiscal_period));
  return {
    id, category: "calendar_53_week", rule,
    plan: plan([...nodes, { node_id: "ttm", operation: "trailing_sum", quarters: nodes.map((node) => node.node_id) }], ["ttm"], [], ["a"]),
    bindings: new Map(quarters.map((quarter) => bound(`q_${quarter.fiscal_period.toLowerCase()}`, { metric: "revenue", value: quarter.value, start: quarter.start, end: quarter.end, fiscal_year: 2023, fiscal_period: quarter.fiscal_period }))),
    expected: { out_ttm: expected },
  };
}

/** FY2023 diluted EPS times a bear, base, and bull P/E the user supplied (#201). */
function scenarioCase(id: string, rule: string, eps: string, multiples: Readonly<{ bear: string; base: string; bull: string }>, expected: (multiple: string) => GoldenExpectation): ComputationCase {
  const draft = mutablePlan(scenarioPlanFixture(multiples));
  const validated = validateFinancialPlan(draft);
  if (!validated.ok) throw new Error(`golden plan is invalid: ${JSON.stringify(validated.issues)}`);
  return {
    id, category: "eps_scenarios", rule,
    plan: validated.value,
    bindings: new Map([bound("eps", { metric: "eps_diluted", value: eps, unit: { kind: "currency_per_share", currency: "USD" }, share_basis: "diluted", ...FY(2023) })]),
    expected: { out_bear: expected(multiples.bear), out_base: expected(multiples.base), out_bull: expected(multiples.bull) },
  };
}

const product = (eps: string) => (multiple: string): GoldenExpectation => ({ kind: "value", value: multiplyRational(rational(eps), rational(multiple)), exact: true });

export const COMPUTATION_CASES: ReadonlyArray<ComputationCase> = [
  scenarioCase("scenario-eps-4", "Diluted EPS of 4 at 20x, 25x, and 30x is 80, 100, and 120 per share, exactly.", "4", { bear: "20", base: "25", bull: "30" }, product("4")),
  scenarioCase("scenario-fractional", "A fractional EPS and multiple multiply exactly: 1.23 × 17.5 is 21.525.", "1.23", { bear: "17.5", base: "0.5", bull: "333.333333333333333333333333" }, product("1.23")),
  scenarioCase("scenario-zero-eps", "Zero EPS is not applicable to a P/E scenario, never a zero value.", "0", { bear: "20", base: "25", bull: "30" }, () => ({ kind: "gap", reason_code: "non_positive_base" })),
  scenarioCase("scenario-negative-eps", "A loss per share is not applicable to a P/E scenario, never a negative value.", "-1.25", { bear: "20", base: "25", bull: "30" }, () => ({ kind: "gap", reason_code: "non_positive_base" })),
  {
    id: "reported-token-exact", category: "exact_source_token",
    rule: "A reported value is the source token exactly, with no float conversion or trimming.",
    plan: plan([reported("a_rev", "a", "revenue")], ["a_rev"], [], ["a"]),
    bindings: new Map([bound("a_rev", { metric: "revenue", value: "383285000000.123456789012345678", ...FY(2023) })]),
    expected: { out_a_rev: value("383285000000.123456789012345678") },
  },
  {
    id: "reported-token-scaled", category: "exact_source_token",
    rule: "A token reported in millions is the token times its declared scale.",
    plan: plan([reported("a_rev", "a", "revenue")], ["a_rev"], [], ["a"]),
    bindings: new Map([bound("a_rev", { metric: "revenue", value: "383285.25", scale: "1000000", native: "383285250000", ...FY(2023) })]),
    expected: { out_a_rev: value("383285250000") },
  },
  trailingSumCase(
    "ttm-53-week-year", "Four contiguous quarters sum exactly even when a 53-week year makes Q4 fourteen weeks long.",
    QUARTERS_53_WEEK,
    { kind: "value", value: QUARTERS_53_WEEK.reduce((sum, quarter) => addRational(sum, rational(quarter.value)), rational("0")), exact: true },
  ),
  trailingSumCase(
    "ttm-overlong-quarter", "A fifteen-week span is not a fiscal quarter, so no trailing sum is formed from it.",
    QUARTERS_53_WEEK.map((quarter) => (quarter.fiscal_period === "Q4" ? { ...quarter, end: "2024-01-13" } : quarter)),
    { kind: "gap", reason_code: "unsupported_period" },
  ),
  {
    id: "growth-negative-base", category: "negative_base",
    rule: "Percent change needs a positive prior value; a loss-to-profit swing is not a growth rate.",
    plan: plan([reported("cur", "a", "revenue"), reported("pri", "a", "revenue", 2022), { node_id: "growth", operation: "percent_change_positive_base", current: "cur", prior: "pri" }], ["growth"], [], ["a"]),
    bindings: new Map([bound("cur", { metric: "revenue", value: "120", ...FY(2023) }), bound("pri", { metric: "revenue", value: "-80", ...FY(2022) })]),
    expected: { out_growth: { kind: "gap", reason_code: "non_positive_base" } },
  },
  {
    id: "growth-exact", category: "negative_base",
    rule: "With a positive base, growth is (current − prior) / prior under the numeric policy.",
    plan: plan([reported("cur", "a", "revenue"), reported("pri", "a", "revenue", 2022), { node_id: "growth", operation: "percent_change_positive_base", current: "cur", prior: "pri" }], ["growth"], [], ["a"]),
    bindings: new Map([bound("cur", { metric: "revenue", value: "383285000000", ...FY(2023) }), bound("pri", { metric: "revenue", value: "365817000000", ...FY(2022) })]),
    expected: {
      out_growth: (() => {
        const exact = divideRational(subtractRational(rational("383285000000"), rational("365817000000")), rational("365817000000"));
        const rounded = roundSignificant(exact, 50);
        return { kind: "value", value: rounded, exact: compareRational(rounded, exact) === 0 };
      })(),
    },
  },
  {
    id: "margin-zero-revenue", category: "zero_denominator",
    rule: "A margin over zero revenue is a declared gap, never infinity or zero.",
    plan: plan([reported("gp", "a", "gross_profit"), reported("rev", "a", "revenue"), { node_id: "gm", operation: "gross_margin", numerator: "gp", revenue: "rev" }], ["gm"], [], ["a"]),
    bindings: new Map([bound("gp", { metric: "gross_profit", value: "10", ...FY(2023) }), bound("rev", { metric: "revenue", value: "0", ...FY(2023) })]),
    expected: { out_gm: { kind: "gap", reason_code: "zero_denominator" } },
  },
  ...([
    ["operating-margin-exact", "precision_limit", "Operating margin is operating income over revenue: 25 over 100 is exactly 25%.", "25", "100", quotient("25", "100")],
    ["operating-margin-loss", "negative_base", "An operating loss over positive revenue is a negative margin, not a gap.", "-25", "100", quotient("-25", "100")],
    ["operating-margin-negative-revenue", "zero_denominator", "A margin over negative revenue is a declared gap.", "25", "-100", { kind: "gap", reason_code: "non_positive_denominator" }],
  ] as const).map(([id, category, rule, operatingIncome, revenue, expected]): ComputationCase => ({
    id, category, rule,
    plan: plan([reported("oi", "a", "operating_income"), reported("rev", "a", "revenue"), { node_id: "om", operation: "operating_margin", numerator: "oi", revenue: "rev" }], ["om"], [], ["a"]),
    bindings: new Map([bound("oi", { metric: "operating_income", value: operatingIncome, ...FY(2023) }), bound("rev", { metric: "revenue", value: revenue, ...FY(2023) })]),
    expected: { out_om: expected },
  })),
  ...([
    ["fcf-exact", "exact_source_token", "Free cash flow is reported OCF less reported PP&E cash capex: 120 less 30 is 90.", "120", "30"],
    ["fcf-zero-capex", "exact_source_token", "Zero capex leaves free cash flow equal to OCF.", "120", "0"],
    ["fcf-negative-ocf", "negative_base", "Negative OCF is subtracted from as reported: -10 less 30 is -40.", "-10", "30"],
    ["fcf-large-decimal", "exact_source_token", "Large-decimal tokens subtract exactly, digit for digit.", "118254000000.123456789012345678", "9447000000.000000000000000001"],
  ] as const).map(([id, category, rule, ocf, capex]): ComputationCase => fcfCase(id, category, rule, ocf, capex, { kind: "value", value: subtractRational(rational(ocf), rational(capex)), exact: true })),
  fcfCase("fcf-negative-capex", "negative_base", "A negative reported capex is a gap: its sign is never flipped or guessed.", "120", "-30", { kind: "gap", reason_code: "incompatible_definition" }),
  balanceSumCase("net-cash-exact", "exact_source_token", "Net cash is cash and securities less debt from one balance sheet: AAPL FY2026 is 56,824,000,000; its total debt 80,111,000,000.", AAPL_FY2026_BALANCES, balanceValues(AAPL_FY2026_BALANCES)),
  balanceSumCase("net-cash-unreported-line", "exact_source_token", "A line the filing does not report is left out of the sum, never read as a number.", AAPL_WITHOUT_NONCURRENT, balanceValues(AAPL_WITHOUT_NONCURRENT)),
  balanceSumCase("net-cash-net-debt", "negative_base", "More debt than cash and securities is a negative net cash, never a flipped sign.", { cash_and_equivalents: "10", long_term_debt_noncurrent: "30" }, balanceValues({ cash_and_equivalents: "10", long_term_debt_noncurrent: "30" })),
  balanceSumCase("net-cash-large-decimal", "exact_source_token", "Large-decimal balances add and subtract exactly, digit for digit.",
    { cash_and_equivalents: "29943000000.123456789012345678", short_term_investments: "0.000000000000000001", commercial_paper: "1997000000.5" },
    balanceValues({ cash_and_equivalents: "29943000000.123456789012345678", short_term_investments: "0.000000000000000001", commercial_paper: "1997000000.5" })),
  balanceSumCase("net-cash-no-cash", "exact_source_token", "Without cash and equivalents net cash is a gap; total debt still forms.", { long_term_debt_noncurrent: "30" },
    { out_net_cash: { kind: "gap", reason_code: "missing_input" }, out_total_debt: value("30") }),
  balanceSumCase("net-cash-no-debt", "exact_source_token", "Without any debt line both are gaps: no debt line is never zero debt.", { cash_and_equivalents: "100" },
    { out_net_cash: { kind: "gap", reason_code: "missing_input" }, out_total_debt: { kind: "gap", reason_code: "missing_input" } }),
  balanceSumCase("net-cash-overlap", "exact_source_token", "Short-term investments beside current marketable securities may be one line, so net cash is conflicting evidence, not a sum.",
    { cash_and_equivalents: "100", marketable_securities_current: "20", short_term_investments: "20", commercial_paper: "5" },
    { out_net_cash: { kind: "gap", reason_code: "conflicting_evidence" }, out_total_debt: value("5") }),
  balanceSumCase("net-cash-nested-line", "exact_source_token", "A line beside the total that includes it counts once, in the total: Cisco's FY2026 total debt is 10,161,000,000 of current debt plus 19,372,000,000, not 3,500,000,000 more.",
    CISCO_FY2026_BALANCES, balanceValues(CISCO_FY2026_BALANCES)),
  balanceSumCase("net-cash-line-above-total", "exact_source_token", "A line larger than the total that would include it is not inside it, so both are conflicting evidence, not a sum.",
    { ...CISCO_FY2026_BALANCES, long_term_debt_current: "11000000000" },
    { out_net_cash: { kind: "gap", reason_code: "conflicting_evidence" }, out_total_debt: { kind: "gap", reason_code: "conflicting_evidence" } }),
  ...([
    ["cash-conversion", "operating_cash_flow_to_net_income", "operating_cash_flow", "net_income_consolidated", "120", "100", false],
    ["liabilities-to-assets", "liabilities_to_assets", "total_liabilities", "total_assets", "300", "600", true],
    ["liabilities-to-equity", "liabilities_to_equity", "total_liabilities", "total_equity", "300", "200", true],
  ] as const).map(([id, ratioKey, numerator, denominator, top, bottom, instant]): ComputationCase => {
    const period = instant ? { kind: "instant" as const, start: null, end: "2023-12-31", fiscal_year: 2023, fiscal_period: "FY" as const } : FY(2023);
    return {
      id, category: "precision_limit",
      rule: "Cash resilience (#210) uses the approved ratios: flows over one fiscal year, balances at its end.",
      plan: plan([reported("num", "a", numerator), reported("den", "a", denominator), { node_id: "r", operation: "ratio", ratio_key: ratioKey, numerator: "num", denominator: "den" }], ["r"], [], ["a"]),
      bindings: new Map([bound("num", { metric: numerator, value: top, ...period }), bound("den", { metric: denominator, value: bottom, ...period })]),
      expected: { out_r: quotient(top, bottom) },
    };
  }),
  ...([["1", "3"], ["2", "3"], ["1", "8"], ["169148000000", "383285000000.123456789012345678"]] as const).map(([gp, rev], index): ComputationCase => ({
    id: `margin-precision-${index + 1}`, category: "precision_limit",
    rule: "Division keeps 50 significant digits, ties to even, and says whether the value is exact.",
    plan: plan([reported("gp", "a", "gross_profit"), reported("rev", "a", "revenue"), { node_id: "gm", operation: "gross_margin", numerator: "gp", revenue: "rev" }], ["gm"], [], ["a"]),
    bindings: new Map([bound("gp", { metric: "gross_profit", value: gp, ...FY(2023) }), bound("rev", { metric: "revenue", value: rev, ...FY(2023) })]),
    expected: { out_gm: quotient(gp, rev) },
  })),
  {
    id: "threshold-exact-equality", category: "precision_limit",
    rule: "Threshold predicates compare exact values: a value equal to its threshold is not greater than it.",
    plan: plan(
      [reported("rev", "a", "revenue"), { node_id: "above", operation: "threshold", subject: "rev", threshold_id: "t", comparison: "gt" }, { node_id: "at_least", operation: "threshold", subject: "rev", threshold_id: "t", comparison: "gte" }],
      ["above", "at_least"], [{ id: "t", value: "383285000000.123456789012345678", unit: { kind: "currency", currency: "USD" } }], ["a"],
    ),
    bindings: new Map([bound("rev", { metric: "revenue", value: "383285000000.123456789012345678", ...FY(2023) })]),
    expected: { out_above: { kind: "predicate", outcome: false }, out_at_least: { kind: "predicate", outcome: true } },
  },
  {
    id: "cohort-partial", category: "partial_cohort",
    rule: "A cohort with a missing member ranks who is present but names no leader.",
    plan: plan([reported("a_rev", "a", "revenue"), reported("b_rev", "b", "revenue"), reported("c_rev", "c", "revenue"), { node_id: "rank", operation: "peer_compare", members: ["a_rev", "b_rev", "c_rev"], direction: "highest" }], ["rank"], [], ["a", "b", "c"]),
    bindings: new Map([bound("a_rev", { slot: "a", metric: "revenue", value: "300", ...FY(2023) }), bound("b_rev", { slot: "b", metric: "revenue", value: "500", ...FY(2023) }), gapBinding("c_rev", "missing_input")]),
    expected: { out_rank: { kind: "ranking", requested: 3, evaluated: 2, complete: false, extreme: null } },
  },
  {
    id: "cohort-complete-tie", category: "partial_cohort",
    rule: "A complete cohort names every tied leader.",
    plan: plan([reported("a_rev", "a", "revenue"), reported("b_rev", "b", "revenue"), reported("c_rev", "c", "revenue"), { node_id: "rank", operation: "peer_compare", members: ["a_rev", "b_rev", "c_rev"], direction: "highest" }], ["rank"], [], ["a", "b", "c"]),
    bindings: new Map([bound("a_rev", { slot: "a", metric: "revenue", value: "500.0", ...FY(2023) }), bound("b_rev", { slot: "b", metric: "revenue", value: "500", ...FY(2023) }), bound("c_rev", { slot: "c", metric: "revenue", value: "499.99", ...FY(2023) })]),
    expected: { out_rank: { kind: "ranking", requested: 3, evaluated: 3, complete: true, extreme: ["a_rev", "b_rev"] } },
  },
];

// --- golden selection cases -------------------------------------------------

export type SelectionCase = Readonly<{
  id: string;
  category: GoldenCategory;
  rule: string;
  node: ReportedMetricNode;
  candidates: ReadonlyArray<InputCandidate>;
  policy: SelectionPolicy;
  expected: Readonly<{ fact_id: string }> | Readonly<{ gap: string }>;
}>;

const FY2023_NODE: ReportedMetricNode = {
  node_id: "a_rev", operation: "reported_metric", operation_version: "reported_metric.v1", subject_slot: "a", metric_key: "revenue",
  period: { kind: "fiscal_period", fiscal_year: 2023, fiscal_period: "FY" },
};

function disclosure(id: string, input: { value: string; published: string; precision?: "date" | "instant"; relation?: "original" | "economic_restatement"; supersedes?: string; superseded_by?: string }): InputCandidate {
  return {
    fact_id: id, source_id: "11111111-1111-4111-8111-111111111111", source_class: "sec_filing", source_version_hash: HASH, metric_key: "revenue",
    period: { start: "2023-01-01", end: "2023-12-31", fiscal_year: 2023, fiscal_period: "FY" },
    value_text: input.value, scale_text: "1", unit: { kind: "currency", currency: "USD" }, method: "reported", verification_status: "authoritative",
    // Ingested well after publication: public time, not ingestion time, decides eligibility.
    observed_at: "2024-06-01T00:00:00.000Z",
    supersedes: input.supersedes ?? null, superseded_by: input.superseded_by ?? null,
    context: {
      period_type: "duration", dimension_scope: "consolidated", dimension_members: [], adjustment_basis: "unadjusted", share_basis: "not_applicable",
      fiscal_calendar_version: "fiscal-calendar.v1", disclosure_relation: input.relation ?? "original",
    },
    precision: { precision_attestation_id: `p-${id}`, precision_class: "source_token_preserved", raw_token: input.value, token_proof_hash: HASH, source_locator: "loc", derivation: null },
    publication: [{
      attestation_id: `a-${id}`,
      timing: {
        available_not_before: null,
        available_no_later_than: input.published,
        timing_precision: input.precision ?? "date",
        source_timezone: "America/New_York",
      },
    }],
  } as InputCandidate;
}

const ORIGINAL = "00000000-0000-4000-8000-00000000a001";
const RESTATED = "00000000-0000-4000-8000-00000000a002";
const originalAndRestated = () => [
  disclosure(ORIGINAL, { value: "100", published: "2024-01-10T00:00:00-05:00", superseded_by: RESTATED }),
  disclosure(RESTATED, { value: "104", published: "2024-06-10T00:00:00-04:00", relation: "economic_restatement", supersedes: ORIGINAL }),
];
const policy = (cutoff: string, basis: SelectionPolicy["reporting_basis"] = "as_reported"): SelectionPolicy => ({ knowledge_cutoff: cutoff, reporting_basis: basis, max_age_days: null, allowed_source_classes: ["sec_filing"] });

export const SELECTION_CASES: ReadonlyArray<SelectionCase> = [
  {
    id: "restatement-as-reported", category: "restatement",
    rule: "As reported is the original disclosure, even after a restatement is public.",
    node: FY2023_NODE, candidates: originalAndRestated(), policy: policy("2024-12-31T23:59:59.999-05:00"),
    expected: { fact_id: ORIGINAL },
  },
  {
    id: "restatement-as-restated-after", category: "restatement",
    rule: "As restated is the latest disclosure public by the cutoff.",
    node: FY2023_NODE, candidates: originalAndRestated(), policy: policy("2024-12-31T23:59:59.999-05:00", "as_restated"),
    expected: { fact_id: RESTATED },
  },
  {
    id: "restatement-as-restated-before", category: "restatement",
    rule: "A restatement not yet public at the cutoff cannot replace the original.",
    node: FY2023_NODE, candidates: originalAndRestated(), policy: policy("2024-03-01T00:00:00-05:00", "as_restated"),
    expected: { fact_id: ORIGINAL },
  },
  {
    id: "public-before-ingestion", category: "public_versus_ingestion",
    rule: "A filing public before the cutoff is eligible even though it was ingested months later.",
    node: FY2023_NODE, candidates: [disclosure(ORIGINAL, { value: "100", published: "2024-01-10T00:00:00-05:00" })], policy: policy("2024-01-15T23:59:59.999-05:00"),
    expected: { fact_id: ORIGINAL },
  },
  {
    id: "date-only-same-day", category: "date_only_uncertainty",
    rule: "A date-only proof on the cutoff's own day counts as public only at the end of that local day.",
    node: FY2023_NODE, candidates: [disclosure(ORIGINAL, { value: "100", published: "2024-01-15T00:00:00-05:00" })], policy: policy("2024-01-15T10:00:00-05:00"),
    expected: { gap: "ineligible_input" },
  },
  {
    id: "instant-same-day", category: "date_only_uncertainty",
    rule: "An instant proof earlier on the cutoff's day is public at that instant.",
    node: FY2023_NODE, candidates: [disclosure(ORIGINAL, { value: "100", published: "2024-01-15T09:00:00-05:00", precision: "instant" })], policy: policy("2024-01-15T10:00:00-05:00"),
    expected: { fact_id: ORIGINAL },
  },
];

// --- running golden cases ---------------------------------------------------

/** The production functions under test; a harness self-test swaps in broken ones. */
export type EngineUnderTest = Readonly<{
  evaluate(plan: FinancialPlan, bindings: ReadonlyMap<LocalId, SlotBinding>): GraphEvaluation;
  select(node: ReportedMetricNode, candidates: ReadonlyArray<InputCandidate>, policy: SelectionPolicy): SlotSelection;
}>;

export type CaseResult = Readonly<{ id: string; category: GoldenCategory; passed: boolean; mismatches: ReadonlyArray<string> }>;

export function runGoldenCases(engine: EngineUnderTest): CaseResult[] {
  return [
    ...COMPUTATION_CASES.map((golden) => result(golden.id, golden.category, () => computationMismatches(engine, golden))),
    ...SELECTION_CASES.map((golden) => result(golden.id, golden.category, () => selectionMismatches(engine, golden))),
  ];
}

function result(id: string, category: GoldenCategory, check: () => string[]): CaseResult {
  let mismatches: string[];
  try {
    mismatches = check();
  } catch (error) {
    mismatches = [`threw ${error instanceof Error ? error.name : "error"}`];
  }
  return { id, category, passed: mismatches.length === 0, mismatches };
}

function computationMismatches(engine: EngineUnderTest, golden: ComputationCase): string[] {
  const outputs = new Map(engine.evaluate(golden.plan, golden.bindings).outputs.map((output) => [output.output_id, output.state]));
  return Object.entries(golden.expected).flatMap(([outputId, expected]) => {
    const state = outputs.get(outputId);
    if (!state) return [`${outputId}: missing`];
    if (expected.kind === "gap") {
      return state.status === "gap" && state.reason_code === expected.reason_code ? [] : [`${outputId}: expected gap ${expected.reason_code}, got ${describe(state)}`];
    }
    if (state.status !== "computed") return [`${outputId}: expected ${expected.kind}, got ${describe(state)}`];
    const payload = state.payload;
    switch (expected.kind) {
      case "value":
        if (payload.kind !== "value") return [`${outputId}: expected a value, got ${payload.kind}`];
        return [
          ...(compareRational(rational(payload.value), expected.value) === 0 ? [] : [`${outputId}: value differs from the oracle`]),
          ...(payload.exact === expected.exact ? [] : [`${outputId}: exact is ${payload.exact}, oracle says ${expected.exact}`]),
        ];
      case "predicate":
        return payload.kind === "predicate" && payload.outcome === expected.outcome ? [] : [`${outputId}: predicate differs from the oracle`];
      case "ranking":
        return payload.kind === "ranking"
          && payload.population.requested === expected.requested && payload.population.evaluated === expected.evaluated
          && payload.complete === expected.complete && JSON.stringify(payload.extreme) === JSON.stringify(expected.extreme)
          ? [] : [`${outputId}: ranking differs from the oracle`];
    }
  });
}

function selectionMismatches(engine: EngineUnderTest, golden: SelectionCase): string[] {
  const selection = engine.select(golden.node, golden.candidates, golden.policy);
  if ("gap" in golden.expected) {
    return selection.status === "gap" && selection.reason_code === golden.expected.gap ? [] : [`expected gap ${golden.expected.gap}, got ${selection.status === "gap" ? selection.reason_code : "a selection"}`];
  }
  return selection.status === "selected" && selection.input.candidate.fact_id === golden.expected.fact_id ? [] : ["selected a different disclosure"];
}

function describe(state: { status: string; reason_code?: string }): string {
  return state.status === "gap" ? `gap ${state.reason_code}` : state.status;
}

// --- mutants of a correct sealed unit ----------------------------------------

export type MutantKind = "numeric_result" | "unit" | "period" | "cutoff" | "definition" | "peer_count" | "word_only_claim" | "assumption";
/** A correct sealed unit and the context it seals under. */
type Baseline = Readonly<{ records: () => FinancialUnitRecords; context: FinancialSealContext }>;
export type Mutant = Readonly<{ id: string; kind: MutantKind; baseline?: Baseline; mutate(records: ReturnType<typeof mutable>): void }>;

const MARGIN: Baseline = { records: () => validRecords(), context: SEAL_CONTEXT };
const SCENARIO: Baseline = { records: () => scenarioRecords(), context: SCENARIO_SEAL_CONTEXT };

/** Replaces a bound input's payload and re-hashes it, as a tamperer who knows the hashing scheme would. */
function rebind(records: ReturnType<typeof mutable>, slot: string, edit: (payload: any) => void): void {
  const row = records.bindings.find((binding: { input_slot: string }) => binding.input_slot === slot);
  edit(row.bound_payload);
  row.payload_hash = hashCanonical("bound_input", row.bound_payload);
}

const resultRow = (records: ReturnType<typeof mutable>, outputId: string) =>
  records.results.find((row: { output_id: string }) => row.output_id === outputId);

export const MUTANTS: ReadonlyArray<Mutant> = [
  { id: "margin-value", kind: "numeric_result", mutate: (records) => { resultRow(records, "out_gm").payload.value = "0.5"; } },
  { id: "revenue-last-digit", kind: "numeric_result", mutate: (records) => { resultRow(records, "out_rev").payload.value = "383285000000.123456789012345679"; } },
  { id: "revenue-currency", kind: "unit", mutate: (records) => { resultRow(records, "out_rev").payload.unit = { kind: "currency", currency: "EUR" }; } },
  { id: "bound-prior-year", kind: "period", mutate: (records) => rebind(records, "a_rev", (payload) => {
    payload.period = { ...payload.period, start: "2022-01-01", end: "2022-12-31", fiscal_year: 2022 };
  }) },
  { id: "later-cutoff", kind: "cutoff", mutate: (records) => { records.run.knowledge_cutoff = "2025-01-16T04:59:59.999Z"; } },
  { id: "plan-cutoff", kind: "cutoff", mutate: (records) => { records.plan.plan.time.knowledge_cutoff = "2025-01-16T04:59:59.999Z"; } },
  { id: "definition-version", kind: "definition", mutate: (records) => rebind(records, "a_gp", (payload) => { payload.metric.definition_version = "gross_profit.v2"; }) },
  { id: "cohort-size", kind: "peer_count", mutate: (records) => {
    records.plan.plan.subjects.requested_count = 2;
    records.plan.plan.subjects.omitted_count = 1;
  } },
  { id: "value-in-words", kind: "word_only_claim", mutate: (records) => { resultRow(records, "out_rev").payload.value = "three hundred eighty-three billion"; } },
  { id: "scenario-value", kind: "numeric_result", baseline: SCENARIO, mutate: (records) => { resultRow(records, "out_base").payload.value = "101"; } },
  { id: "scenario-eps", kind: "numeric_result", baseline: SCENARIO, mutate: (records) => rebind(records, "eps", (payload) => {
    payload.numeric = { ...payload.numeric, raw_token: "4.4", value: "4.4", native_value: "4.4" };
  }) },
  { id: "assumption-value", kind: "assumption", baseline: SCENARIO, mutate: (records) => { records.plan.plan.assumptions[1].value = "22"; } },
  { id: "assumption-attribution", kind: "assumption", baseline: SCENARIO, mutate: (records) => { records.plan.plan.assumptions[1].attribution.ref = "chat:turn:2"; } },
  { id: "assumption-hash", kind: "assumption", baseline: SCENARIO, mutate: (records) => {
    records.computations.find((row: { node_id: string }) => row.node_id === "base").input_refs[1].hash = "0".repeat(64);
  } },
];

export type MutationReport = Readonly<{
  baseline_verified: boolean;
  mutants: ReadonlyArray<Readonly<{ id: string; kind: MutantKind; rejected: boolean }>>;
  passed: boolean;
}>;

/** Runs each valid baseline and every mutant through `verify`; passes only if every baseline verifies and every mutant is rejected. */
export function runMutationSuite(verify: (records: FinancialUnitRecords, context: FinancialSealContext) => boolean): MutationReport {
  const verifies = (records: FinancialUnitRecords, context: FinancialSealContext) => {
    try {
      return verify(records, context);
    } catch {
      return false;
    }
  };
  const baseline = [MARGIN, SCENARIO].every((base) => verifies(base.records(), base.context));
  const mutants = MUTANTS.map((mutant) => {
    const base = mutant.baseline ?? MARGIN;
    const records = mutable(base.records());
    mutant.mutate(records);
    return { id: mutant.id, kind: mutant.kind, rejected: !verifies(records, base.context) };
  });
  return { baseline_verified: baseline, mutants, passed: baseline && mutants.every((mutant) => mutant.rejected) };
}

// --- held-out questions for plan fidelity -------------------------------------
//
// Arithmetic equality cannot show that a plan answers the question that was
// asked. Each question states the intended companies, metrics, periods, and
// operations; an analyst reviews those intentions before they count toward
// release. The recorded drafts are the deterministic fixture (no provider
// secrets); a live run asks a configured model instead.

export type IntendedPlan = Readonly<{
  subjects: ReadonlyArray<string>;
  metrics: ReadonlyArray<string>;
  periods: ReadonlyArray<string>;
  operations: ReadonlyArray<string>;
}>;

export type HeldOutQuestion = Readonly<{
  id: string;
  question: string;
  subjects: ReadonlyArray<Readonly<{ mention: string; id: string; label: string }>>;
  intended: IntendedPlan;
  review: Readonly<{ status: "pending_analyst_review" | "reviewed"; reviewer: string | null }>;
}>;

const ALPHA = { mention: "AAA", id: "11111111-1111-4111-8111-111111111111", label: "Alpha Industries Inc." };
const BETA = { mention: "BBB", id: "22222222-2222-4222-8222-222222222222", label: "Beta Holdings Corp." };
const PENDING = { status: "pending_analyst_review", reviewer: null } as const;

export const HELD_OUT_QUESTIONS: ReadonlyArray<HeldOutQuestion> = [
  { id: "revenue-fy", question: "What was AAA's revenue in fiscal 2023?", subjects: [ALPHA],
    intended: { subjects: ["AAA"], metrics: ["revenue"], periods: ["FY2023"], operations: [] }, review: PENDING },
  { id: "revenue-compare", question: "Compare AAA and BBB revenue for fiscal 2023.", subjects: [ALPHA, BETA],
    intended: { subjects: ["AAA", "BBB"], metrics: ["revenue"], periods: ["FY2023"], operations: [] }, review: PENDING },
  { id: "gross-margin", question: "What was AAA's gross margin in fiscal 2023?", subjects: [ALPHA],
    intended: { subjects: ["AAA"], metrics: ["gross_profit", "revenue"], periods: ["FY2023"], operations: ["gross_margin"] }, review: PENDING },
  { id: "revenue-growth", question: "How much did AAA's revenue grow from fiscal 2022 to fiscal 2023?", subjects: [ALPHA],
    intended: { subjects: ["AAA"], metrics: ["revenue"], periods: ["FY2022", "FY2023"], operations: ["percent_change_positive_base"] }, review: PENDING },
  { id: "revenue-ttm", question: "What is AAA's trailing twelve month revenue?", subjects: [ALPHA],
    intended: { subjects: ["AAA"], metrics: ["revenue"], periods: ["latest:quarterly:0", "latest:quarterly:1", "latest:quarterly:2", "latest:quarterly:3"], operations: ["trailing_sum"] }, review: PENDING },
];

const fiscal = (node: string, slot: string, metric: string, year: number) =>
  ({ node_id: node, operation: "reported_metric", subject_slot: slot, metric_key: metric, period: { kind: "fiscal_period", fiscal_year: year, fiscal_period: "FY" } });

/** What a faithful planner answered for each held-out question, recorded as plan drafts. */
export const RECORDED_DRAFTS: Readonly<Record<string, unknown>> = {
  "revenue-fy": { outcome: "ready", subjects: [{ slot_id: "a", mention: "AAA" }], operations: [fiscal("a_rev", "a", "revenue", 2023)], outputs: [{ output_id: "out", node_id: "a_rev" }], thresholds: [] },
  "revenue-compare": {
    outcome: "ready", subjects: [{ slot_id: "a", mention: "AAA" }, { slot_id: "b", mention: "BBB" }],
    operations: [fiscal("a_rev", "a", "revenue", 2023), fiscal("b_rev", "b", "revenue", 2023)],
    outputs: [{ output_id: "a_out", node_id: "a_rev" }, { output_id: "b_out", node_id: "b_rev" }], thresholds: [],
  },
  "gross-margin": {
    outcome: "ready", subjects: [{ slot_id: "a", mention: "AAA" }],
    operations: [fiscal("a_gp", "a", "gross_profit", 2023), fiscal("a_rev", "a", "revenue", 2023), { node_id: "a_gm", operation: "gross_margin", numerator: "a_gp", revenue: "a_rev" }],
    outputs: [{ output_id: "out", node_id: "a_gm" }], thresholds: [],
  },
  "revenue-growth": {
    outcome: "ready", subjects: [{ slot_id: "a", mention: "AAA" }],
    operations: [fiscal("cur", "a", "revenue", 2023), fiscal("pri", "a", "revenue", 2022), { node_id: "growth", operation: "percent_change_positive_base", current: "cur", prior: "pri" }],
    outputs: [{ output_id: "out", node_id: "growth" }], thresholds: [],
  },
  "revenue-ttm": {
    outcome: "ready", subjects: [{ slot_id: "a", mention: "AAA" }],
    operations: [
      ...[0, 1, 2, 3].map((offset) => ({ node_id: `q${offset}`, operation: "reported_metric", subject_slot: "a", metric_key: "revenue", period: { kind: "latest", period_type: "quarterly", offset } })),
      { node_id: "ttm", operation: "trailing_sum", quarters: ["q0", "q1", "q2", "q3"] },
    ],
    outputs: [{ output_id: "out", node_id: "ttm" }], thresholds: [],
  },
};
