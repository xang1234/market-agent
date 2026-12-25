// Versioned financial contracts shared by evidence, fundamentals, market and
// chat. spec/financial_derivation_proof_schema.json is the serialized-boundary authority
// for DerivationProofV1 (validate.ts); the rest are internal shapes.

export type UUID = string;
export type MetricKey = string;
export type VersionTag = string;
export type Sha256Hex = string;
/** Canonical finite decimal text. Financial amounts never travel as JSON numbers. */
export type DecimalString = string;
export type IsoDate = string;
export type IsoDateTime = string;

export type ValidationIssue = { path: string; code: string; message: string };

export const FISCAL_PERIODS = ["FY", "Q1", "Q2", "Q3", "Q4"] as const;
export type FiscalPeriod = (typeof FISCAL_PERIODS)[number];

export const REASON_CODES = [
  "missing_input",
  "ineligible_input",
  "stale_input",
  "publication_time_unknown",
  "precision_unverified",
  "context_unverified",
  "conflicting_evidence",
  "reconciliation_required",
  "incompatible_period",
  "incompatible_unit",
  "incompatible_currency",
  "incompatible_scope",
  "incompatible_basis",
  "incompatible_definition",
  "non_positive_base",
  "zero_denominator",
  "non_positive_denominator",
  "non_additive_metric",
  "incomplete_quarter_set",
  "overlapping_periods",
  "unsupported_operation",
  "unsupported_metric",
  "unsupported_period",
  "blocked_by_dependency",
  "incomplete_cohort",
  "scope_limit_exceeded",
  "numeric_limit_exceeded",
  "precision_indeterminate",
  "provider_error",
  "database_error",
  "integrity_failure",
  "replay_version_unavailable",
  "split_listing_unresolved",
  "split_history_missing",
  "split_history_stale",
  "restatement_unverified",
  "source_class_not_allowed",
  "absence_unverified",
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];

export type FinancialUnit =
  | { kind: "currency" | "currency_per_share"; currency: string }
  | { kind: "shares" | "ratio" | "percent" | "percentage_points" | "basis_points" | "count" };

export const SPLIT_ADJUSTMENT_VERSION = "split_adjustment.v2";

/** An exact fraction in lowest terms, with a positive denominator. */
export type ExactFraction = { numerator: DecimalString; denominator: DecimalString };

/**
 * A value restated from the split basis of `as_filed_on` to the basis as of its
 * listing's reference date, the plan's knowledge cutoff dated in
 * `listing_timezone`: every split of the listing after `as_filed_on` and on or
 * before the reference date, in date order. `as_filed_on` is a filing's date,
 * or for a price its trade date in the listing's time zone. The factor is the
 * product of their split_to / split_from; a share count is multiplied by it, a
 * per-share value or price divided.
 */
export type SplitAdjustmentV2 = {
  version: typeof SPLIT_ADJUSTMENT_VERSION;
  as_filed_on: IsoDate;
  reference_date: IsoDate;
  listing_id: UUID;
  listing_timezone: string;
  splits: Array<{ execution_date: IsoDate; split_from: DecimalString; split_to: DecimalString }>;
  factor: ExactFraction;
  adjusted_native_value: ExactFraction;
};

export const DERIVATION_PROOF_VERSION = "period_difference.v1";

/**
 * A value no filing states, derived from values filings do state (#481): a
 * fourth quarter is its fiscal year less the first three quarters, and a
 * cash-flow quarter its year to date less the previous one. The value is
 * Σ sign × raw_token, exactly (derivationValue). Each term is one filed value,
 * with its token's proof hash and the filing that states it.
 */
export type PeriodDifferenceProofV1 = {
  version: typeof DERIVATION_PROOF_VERSION;
  concept: string;
  unit: string;
  terms: Array<{
    sign: "+" | "-";
    span: "fiscal_year" | "quarter" | "year_to_date";
    fiscal_year: number;
    fiscal_period: "FY" | "Q1" | "Q2" | "Q3";
    start: IsoDate;
    end: IsoDate;
    raw_token: string;
    token_proof_hash: Sha256Hex;
    source: { source_id: UUID; accession: string; form: string; filed: IsoDate; locator: string };
  }>;
};

export const PARTS_SUM_PROOF_VERSION = "parts_sum.v1";

/**
 * A total its filing states only as parts (#914): MCD tags pretax income only
 * as domestic and foreign parts. The value is Σ raw_token, exactly
 * (derivationValue). Each term is one value the fact's own filing states for
 * the fact's own period, under its own concept, with its token's proof hash.
 */
export type PartsSumProofV1 = {
  version: typeof PARTS_SUM_PROOF_VERSION;
  unit: string;
  terms: Array<{
    concept: string;
    fiscal_year: number;
    start: IsoDate;
    end: IsoDate;
    raw_token: string;
    token_proof_hash: Sha256Hex;
    source: { source_id: UUID; accession: string; form: string; filed: IsoDate; locator: string };
  }>;
};

/** How a derived fact's value follows from filed values: a period difference or a sum of parts. */
export type DerivationProofV1 = PeriodDifferenceProofV1 | PartsSumProofV1;

