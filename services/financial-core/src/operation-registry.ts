// The single source of per-operation facts: approved version, what it produces,
// whether it tolerates missing operands, and how it evaluates. Graph
// validation, plan evaluation, and future verifiers all read this table, so
// adding an operation is one entry here plus its implementation.

import { scenarioAssumption, type FinancialPlan, type OperationKind, type OperationNode, type ReportedMetricNode, type VersionTag } from "./contracts.ts";
import {
  absoluteChange,
  balanceSum,
  freeCashFlow,
  operationGap,
  margin,
  marketCap,
  peRatio,
  percentChangePositiveBase,
  ratio,
  scenarioEpsMultiple,
  spread,
  trailingSum,
  type FinancialOperand,
  type OperandOutcome,
  type OperationOutcome,
} from "./operations.ts";
import { peerCompare, periodRank, thresholdPredicate } from "./predicates.ts";

/** Supplies reported inputs; the engine binds evidence, the core never does. */
export type ReportedMetricEvaluator = (node: ReportedMetricNode) => OperandOutcome;
export type EvaluationContext = { plan: FinancialPlan; reported: ReportedMetricEvaluator };

type NodeOf<K extends OperationKind> = Extract<OperationNode, { operation: K }>;
type Operands = ReadonlyArray<FinancialOperand | null>;

export type OperationSpec<K extends OperationKind> = Readonly<{
  operation_version: VersionTag;
  interpretation: string;
  produces: "value" | "predicate";
  /**
   * Which operand gaps reach `evaluate` as null instead of blocking it: none;
   * any evidence gap, for the rankings, which evaluate the members they have
   * and report how many they ranked; or only an input no filing reported, for
   * the balance sums, which leave an absent line out but never an unusable one.
   */
  tolerates_missing_operands: false | "evidence_gaps" | "absent_inputs";
  evaluate: (node: NodeOf<K>, operands: Operands, context: EvaluationContext) => OperationOutcome;
}>;

const VALUE_OPERATION = { produces: "value", tolerates_missing_operands: false } as const;

