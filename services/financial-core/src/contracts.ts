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
export type DerivationProofV1 = {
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
 * A figure filed under a concept that measures more or less than its metric's
 * reviewed one, so it is a measure of its own, never compared with that
 * concept's (#731, #743, #875, #910).
 */
export type ConceptScopeV1 = ProductiveAssetsCapexV1 | ContinuingOperationsOcfV1 | ContinuingOperationsEpsV1 | AllClassesDividendsV1 | AllEquityRepurchasesV1 | NonoperatingInterestExpenseV1;

/** Why a filed value stands for a metric its concept does not name. */
export type FactInferenceV1 = NoncontrollingInterestInferenceV1 | ConceptScopeV1;

// Every scope, so each reader of quality_flags names them all.
const CONCEPT_SCOPE_KIND: Readonly<Record<ConceptScopeV1["kind"], true>> = {
  productive_assets_capex: true,
  continuing_operations_ocf: true,
  continuing_operations_eps: true,
  all_classes_dividends: true,
  all_equity_repurchases: true,
  nonoperating_interest_expense: true,
};
export const CONCEPT_SCOPE_KINDS = Object.keys(CONCEPT_SCOPE_KIND) as ReadonlyArray<ConceptScopeV1["kind"]>;
export const FACT_INFERENCE_KINDS: ReadonlyArray<FactInferenceV1["kind"]> = ["no_noncontrolling_interest", ...CONCEPT_SCOPE_KINDS];
export const isConceptScopeKind = (kind: unknown): kind is ConceptScopeV1["kind"] => typeof kind === "string" && Object.hasOwn(CONCEPT_SCOPE_KIND, kind);

/** A jsonpath that finds a quality flag of one of these kinds, for jsonb_path_query_first. */
export const qualityFlagPath = (kinds: ReadonlyArray<string>): string => `$[*] ? (${kinds.map((kind) => `@.kind == "${kind}"`).join(" || ")})`;

/** What every inspector shows beside such a figure. */
export function inferenceNote(inference: Pick<FactInferenceV1, "kind" | "concept">): { label: string; text: string } {
  switch (inference.kind) {
    case "no_noncontrolling_interest":
      return { label: "Inferred", text: `Equal to ${inference.concept}: the filer reports no noncontrolling interest for this period.` };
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
  }
}

export const PRICE_OBSERVATION_KINDS = ["last_trade", "session_close"] as const;
export type PriceObservationKind = (typeof PRICE_OBSERVATION_KINDS)[number];