/**
 * Why a filed value stands for a metric its concept does not name (#342).
 * Income attributable to the parent (NetIncomeLoss) and consolidated income
 * (ProfitLoss) are one figure when no part of it belongs to a noncontrolling
 * interest, so a filer that reports none for the period need tag only one.
 * `concept` is the one it tagged; `checked` lists the concepts that would
 * have shown a noncontrolling interest. A later filing that shows one
 * invalidates the fact.
 */
export type NoncontrollingInterestInferenceV1 = {
  kind: "no_noncontrolling_interest";
  concept: string;
  checked: string[];
};

/**
 * Capex a filer tags as PaymentsToAcquireProductiveAssets instead of
 * PaymentsToAcquirePropertyPlantAndEquipment (operator, 2026-11-21, #731).
 * Productive assets can include purchased intangibles, so the figure may be
 * broader than PP&E cash payments. A filing that tags both is read as PP&E.
 */
export type ProductiveAssetsCapexV1 = {
  kind: "productive_assets_capex";
  concept: "PaymentsToAcquireProductiveAssets";
};

/**
 * Operating cash flow a filer tags as
 * NetCashProvidedByUsedInOperatingActivitiesContinuingOperations instead of
 * the total NetCashProvidedByUsedInOperatingActivities (operator, 2026-11-21,
 * #743). It excludes discontinued operations. A filing that tags both is read
 * as the total.
 */
export type ContinuingOperationsOcfV1 = {
  kind: "continuing_operations_ocf";
  concept: "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations";
};

/**
 * Basic or diluted EPS a filer tags as
 * IncomeLossFromContinuingOperationsPer{Basic,Diluted}Share instead of the
 * total EarningsPerShare{Basic,Diluted} (MNST, #875). It excludes discontinued
 * operations. A filing that tags both is read as the total.
 */
export type ContinuingOperationsEpsV1 = {
  kind: "continuing_operations_eps";
  concept: "IncomeLossFromContinuingOperationsPerBasicShare" | "IncomeLossFromContinuingOperationsPerDilutedShare";
};

/**
 * Dividends paid a filer tags as PaymentsOfDividends instead of
 * PaymentsOfDividendsCommonStock (#910). The concept also covers dividends on
 * preferred stock and distributions to noncontrolling interests. A filing that
 * tags both is read as common stock.
 */
export type AllClassesDividendsV1 = {
  kind: "all_classes_dividends";
  concept: "PaymentsOfDividends";
};

/**
 * Share repurchases a filer tags as PaymentsForRepurchaseOfEquity instead of
 * PaymentsForRepurchaseOfCommonStock (#910). The concept also covers preferred
 * stock. A filing that tags both is read as common stock.
 */
export type AllEquityRepurchasesV1 = {
  kind: "all_equity_repurchases";
  concept: "PaymentsForRepurchaseOfEquity";
};

/**
 * Interest expense a filer tags as InterestExpenseNonoperating instead of
 * InterestExpense. The concept leaves out interest the filer classifies as
 * operating. A filing that tags both is read as the total.
 */
export type NonoperatingInterestExpenseV1 = {
  kind: "nonoperating_interest_expense";
  concept: "InterestExpenseNonoperating";
};

/**
 * Interest expense a filer tags as InterestExpenseDebt instead of
 * InterestExpense: the cost of borrowed funds alone, leaving out interest on
 * other obligations. A filing that tags a broader concept is read as that.
 */
export type DebtInterestExpenseV1 = {
  kind: "debt_interest_expense";
  concept: "InterestExpenseDebt";
};

/**
 * D&A a filer tags as DepreciationAndAmortization instead of
 * DepreciationDepletionAndAmortization (MCD, #932). The concept leaves out
 * depletion. A filing whose figures allow it is read as the broader concept.
 */
export type DepreciationAndAmortizationWithoutDepletionV1 = {
  kind: "without_depletion_da";
  concept: "DepreciationAndAmortization";
};

/**
 * D&A a filer tags as Depreciation alone (UNP, #932). The concept leaves out
 * amortization and depletion. A filing whose figures allow it is read as a
 * broader concept.
 */
export type DepreciationOnlyDaV1 = {
  kind: "depreciation_only_da";
  concept: "Depreciation";
};

/**
 * A figure filed under a concept that measures more or less than its metric's
 * reviewed one, so it is a measure of its own, never compared with that
 * concept's (#731, #743, #875, #910, #932).
 */
export type ConceptScopeV1 = ProductiveAssetsCapexV1 | ContinuingOperationsOcfV1 | ContinuingOperationsEpsV1 | AllClassesDividendsV1 | AllEquityRepurchasesV1 | NonoperatingInterestExpenseV1 | DebtInterestExpenseV1 | DepreciationAndAmortizationWithoutDepletionV1 | DepreciationOnlyDaV1;

/**
 * A share count filed without its scale (MCD tags 716.4 diluted shares from its
 * FY2023 10-K on, #932). The same filing's net income over its EPS for the
 * period ties to the count only at `scale` times the token, within the printed
 * digits of all three, so the fact keeps the token at that scale. The figures
 * that tie it are recorded; a later filing's statement of the period is
 * compared at its own scale.
 */