export const OPERATION_REGISTRY: { readonly [K in OperationKind]: OperationSpec<K> } = Object.freeze({
  reported_metric: {
    ...VALUE_OPERATION,
    operation_version: "reported_metric.v1",
    interpretation: "Eligible reported value for the exact subject, metric, period, and basis.",
    evaluate: (node, _operands, context) => context.reported(node),
  },
  absolute_change: {
    ...VALUE_OPERATION,
    operation_version: "absolute_change.v2",
    interpretation: "Current minus prior for compatible periods, units, scope, and basis; a margin or percentage change is in percentage points.",
    evaluate: (node, operands) => absoluteChange(node, required(node, operands, 0), required(node, operands, 1)),
  },
  percent_change_positive_base: {
    ...VALUE_OPERATION,
    operation_version: "percent_change_positive_base.v1",
    interpretation: "(current - prior) / prior, defined only for a positive prior value.",
    evaluate: (node, operands) => percentChangePositiveBase(node, required(node, operands, 0), required(node, operands, 1)),
  },
  gross_margin: {
    ...VALUE_OPERATION,
    operation_version: "gross_margin.v1",
    interpretation: "Gross profit / revenue for the identical period, scope, and basis; revenue must be positive.",
    evaluate: marginOf,
  },
  operating_margin: {
    ...VALUE_OPERATION,
    operation_version: "operating_margin.v1",
    interpretation: "Operating income / revenue for the identical period, scope, and basis; revenue must be positive.",
    evaluate: marginOf,
  },
  net_margin: {
    ...VALUE_OPERATION,
    operation_version: "net_margin.v1",
    interpretation: "Net income / revenue for the identical period, scope, and basis; revenue must be positive.",
    evaluate: marginOf,
  },
  free_cash_flow: {
    ...VALUE_OPERATION,
    operation_version: "free_cash_flow.v1",
    interpretation: "Annual operating cash flow less PP&E cash capex for the identical fiscal year, scope, and basis; capex must be nonnegative.",
    evaluate: (node, operands) => freeCashFlow(node, required(node, operands, 0), required(node, operands, 1)),
  },
  net_cash: {
    ...VALUE_OPERATION,
    tolerates_missing_operands: "absent_inputs",
    operation_version: "net_cash.v2",
    interpretation: "Cash and equivalents plus marketable securities, short-term investments and current debt securities, less debt (long-term debt with or without finance leases, current debt, commercial paper and short-term borrowings), all from one 10-K at one fiscal year-end. A part reported beside a total that includes it, such as current long-term debt beside DebtCurrent, is counted once in the total; debt a filer tags under an unmapped concept, such as an operating lease liability, is not included; a mapped line the 10-K does not report is left out, never zero.",
    evaluate: balanceSum,
  },
  total_debt: {
    ...VALUE_OPERATION,
    tolerates_missing_operands: "absent_inputs",
    operation_version: "total_debt.v2",
    interpretation: "Long-term debt, current and noncurrent, with or without finance leases, plus current debt, commercial paper and short-term borrowings, all from one 10-K at one fiscal year-end. A part reported beside a total that includes it, such as current long-term debt beside DebtCurrent, is counted once in the total; debt a filer tags under an unmapped concept, such as an operating lease liability, is not included; a mapped line the 10-K does not report is left out, never zero.",
    evaluate: balanceSum,
  },
  ratio: {
    ...VALUE_OPERATION,
    operation_version: "ratio.v1",
    interpretation: "Approved metric pair with an explicit denominator constraint and timing.",
    evaluate: (node, operands) => ratio(node, required(node, operands, 0), required(node, operands, 1)),
  },
  trailing_sum: {
    ...VALUE_OPERATION,
    operation_version: "trailing_sum.v1",
    interpretation: "Sum of four consecutive, non-overlapping fiscal quarters of an additive flow metric.",
    evaluate: (node, operands) => trailingSum(node, node.quarters.map((_, index) => required(node, operands, index))),
  },
  threshold: {
    operation_version: "threshold.v1",
    interpretation: "Exact comparison with an attributed threshold in compatible units.",
    produces: "predicate",
    tolerates_missing_operands: false,
    evaluate: (node, operands, context) => {
      const threshold = context.plan.thresholds.find((entry) => entry.threshold_id === node.threshold_id);
      if (!threshold) throw new Error(`node ${node.node_id} references an undeclared threshold`);
      return thresholdPredicate(node, required(node, operands, 0), threshold);
    },
  },
  peer_compare: {
    operation_version: "peer_compare.v1",
    interpretation: "Ranking of a frozen cohort on identical definitions and periods; ties explicit.",
    produces: "predicate",
    tolerates_missing_operands: "evidence_gaps",
    evaluate: (node, operands) => peerCompare(node, operands),
  },
  market_cap: {
    ...VALUE_OPERATION,
    operation_version: "market_cap.v1",
    interpretation: "Share price × shares outstanding, both restated to the reference date of the company's one listing; the count must be positive.",
    evaluate: (node, operands) => marketCap(node, required(node, operands, 0), required(node, operands, 1)),
  },
  pe_ratio: {
    ...VALUE_OPERATION,
    operation_version: "pe_ratio.v1",
    interpretation: "Share price / diluted EPS of the latest fiscal year, both restated to the reference date of the company's one listing; EPS must be positive.",
    evaluate: (node, operands, context) => {
      const earnings = context.plan.operations.find((entry) => entry.node_id === node.earnings);
      return peRatio(node, required(node, operands, 0), required(node, operands, 1), earnings?.operation === "reported_metric" ? earnings.period : null);
    },
  },
  spread: {
    ...VALUE_OPERATION,
    operation_version: "spread.v1",
    interpretation: "Left minus right for two subjects on one measure, each in its own period of the same length, ending within half a period of each other; a margin or percentage lead is in percentage points.",
    evaluate: (node, operands) => spread(node, required(node, operands, 0), required(node, operands, 1)),
  },
  period_rank: {
    operation_version: "period_rank.v1",
    interpretation: "Ranking of one subject's measure across two or more of its own distinct, non-overlapping quarters, or years; ties explicit, and a period without a value left out and counted.",
    produces: "predicate",
    tolerates_missing_operands: "evidence_gaps",
    evaluate: (node, operands) => periodRank(node, operands),
  },
  scenario_eps_multiple: {
    ...VALUE_OPERATION,
    operation_version: "scenario_eps_multiple.v1",
    interpretation: "Reported diluted EPS of one fiscal year × a user-supplied P/E, in the EPS currency per share; EPS must be positive. A mechanical scenario, not a price target.",
    evaluate: (node, operands, context) => scenarioEpsMultiple(node, required(node, operands, 0), scenarioAssumption(context.plan, node).value),
  },
});

export function evaluateOperation<K extends OperationKind>(node: NodeOf<K>, operands: Operands, context: EvaluationContext): OperationOutcome {
  // A lead carries only its left company and period, so any operation over it would mix peers.
  if (operands.some((operand) => operand?.measure.derivations.some((step) => step.operation === "spread"))) {
    return operationGap("incompatible_scope", "A lead is one company's figure minus another's, so no operation reads it.");
  }
  const spec: OperationSpec<K> = OPERATION_REGISTRY[node.operation as K];
  return spec.evaluate(node, operands, context);
}

function marginOf(node: NodeOf<"gross_margin" | "operating_margin" | "net_margin">, operands: Operands): OperationOutcome {
  return margin(node, required(node, operands, 0), required(node, operands, 1));
}

/** Evaluation only reaches non-tolerant operations when every operand was computed. */
function required(node: OperationNode, operands: Operands, index: number): FinancialOperand {
  const operand = operands[index];
  if (!operand) throw new Error(`node ${node.node_id} is missing a required operand`);
  return operand;
}