export type ShareCountScaleInferenceV1 = {
  kind: "share_count_scale";
  concept: string;
  scale: string;
  eps_concept: string;
  eps: string;
  net_income: string;
};

/**
 * Pretax income a filer tags only as its domestic and foreign parts (MCD, #914).
 * The parts sum to the income statement's pretax income in 1,871 of the 1,945
 * FY2025 10-Ks that tag both, so a sum certifies only where the same filing
 * corroborates it exactly: net income including noncontrolling interest plus
 * income tax expense for the period. A filing that states a total for the
 * period that differs from the sum retires it.
 */
export type PretaxFromPartsInferenceV1 = {
  kind: "pretax_from_parts";
  concept: string;
  parts: string[];
  corroborated_by: string[];
};

/** Why a filed value stands for a metric its concept does not name. */
export type FactInferenceV1 = NoncontrollingInterestInferenceV1 | ConceptScopeV1 | ShareCountScaleInferenceV1 | PretaxFromPartsInferenceV1;

// Every scope, so each reader of quality_flags names them all.
const CONCEPT_SCOPE_KIND: Readonly<Record<ConceptScopeV1["kind"], true>> = {
  productive_assets_capex: true,
  continuing_operations_ocf: true,
  continuing_operations_eps: true,
  all_classes_dividends: true,
  all_equity_repurchases: true,
  nonoperating_interest_expense: true,
  debt_interest_expense: true,
  without_depletion_da: true,
  depreciation_only_da: true,
};
export const CONCEPT_SCOPE_KINDS = Object.keys(CONCEPT_SCOPE_KIND) as ReadonlyArray<ConceptScopeV1["kind"]>;
export const FACT_INFERENCE_KINDS: ReadonlyArray<FactInferenceV1["kind"]> = ["no_noncontrolling_interest", "share_count_scale", "pretax_from_parts", ...CONCEPT_SCOPE_KINDS];
export const isConceptScopeKind = (kind: unknown): kind is ConceptScopeV1["kind"] => typeof kind === "string" && Object.hasOwn(CONCEPT_SCOPE_KIND, kind);

/** A jsonpath that finds a quality flag of one of these kinds, for jsonb_path_query_first. */
export const qualityFlagPath = (kinds: ReadonlyArray<string>): string => `$[*] ? (${kinds.map((kind) => `@.kind == "${kind}"`).join(" || ")})`;

/** What every inspector shows beside such a figure. */
export function inferenceNote(inference: Pick<FactInferenceV1, "kind" | "concept"> & Partial<Pick<ShareCountScaleInferenceV1, "scale" | "eps" | "net_income">>): { label: string; text: string } {
  switch (inference.kind) {
    case "no_noncontrolling_interest":
      return { label: "Inferred", text: `Equal to ${inference.concept}: the filer reports no noncontrolling interest for this period.` };
    case "pretax_from_parts":
      return { label: "Derived", text: `Pretax income is the sum of its domestic and foreign parts, the only pretax lines the filing tags for this period; the sum equals its net income plus income tax expense.` };
    case "share_count_scale":
      return { label: "Scale", text: `${inference.concept} is filed without its scale: the same filing's net income (${inference.net_income ?? "?"}) over its EPS (${inference.eps ?? "?"}) ties to the count only at ${inference.scale ?? "a power of 1,000"} times the filed figure, so it is read at that scale.` };
    case "productive_assets_capex":
      return { label: "Scope", text: `Capex is filed as ${inference.concept}, which may include purchased intangibles as well as PP&E.` };
    case "continuing_operations_ocf":
      return { label: "Scope", text: `Operating cash flow is filed as ${inference.concept}, which excludes discontinued operations.` };
    case "continuing_operations_eps":
      return { label: "Scope", text: `EPS is filed as ${inference.concept}, which excludes discontinued operations.` };
    case "all_classes_dividends":
      return { label: "Scope", text: `Dividends paid are filed as ${inference.concept}, which may include preferred dividends and distributions to noncontrolling interests as well as common dividends.` };
    case "all_equity_repurchases":
      return { label: "Scope", text: `Share repurchases are filed as ${inference.concept}, which may include preferred stock as well as common stock.` };
    case "nonoperating_interest_expense":
      return { label: "Scope", text: `Interest expense is filed as ${inference.concept}, which leaves out any interest classified as operating.` };
    case "debt_interest_expense":
      return { label: "Scope", text: `Interest expense is filed as ${inference.concept}, interest on debt alone, which leaves out interest on other obligations.` };
    case "without_depletion_da":
      return { label: "Scope", text: `D&A is filed as ${inference.concept}, which leaves out depletion.` };
    case "depreciation_only_da":
      return { label: "Scope", text: `D&A is filed as ${inference.concept}, which leaves out amortization and depletion.` };
  }
}

export const PRICE_OBSERVATION_KINDS = ["last_trade", "session_close"] as const;
export type PriceObservationKind = (typeof PRICE_OBSERVATION_KINDS)[number];
