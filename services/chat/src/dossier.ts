// A turn's Company Dossier: every named company's filed
// figures, valuation, prices, guidance, insiders, holders, events and claims,
// read at the turn's cutoff with no model call, each value an entry the answer
// cites inline ("$62.10B [F1]"). The loaders (dossier-loaders.ts) read rows;
// this module turns them into entries and sections with exact arithmetic, and
// renders the Markdown a writer is given. The resolver (citation-resolver.ts)
// turns the writer's tags back into sealed refs.

import type { GuidanceRecord } from "../../evidence/src/guidance-record.ts";
import { HISTORY_QUARTERS, type NonGaapHistory } from "../../evidence/src/non-gaap-history.ts";
import type { ConceptScopeV1 } from "../../financial-core/src/contracts.ts";
import { BALANCE_COMPONENTS, explainsAbsence, figureLabel, FINANCE_LEASE_KEYS, selectBalanceComponents, type BalanceComponent, type MetricValueKind } from "../../financial-core/src/definitions.ts";
import { canonicalDecimalString, parseDerivedDecimalText } from "../../financial-core/src/exact-decimal.ts";
import { classifyDuration, dayNumber, endsQuartersApart, endsStepsApart } from "../../financial-core/src/periods.ts";
import { freshnessAt, localDateOf } from "../../financial-core/src/public-time.ts";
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
  restateToReference,
  SHARE_COUNT_MAX_AGE_DAYS,
  SHARE_COUNT_SPLIT_WINDOW_DAYS,
  splitHistoryCovers,
  splitReferenceDate,
  type RecordedSplit,
} from "../../financial-core/src/split-adjustment.ts";
import { fixed } from "../../financial-core/src/value-text.ts";
import type { SubjectSplitHistory } from "../../market/src/split-history.ts";
import { lastRegularSessionDate, shiftDate } from "../../market/src/ytd-window.ts";
import { priceMoveSection, TTM_SUM, type PriceMoveSection, type WindowClose } from "./price-move.ts";
import { earningsReactions, earningsReactionsMarkdown, marginHistory, marginHistoryMarkdown, type EarningsReactions, type MarginHistory, type ReactionInputs } from "./lookback.ts";
import { flagLines, multipleFlags, type FlagInput, type MultipleFlag } from "./multiple-flags.ts";
import { financeLeasesAt, financeLeaseText, type PlacedLease } from "./finance-leases.ts";
import { floorMath, floorMathLines, type DailyClose, type FloorMath } from "./floor-math.ts";
import { returnsOnCapital, returnsOnCapitalMarkdown, type ReturnsOnCapital } from "./returns-on-capital.ts";
import { financialBridges, financialBridgesMarkdown, type FinancialBridges } from "./financial-bridges.ts";
import { reinvestmentProfile, reinvestmentProfileMarkdown, type ReinvestmentProfile } from "./reinvestment-profile.ts";
import { changeGrid, changeGridMarkdown, type ChangeGrid } from "./change-grid.ts";
import { reverseDcfCheckLines, reverseDcfChecks, type ReverseDcfChecks } from "./reverse-dcf-checks.ts";
import { baseRateDisclosure, REQUIRED_RETURN, reverseDcf, type ReverseDcf, type ValuationInputsText } from "./valuation-tool.ts";
import { cashRange, debtRange, type CashRange, type DebtRange, type RangeLine } from "./debt-range.ts";
import { accountingQualityMarkdown, computeAccountingQuality, type AccountingQualityData, type QualityUnit, type QualityValue } from "./accounting-quality.ts";
import { marketStructure, marketStructureMarkdown, marketStructureSection, reactionMarket, type MarketBarsRead, type MarketStructureSection } from "./market-structure-section.ts";

type IsoDate = string;

export type SectionStatus<T> = Readonly<{ status: "ok"; data: T } | { status: "not_on_file" } | { status: "read_failed"; reason: string }>;

// The facts table's period kinds, which the snapshot verifier binds by
// (snapshot-verifier.ts requiredFactBindingFields): fiscal_q by fiscal year and
// period, fiscal_y by fiscal year, ttm and range by start and end, point by end
// (or as_of when undated).
export type FactPeriodKind = "point" | "fiscal_q" | "fiscal_y" | "ttm" | "range";

/** A fact's binding as the verifier compares it with the stored fact. */
export type FactBinding = Readonly<{
  fact_id: string;
  unit: string;
  period_kind: FactPeriodKind;
  period_start: IsoDate | null;
  period_end: IsoDate | null;
  as_of: string;
  fiscal_year: number | null;
  fiscal_period: string | null;
}>;

export type DossierUnit = "currency" | "per_share" | "percent" | "percentage_points" | "multiple" | "shares" | "number";

export type FactEntry = Readonly<{
  kind: "fact";
  id: string;
  fact_id: string;
  source_id: string;
  binding: FactBinding;
  company: string;
  issuer_id: string;
  metric_key: string;
  label: string;
  period: string;
  period_end: IsoDate | null;
  value_text: string;
  // Exact decimal text, in the unit the value text shows (dollars, shares).
  numeric_value: string;
  unit: DossierUnit;
  currency?: string;
}>;

export type DerivedEntry = Readonly<{
  kind: "derived";
  id: string;
  company: string;
  issuer_id: string;
  label: string;
  period: string;
  period_end?: IsoDate;
  value_text: string;
  // Exact decimal text (rounded to 10 places when the fraction does not terminate); a percent as its percent number.
  numeric_value: string;
  unit: DossierUnit;
  // The currency an amount was booked in; absent when its rows named none.
  currency?: string;
  formula: string;
  // The fact a chip on this value opens; null when it rests on no one filed fact (a price, a release table).
  primary_fact_id: string | null;
  operand_fact_ids: ReadonlyArray<string>;
  source_ids: ReadonlyArray<string>;
  bindings: ReadonlyArray<FactBinding>;
  label_figures?: ReadonlyArray<LabelFigure>;
  concept_scopes?: ReadonlyArray<ConceptScopeV1["kind"]>;
  series_refs?: ReadonlyArray<string>;
}>;

/** What a derived value rests on: its operand facts, their bindings, and its sources. */
export type DerivedProvenance = Pick<DerivedEntry, "operand_fact_ids" | "source_ids" | "bindings" | "concept_scopes">;

export type LabelFigure = Readonly<{ numeric_value: string; unit: DossierUnit; value_text?: string }>;

export type ClaimEntry = Readonly<{
  kind: "claim";
  id: string;
  claim_id: string;
  source_id: string;
  document_source_id?: string;
  document_id: string;
  category: string;
  company: string;
  issuer_id: string;
  period: string;
  published_at: string | null;
  text: string;
}>;

export type SeriesEntry = Readonly<{
  kind: "series";
  id: string;
  series_ref: string;
  source_ids: ReadonlyArray<string>;
  series_spec: Readonly<Record<string, unknown>>;
  company: string;
  issuer_id: string;
  label: string;
  period: string;
  // Exactly as the chart labels it (returnLabel / closeLabel), which a series chip must show.
  value_text: string;
  numeric_value: string;
  unit: DossierUnit;
  end_close_text?: string;
}>;

export type DossierEntry = FactEntry | DerivedEntry | ClaimEntry | SeriesEntry;
type NumericEntry = Exclude<DossierEntry, ClaimEntry>;

// ---------------------------------------------------------------------------
// Rows the loaders read

export type FactRow = Readonly<{
  fact_id: string;
  source_id: string;
  metric_key: string;
  period_kind: FactPeriodKind;
  period_start: IsoDate | null;
  period_end: IsoDate | null;
  fiscal_year: number | null;
  fiscal_period: string | null;
  // value_num × scale, exact decimal text.
  value: string;
  unit: string;
  currency: string | null;
  as_of: string;
  reported_at: string | null;
  // Coverage level stored on facts.coverage_level ("full" | "partial" | "sparse" | "unavailable").
  coverage_level?: string;
  // Split-adjustment context stored on fact_financial_contexts ("as_filed" | "unadjusted" | "split_adjusted").
  adjustment_basis?: string | null;
  // Split-basis date stored on fact_financial_contexts.as_filed_on (count date for shares_outstanding, filing date for EPS/diluted shares).
  as_filed_on?: IsoDate | null;
  // On a later filing's restatement: the value first reported for the period, the root of its facts.supersedes chain,
  // or null when that row is not on file. Absent on a figure never restated.
  first_reported?: string | null;
  // Concept scope flags stored on facts.quality_flags (e.g. continuing_operations_ocf, continuing_operations_eps, productive_assets_capex).
  concept_scopes?: ReadonlyArray<ConceptScopeV1["kind"]>;
}>;

// A 10-K filed and read by the cutoff whose balance sheet has no line for a component on its balance date (#807):
// the filing, the statement role read, and the renderer index (MetaLinks.json) it was read from, with its hash.
export type BalanceLineAbsence = Readonly<{
  period_end: IsoDate;
  source_id: string;
  statement_role: string;
  evidence_ref: string;
  evidence_hash: string;
  reported_at: string;
  observed_at: string;
}>;

export type BalanceComponentPresence = Readonly<Record<string, Readonly<{
  // Earliest eligible balance period_end known by the cutoff across all history (Rule 12, unverifiedAbsences).
  earliest_end: IsoDate | null;
  // Balance dates where a stored row was known by the cutoff but ineligible (Rule 11, e.g. disputed or null value).
  ineligible_ends: ReadonlyArray<IsoDate>;
  // The 10-Ks known by the cutoff that prove the line absent, by balance date then filing.
  absences: ReadonlyArray<BalanceLineAbsence>;
}>>>;

// A 10-K's balance sheet read on its own balance date for lines that may hold debt (#886): the lines
// nothing reads (none when its debt side reads in full), or why it was not read, with the index read.
// The debt lines the 10-K states on no line of it that no presented line accounts for (#890), and the
// line that holds each finance lease the 10-K states, null where nothing names it (#949): each null as a
// whole on a read stored before it was recorded.
export type BalanceFaceRead = Readonly<{
  period_end: IsoDate;
  source_id: string;
  evidence_ref: string;
  evidence_hash: string | null;
  statement_role: string | null;
  unread_debt_lines: ReadonlyArray<string> | null;
  off_face_debt_lines: ReadonlyArray<string> | null;
  finance_lease_lines: Readonly<Record<string, string | null>> | null;
  // The amount the 10-K states for each unread us-gaap line, and at most the liabilities (spec 2026-12-22); null before 0097.
  unread_debt_amounts: ReadonlyArray<Readonly<{ concept: string; value: string }>> | null;
  liabilities_ceiling: Readonly<{ value: string; subtracted: ReadonlyArray<string> }> | null;
  failure: string | null;
  reported_at: string;
  observed_at: string;
}>;

export type SegmentFactRow = FactRow & Readonly<{ segment_name: string }>;

export type ClaimRow = Readonly<{
  claim_id: string;
  source_id: string;
  document_source_id?: string;
  document_id: string;
  predicate: string;
  text: string;
  published_at: string | null;
  // The period it explains or the filing it came from, as the dossier names it.
  period: string;
}>;

export type Profile = Readonly<{
  ticker: string | null;
  legal_name: string;
  cik: string | null;
  sector: string | null;
  industry: string | null;
  listing_id: string | null;
  exchange: string | null;
  listing_timezone: string | null;
}>;

/** The latest price known by the cutoff: a price observation already restated to the reference date, or a stored bar's close on its range's basis. */
export type PriceRead = Readonly<{
  value: string;
  trade_date: IsoDate;
  source_id: string;
  kind: "price_observation" | "market_bar";
  // The date the close's split basis is as of, for a bar; null when already on the reference date's basis.
  as_filed_on: IsoDate | null;
  currency: string;
  // Explicit frozen-data-mode opt-in allowing a historical bar older than the last completed session.
  frozen?: boolean;
}>;

export type PriceSectionStatus =
  | SectionStatus<PriceRead>
  | Readonly<{ status: "declined"; reason_code: string; text: string }>;

export type PerfFigure = Readonly<{ metric: string; period?: string; value: string; quantity?: { kind: string; value: number }; series_ref?: string; source_ids: ReadonlyArray<string> }>;

export type PerfRead = Readonly<{
  // The perf_comparison chart, when the window could be drawn (its pricing disclosure is the turn's, loadTurnDossier).
  chart_blocks: ReadonlyArray<Record<string, unknown>>;
  figures: ReadonlyArray<PerfFigure>;
  // Why no year-to-date chart was drawn.
  gap: string | null;
  // The split-adjusted closes a one-year return spans, when a close a year back is stored.
  one_year: Readonly<{ start_date: IsoDate; start_close: string; end_date: IsoDate; end_close: string; source_id: string }> | null;
}>;

export type InsiderRow = Readonly<{
  insider_name: string;
  insider_role: string;
  transaction_date: IsoDate;
  transaction_type: string;
  shares: string;
  price: string | null;
  value: string;
  source_id: string;
}>;

export type HolderRow = Readonly<{ filer_name: string; shares: string; value_usd: string; filing_period: IsoDate; filing_date: IsoDate; source_id: string }>;

export type ConsensusRow = Readonly<{ capture_id: string; field_key: string; raw_label: string; raw_value: string; unit: string; captured_on: IsoDate; source_id: string; fiscal_period: string | null }>;

export type GuidanceRead = Readonly<{ record: GuidanceRecord; claims: ReadonlyMap<string, ClaimRow> }>;

export type CompanyRead = Readonly<{
  issuer_id: string;
  company: string;
  profile: SectionStatus<Profile>;
  facts: SectionStatus<ReadonlyArray<FactRow>>;
  balance_presence?: SectionStatus<BalanceComponentPresence>;
  balance_faces?: SectionStatus<ReadonlyArray<BalanceFaceRead>>;
  // Top-level business segments' revenue; their operating income and geographic regions' revenue, each read apart.
  segments: SectionStatus<ReadonlyArray<SegmentFactRow>>;
  segment_operating_income?: SectionStatus<ReadonlyArray<SegmentFactRow>>;
  geographic_revenue?: SectionStatus<ReadonlyArray<SegmentFactRow>>;
  price: PriceSectionStatus;
  splits: SubjectSplitHistory | null;
  perf: SectionStatus<PerfRead>;
  guidance: SectionStatus<GuidanceRead>;
  non_gaap: SectionStatus<NonGaapHistory>;
  insiders: SectionStatus<ReadonlyArray<InsiderRow>>;
  holders: SectionStatus<ReadonlyArray<HolderRow>>;
  events: SectionStatus<ReadonlyArray<ClaimRow>>;
  filing_claims: SectionStatus<ReadonlyArray<ClaimRow>>;
  // Every capture over the window its changes read; the latest is within CONSENSUS_DAYS of the cutoff.
  consensus: SectionStatus<ReadonlyArray<ConsensusRow>>;
  // Each price-move window's start close, when the price was read (price-move.ts).
  window_closes?: SectionStatus<ReadonlyArray<WindowClose>>;
  // Every close of the floor math's five-year window, when the price was read (floor-math.ts).
  daily_closes?: SectionStatus<ReadonlyArray<DailyClose>>;
  // Item 2.02 releases, daily bars and "EPS next Q" captures for the earnings-day reactions (lookback.ts).
  earnings?: SectionStatus<ReactionInputs>;
  // One stored split-adjusted daily range of the listing and of SPY, for the market structure section.
  market_bars?: SectionStatus<MarketBarsRead>;
}>;

// ---------------------------------------------------------------------------
// Sections

export const PERIOD_METRICS = [
  "revenue", "gross_profit", "operating_income", "net_income", "operating_cash_flow", "capex", "free_cash_flow",
  "sbc", "eps_diluted", "gross_margin", "operating_margin", "net_margin", "revenue_growth_yoy", "fcf_conversion",
  "cash", "total_debt", "net_cash", "diluted_shares", "sbc_share_of_fcf", "dividends_paid", "share_repurchases",
] as const;
export type PeriodMetric = (typeof PERIOD_METRICS)[number];

/** One quarter or fiscal year: each metric's entry id. */
export type PeriodRow = Readonly<{ period: string; period_end: IsoDate; values: Readonly<Partial<Record<PeriodMetric, string>>> }>;

export const VALUATION_METRICS = [
  "price", "shares", "market_cap", "enterprise_value", "ev_to_fcf", "ev_to_ebit", "ev_to_revenue", "pe",
  "ltm_pe", "ev_to_ltm_fcf", "ev_to_ltm_ebit", "ev_to_ltm_revenue", "ev_to_ltm_ebitda",
  // The net cash of a 10-Q's balance sheet newer than the fiscal year's, which the LTM enterprise value takes.
  "ltm_ev_net_cash",
] as const;
export type ValuationMetric = (typeof VALUATION_METRICS)[number];

export type ValuationData = Readonly<{
  values: Readonly<Partial<Record<ValuationMetric, string>>>;
  // The inputs compute_valuation reruns the model on; null when one is not on file.
  inputs: ValuationInputsText | null;
  // What the inputs rest on, carried by every figure compute_valuation tags; present with the inputs.
  provenance?: DerivedProvenance;
  // The same inputs plus the revenue fact that picks the base-rate bucket; carried by base_rate_tag.
  base_rate_provenance?: DerivedProvenance;
  reverse_dcf: ReverseDcfSection;
  // Warnings that a multiple shown may mislead (multiple-flags.ts); none when no price is shown, so no multiple is.
  flags: ReadonlyArray<MultipleFlag>;
  // What was declined and why ("Share-based multiples are not shown: ...").
  notes: ReadonlyArray<string>;
  // Net cash, EV and the reverse DCF at both ends of the debt and cash ranges when the certified sums are withheld
  // (spec 2026-12-21). Conservative: debt at its widest and cash at its floor. Never certified, never a fact ref.
  approximate?: ApproximateValuation;
  // The balance sheet the LTM multiples' enterprise value takes: the latest quarter's, else the fiscal year's; absent with no such EV.
  ltm_ev_balance_date?: IsoDate;
}>;

type Ends<T> = Readonly<{ conservative: T; optimistic: T }>;
export type ApproximateValuation = Readonly<{
  // null on the side that sums as certified.
  debt: DebtRange | null;
  cash: CashRange | null;
  // Entry ids, null where an end is open or its currencies differ.
  net_cash: Ends<string | null>;
  ev: Ends<string | null>;
  ev_to_fcf: Ends<string | null>;
  inputs: Ends<ValuationInputsText | null>;
  reverse_dcf: Readonly<{ conservative: ReverseDcfSection; optimistic: ReverseDcfSection | null }>;
  provenance: DerivedProvenance;
  // What each end is, by the side that is ranged: "debt at its widest", "cash at its floor" when only cash is, and both, joined by "and", when both are.
  end_labels: Ends<string>;
  // The liabilities ceiling, not the lines, closes debt's widest end (spec 2026-12-22): shown, but it decides nothing.
  loose: boolean;
}>;

export type ReverseDcfSection =
  | (Readonly<{ kind: "value"; required_return: string; todays_multiple: string; required_growth: string; share_change: string; base_rate: string | null; base_rate_note: string | null }> & ReverseDcfChecks)
  | Readonly<{ kind: "declined"; reason_code: string; text: string }>;

// A business segment's operating income and margin are shown when filed for the same period as its revenue.
type SegmentShare = Readonly<{ revenue: string; share: string | null; operating_income?: string; operating_margin?: string }>;
// Each segment's (or region's) revenue and share for the latest period, then for the earlier periods of its kind shown, newest first.
export type SegmentsData = Readonly<{
  period: string; period_end: IsoDate; period_count: number;
  rows: ReadonlyArray<SegmentShare & Readonly<{ name: string; prior: ReadonlyArray<SegmentShare & Readonly<{ period: string }>> }>>;
}>;
export type PerformanceData = Readonly<{ ytd_return: string | null; last_close: string | null; one_year_return: string | null; notes: ReadonlyArray<string> }>;
export type GuidanceData = Readonly<{ rows: ReadonlyArray<string>; summary: ReadonlyArray<string> }>;
export type NonGaapData = Readonly<{ quarters: ReadonlyArray<string>; recurring: ReadonlyArray<string> }>;
export type HoldersData = Readonly<{ filing_period: IsoDate; ids: ReadonlyArray<string> }>;
// Each latest capture with its changes, then the windows with no capture; growth puts consensus beside reported and required growth.
// ids: each shown capture's entry by capture id, for a section that holds a figure against the same capture (lookback.ts).
export type ConsensusData = Readonly<{ lines: ReadonlyArray<string>; growth: ReadonlyArray<string>; ids: Readonly<Record<string, string>> }>;

export type CompanyDossier = Readonly<{
  issuer_id: string;
  company: string;
  profile: SectionStatus<Profile>;
  quarterly_financials: SectionStatus<ReadonlyArray<PeriodRow>>;
  annual_financials: SectionStatus<ReadonlyArray<PeriodRow>>;
  valuation: SectionStatus<ValuationData>;
  segments: SectionStatus<SegmentsData>;
  geographic_revenue: SectionStatus<SegmentsData>;
  price_performance: SectionStatus<PerformanceData>;
  guidance_record: SectionStatus<GuidanceData>;
  non_gaap: SectionStatus<NonGaapData>;
  insiders: SectionStatus<ReadonlyArray<string>>;
  holders: SectionStatus<HoldersData>;
  events: SectionStatus<ReadonlyArray<string>>;
  filing_claims: SectionStatus<ReadonlyArray<string>>;
  consensus: SectionStatus<ConsensusData>;
  returns_on_capital: SectionStatus<ReturnsOnCapital>;
  reinvestment_profile: SectionStatus<ReinvestmentProfile>;
  financial_bridges: SectionStatus<FinancialBridges>;
  price_move: SectionStatus<PriceMoveSection>;
  floor_math: SectionStatus<FloorMath>;
  change_grid: SectionStatus<ChangeGrid>;
  margin_history: SectionStatus<MarginHistory>;
  earnings_reactions: SectionStatus<EarningsReactions>;
  accounting_quality: SectionStatus<AccountingQualitySection>;
  market_structure: SectionStatus<MarketStructureSection>;
}>;

// The section as accounting-quality.ts computes it, with each figure's entry id by its path in the data ("working_capital.dso").
export type AccountingQualitySection = Readonly<{ data: AccountingQualityData; ids: Readonly<Record<string, string>> }>;

export type ComparisonSection = Readonly<{ spreads: ReadonlyArray<Readonly<{ issuer_id: string; ids: ReadonlyArray<string> }>> }>;

export type TurnDossier = Readonly<{
  as_of: string;
  companies: ReadonlyArray<CompanyDossier>;
  entries: ReadonlyMap<string, DossierEntry>;
  chart_blocks: ReadonlyArray<Record<string, unknown>>;
  comparison?: ComparisonSection;
}>;

export const QUARTERS_SHOWN = 8;
export const YEARS_SHOWN = 5;

// ---------------------------------------------------------------------------
// Exact arithmetic and display

export function rational(text: string): ExactRational | null {
  const parsed = parseDerivedDecimalText(text);
  return parsed.ok ? rationalFromDecimal(parsed.value) : null;
}

const HUNDRED = rational("100")!;

/** Exact decimal text of a value, rounded half-even to 10 places when its fraction does not terminate there. */
export function decimalText(value: ExactRational): string {
  return canonicalDecimalString(roundRational(value, 10));
}

const add = (a: ExactRational | null, b: ExactRational | null) => (a === null || b === null ? null : addRationals(a, b));
const sub = (a: ExactRational | null, b: ExactRational | null) => (a === null || b === null ? null : subtractRationals(a, b));
const mul = (a: ExactRational | null, b: ExactRational | null) => (a === null || b === null ? null : multiplyRationals(a, b));
const div = (a: ExactRational | null, b: ExactRational | null) => (a === null || b === null ? null : divideRationals(a, b));

/** numerator / denominator × 100, or null unless the denominator is positive. */
export function percentOf(numerator: ExactRational, denominator: ExactRational): ExactRational | null {
  return rationalSign(denominator) <= 0 ? null : mul(div(numerator, denominator), HUNDRED);
}

/** (current − prior) / prior × 100, or null unless the prior is positive. */
export function growthPercent(current: ExactRational, prior: ExactRational): ExactRational | null {
  return rationalSign(prior) <= 0 ? null : mul(div(sub(current, prior), prior), HUNDRED);
}

const SCALES: ReadonlyArray<readonly [string, bigint]> = [["T", 10n ** 12n], ["B", 10n ** 9n], ["M", 10n ** 6n]];

function scaledText(value: ExactRational, prefix: string): string {
  const negative = rationalSign(value) < 0;
  const magnitude = negative ? subtractRationals(rational("0")!, value)! : value;
  for (const [suffix, power] of SCALES) {
    const unit = rational(power.toString())!;
    if (compareRationals(magnitude, unit) >= 0) return `${negative ? "-" : ""}${prefix}${fixed(roundRational(divideRationals(magnitude, unit)!, 2), 2)}${suffix}`;
  }
  return `${negative ? "-" : ""}${prefix}${fixed(roundRational(magnitude, 0), 0)}`;
}

/** How the dossier shows a value: $62.10B, $1.23, 74.40%, 1.20 pp, 35.12x, 2.45B shares. */
export function displayValue(value: ExactRational, unit: DossierUnit, currency = "USD"): string {
  const prefix = currency === "USD" ? "$" : "";
  const suffix = currency === "USD" ? "" : ` ${currency}`;
  switch (unit) {
    case "currency":
      return `${scaledText(value, prefix)}${suffix}`;
    case "per_share": {
      const negative = rationalSign(value) < 0;
      const magnitude = negative ? subtractRationals(rational("0")!, value)! : value;
      return `${negative ? "-" : ""}${prefix}${fixed(roundRational(magnitude, 2), 2)}${suffix}`;
    }
    case "percent":
      return `${fixed(roundRational(value, 2), 2)}%`;
    case "percentage_points":
      return `${fixed(roundRational(value, 2), 2)} pp`;
    case "multiple":
      return `${fixed(roundRational(value, 2), 2)}x`;
    case "shares":
      return `${scaledText(value, "")} shares`;
    case "number":
      return fixed(roundRational(value, 2), 2);
  }
}

// ---------------------------------------------------------------------------
// Entries

const FACT_LABELS: Readonly<Record<string, string>> = {
  revenue: "Revenue",
  gross_profit: "Gross profit",
  operating_income: "Operating income",
  net_income: "Net income",
  operating_cash_flow: "Operating cash flow",
  capex: "Capex",
  stock_based_compensation: "Stock-based compensation",
  stock_based_compensation_expense: "Stock-based compensation",
  eps_diluted: "Diluted EPS",
  cash_and_equivalents: "Cash and equivalents",
  weighted_average_diluted_shares: "Diluted shares",
  shares_outstanding: "Shares outstanding",
  total_debt: "Total debt",
  interest_expense: "Interest expense",
  depreciation_and_amortization: "Depreciation and amortization",
  dividends_paid: "Dividends paid",
  share_repurchases: "Share repurchases",
};

const UNIT_OF: Readonly<Record<string, DossierUnit>> = {
  eps_diluted: "per_share",
  weighted_average_diluted_shares: "shares",
  shares_outstanding: "shares",
};

export function factBinding(row: FactRow): FactBinding {
  return {
    fact_id: row.fact_id,
    unit: row.unit,
    period_kind: row.period_kind,
    period_start: row.period_start,
    period_end: row.period_end,
    as_of: row.as_of,
    fiscal_year: row.fiscal_year,
    fiscal_period: row.fiscal_period,
  };
}

function derivedProvenance(operands: ReadonlyArray<FactRow>, sources: ReadonlyArray<string> = []): DerivedProvenance {
  const scopes = conceptScopesOf(operands);
  return {
    operand_fact_ids: operands.map((row) => row.fact_id),
    source_ids: [...new Set([...operands.map((row) => row.source_id), ...sources])],
    bindings: operands.map(factBinding),
    ...(scopes.length > 0 ? { concept_scopes: scopes } : {}),
  };
}

/** A fact's period as the dossier names it: Q4 FY2026, FY2026, or the date it is at. */
export function periodLabel(row: Pick<FactRow, "period_kind" | "fiscal_year" | "fiscal_period" | "period_start" | "period_end">): string {
  if (row.period_kind === "fiscal_q" && row.fiscal_year !== null && row.fiscal_period) return `${row.fiscal_period} FY${row.fiscal_year}`;
  if (row.period_kind === "fiscal_y" && row.fiscal_year !== null) return `FY${row.fiscal_year}`;
  if (row.period_kind === "point") return `at ${row.period_end}`;
  return `${row.period_start} to ${row.period_end}`;
}

export type Unnumbered<E> = E extends DossierEntry ? Omit<E, "id"> : never;

// The key that makes an entry added twice one entry; a derived value has none.
const entryKey = (entry: Unnumbered<DossierEntry>): string | undefined =>
  entry.kind === "fact" ? `fact:${entry.fact_id}` : entry.kind === "claim" ? `claim:${entry.claim_id}` : entry.kind === "series" ? `series:${entry.series_ref}:${entry.label}` : undefined;

// Numbers entries F1, D1, C1, P1 in the order added, so the same reads give the same ids. A fact or claim added twice is one entry.
// Seeded with a dossier's entries, it numbers on after them and never renumbers one already issued.
function entryBook(prior: ReadonlyMap<string, DossierEntry> = new Map()) {
  const entries = new Map(prior);
  const counts = { fact: 0, derived: 0, claim: 0, series: 0 };
  const prefix = { fact: "F", derived: "D", claim: "C", series: "P" } as const;
  const seen = new Map<string, string>();
  for (const [id, entry] of prior) {
    counts[entry.kind] = Math.max(counts[entry.kind], Number(id.slice(1)));
    const key = entryKey(entry);
    if (key !== undefined) seen.set(key, id);
  }
  const add = (entry: Unnumbered<DossierEntry>): string => {
    const key = entryKey(entry);
    const known = key === undefined ? undefined : seen.get(key);
    if (known !== undefined) return known;
    counts[entry.kind] += 1;
    const id = `${prefix[entry.kind]}${counts[entry.kind]}`;
    entries.set(id, { ...entry, id } as DossierEntry);
    if (key !== undefined) seen.set(key, id);
    return id;
  };
  return {
    entries,
    fact: (row: FactRow, company: Company, label?: string) => {
      const value = rational(row.value)!;
      const unit = UNIT_OF[row.metric_key] ?? "currency";
      const scopedLabel = label === undefined && row.concept_scopes && row.concept_scopes.length > 0
        ? figureLabel(row.metric_key, row.concept_scopes) ?? undefined
        : undefined;
      return add({
        kind: "fact", fact_id: row.fact_id, source_id: row.source_id, binding: factBinding(row), company: company.label, issuer_id: company.issuer_id,
        metric_key: row.metric_key, label: label ?? scopedLabel ?? FACT_LABELS[row.metric_key] ?? row.metric_key, period: periodLabel(row), period_end: row.period_end,
        value_text: displayValue(value, unit, row.currency ?? "USD"), numeric_value: canonicalDecimalString(roundRational(value, 10)), unit,
        ...(row.currency ? { currency: row.currency } : {}),
      });
    },
    derived: (input: { company: Company; label: string; period: string; period_end?: IsoDate; value: ExactRational; unit: DossierUnit; currency?: string; value_text?: string; formula: string; primary: FactRow | null; operands: ReadonlyArray<FactRow>; sources?: ReadonlyArray<string>; label_figures?: ReadonlyArray<LabelFigure> }) =>
      add({
        kind: "derived", company: input.company.label, issuer_id: input.company.issuer_id, label: input.label, period: input.period,
        ...(input.period_end ? { period_end: input.period_end } : {}),
        value_text: input.value_text ?? displayValue(input.value, input.unit, input.currency ?? "USD"), numeric_value: decimalText(input.value), unit: input.unit,
        ...(input.currency ? { currency: input.currency } : {}), formula: input.formula,
        primary_fact_id: input.primary?.fact_id ?? null,
        ...derivedProvenance(input.operands, input.sources),
        ...(input.label_figures ? { label_figures: input.label_figures } : {}),
      }),
    derivedEntry: (entry: Unnumbered<DerivedEntry>) => add(entry),
    spread: (input: { company: Company; label: string; period: string; value: ExactRational; unit: DossierUnit; formula: string; operands: ReadonlyArray<NumericEntry> }) => {
      const seriesRefs = input.operands.flatMap((entry) => (entry.kind === "series" ? [entry.series_ref] : []));
      const scopes = [...new Set(input.operands.flatMap((entry) => (entry.kind === "derived" ? entry.concept_scopes ?? [] : [])))];
      return add({
        kind: "derived", company: input.company.label, issuer_id: input.company.issuer_id, label: input.label, period: input.period,
        value_text: displayValue(input.value, input.unit), numeric_value: decimalText(input.value), unit: input.unit, formula: input.formula,
        primary_fact_id: null,
        operand_fact_ids: [...new Set(input.operands.flatMap((entry) => (entry.kind === "fact" ? [entry.fact_id] : entry.kind === "derived" ? entry.operand_fact_ids : [])))],
        source_ids: [...new Set(input.operands.flatMap((entry) => (entry.kind === "fact" ? [entry.source_id] : entry.source_ids)))],
        bindings: [...new Map(input.operands.flatMap((entry) => (entry.kind === "fact" ? [entry.binding] : entry.kind === "derived" ? entry.bindings : [])).map((binding) => [binding.fact_id, binding])).values()],
        ...(seriesRefs.length > 0 ? { series_refs: seriesRefs } : {}),
        ...(scopes.length > 0 ? { concept_scopes: scopes } : {}),
      });
    },
    claim: (row: ClaimRow, company: Company, category: string) =>
      add({
        kind: "claim", claim_id: row.claim_id, source_id: row.source_id, ...(row.document_source_id ? { document_source_id: row.document_source_id } : {}), document_id: row.document_id, category, company: company.label,
        issuer_id: company.issuer_id, period: row.period, published_at: row.published_at, text: row.text,
      }),
    series: (entry: Unnumbered<SeriesEntry>) => add(entry),
  };
}

export type Book = ReturnType<typeof entryBook>;
export type Company = Readonly<{ issuer_id: string; label: string }>;

// ---------------------------------------------------------------------------
// Assembly

/** The dossier of a turn from its companies' reads, entries numbered in company order. */
export function buildTurnDossier(input: Readonly<{ as_of: string; companies: ReadonlyArray<CompanyRead> }>): TurnDossier {
  return extendTurnDossier({ as_of: input.as_of, companies: [], entries: new Map(), chart_blocks: [] }, { companies: input.companies }).dossier;
}

export type ClaimAddition = Readonly<{ row: ClaimRow; company: Company; category: string }>;

/**
 * The dossier with more companies, claims, price series and derived values added mid-turn, each
 * numbered after the entries it already holds, so no id the writer was shown changes. A fact,
 * claim or series it holds keeps its id. Returns the ids of the claims, series and derived values
 * added, in the order given.
 */
export function extendTurnDossier(
  prior: TurnDossier,
  more: Readonly<{ companies?: ReadonlyArray<CompanyRead>; claims?: ReadonlyArray<ClaimAddition>; series?: ReadonlyArray<Unnumbered<SeriesEntry>>; derived?: ReadonlyArray<Unnumbered<DerivedEntry>> }>,
): { dossier: TurnDossier; claims: string[]; series: string[]; derived: string[] } {
  const book = entryBook(prior.entries);
  const reads = more.companies ?? [];
  const charts = reads.flatMap((read) => (read.perf.status === "ok" ? read.perf.data.chart_blocks : []));
  const companies = [...prior.companies, ...reads.map((read) => companyDossier(read, book, prior.as_of, charts))];
  const comparison = comparisonSection(companies, prior.comparison, book);
  const claims = (more.claims ?? []).map(({ row, company, category }) => book.claim(row, company, category));
  const series = (more.series ?? []).map(book.series);
  const derived = (more.derived ?? []).map(book.derivedEntry);
  return {
    dossier: {
      as_of: prior.as_of,
      companies,
      entries: book.entries,
      chart_blocks: [...prior.chart_blocks, ...charts],
      ...(comparison ? { comparison } : {}),
    },
    claims,
    series,
    derived,
  };
}

function companyDossier(read: CompanyRead, book: Book, asOf: string, charts: ReadonlyArray<Record<string, unknown>>): CompanyDossier {
  const company = { issuer_id: read.issuer_id, label: read.company };
  const facts = read.facts;
  const periods = facts.status === "ok" ? periodTables(facts.data, company, book, read.balance_presence, read.balance_faces) : null;
  const annual = periods ? nonEmpty(periods.years) : passThrough<ReadonlyArray<PeriodRow>>(facts);
  const valuation = facts.status === "ok" ? valuationSection(read, facts.data, company, book, asOf) : passThrough<ValuationData>(facts);
  const reverse = valuation.status === "ok" ? valuation.data.reverse_dcf : null;
  const years = facts.status === "ok" ? periodsOf(facts.data, "fiscal_y") : [];
  const basis = splitBasis(read, asOf);
  const structure = marketStructure(read.market_bars);
  const sections: Omit<CompanyDossier, "reinvestment_profile" | "margin_history" | "earnings_reactions" | "accounting_quality" | "market_structure"> = {
    issuer_id: read.issuer_id,
    company: read.company,
    profile: read.profile,
    quarterly_financials: periods ? nonEmpty(periods.quarters) : passThrough(facts),
    annual_financials: annual,
    valuation,
    segments: read.segments.status === "ok"
      ? segmentsSection(read.segments.data, facts.status === "ok" ? facts.data : [], company, book, "segment", read.segment_operating_income?.status === "ok" ? read.segment_operating_income.data : [])
      : passThrough(read.segments),
    geographic_revenue: read.geographic_revenue?.status === "ok"
      ? segmentsSection(read.geographic_revenue.data, facts.status === "ok" ? facts.data : [], company, book, "region", [])
      : passThrough(read.geographic_revenue ?? { status: "not_on_file" }),
    price_performance: read.perf.status === "ok" ? performanceSection(read.perf.data, company, book, charts) : passThrough(read.perf),
    guidance_record: read.guidance.status === "ok" ? guidanceSection(read.guidance.data, company, book) : passThrough(read.guidance),
    non_gaap: read.non_gaap.status === "ok" ? nonGaapSection(read.non_gaap.data, company, book) : passThrough(read.non_gaap),
    insiders: mapRows(read.insiders, (row) => insiderEntry(row, company, book)),
    holders: read.holders.status === "ok" ? holdersSection(read.holders.data, company, book) : passThrough(read.holders),
    events: mapRows(read.events, (row) => book.claim(row, company, "event")),
    filing_claims: mapRows(read.filing_claims, (row) => book.claim(row, company, row.predicate)),
    consensus: read.consensus.status === "ok"
      ? consensusSection(read.consensus.data, {
        company, book,
        years,
        basis,
        splits: read.splits,
        revenue_growth: annual.status === "ok" ? annual.data[0]?.values.revenue_growth_yoy : undefined,
        required_growth: reverse?.kind === "value" ? reverse.required_growth : undefined,
      })
      : read.consensus,
    returns_on_capital: facts.status === "ok" ? returnsOnCapital(read, facts.data, years, company, book) : passThrough(facts),
    financial_bridges: facts.status === "ok" ? financialBridges(years, company, book, basis) : passThrough(facts),
    price_move: facts.status === "ok"
      ? priceMoveSection({ price: read.price, closes: read.window_closes, rows: facts.data, asOf, basis, derive: (entry) => book.derived({ company, primary: null, ...entry }) })
      : passThrough(facts),
    floor_math: facts.status === "ok"
      ? floorMath({ company, book, price: read.price, closes: read.daily_closes, rows: facts.data, years, quarters: periodsOf(facts.data, "fiscal_q"), asOf, basis })
      : passThrough(facts),
    change_grid: facts.status === "ok" ? changeGrid(periodsOf(facts.data, "fiscal_q"), years, facts.data, company, book, basis) : passThrough(facts),
  };
  const returns = sections.returns_on_capital;
  return {
    ...sections,
    reinvestment_profile: returns.status === "ok"
      ? reinvestmentProfile({ years, company, book, basis, payout: returns.data.payout, sbc_share: annual.status === "ok" ? annual.data[0]!.values.sbc_share_of_fcf : undefined })
      : passThrough(returns),
    // Last, so the lookback reuses the entries the sections above hold and numbers its own after them.
    margin_history: facts.status === "ok" ? marginHistory(read, facts.data, years, company, book, { annual, returns }) : passThrough(facts),
    earnings_reactions: earningsReactions(read.earnings, {
      quarters: facts.status === "ok" ? periodsOf(facts.data, "fiscal_q") : [], years, zone: basis.zone, asOf, splits: read.splits, company, book,
      non_gaap: read.non_gaap,
      shown: { quarters: sections.quarterly_financials, consensus: sections.consensus },
      market: reactionMarket(structure),
    }),
    // After the lookback, so the ids the sections above were issued are the ones they had before this section.
    accounting_quality: facts.status === "ok" ? accountingQualitySection(read, facts.data, valuation, company, book) : passThrough(facts),
    // Last of all, for the same reason.
    market_structure: marketStructureSection(structure, company, book),
  };
}

// A section whose read failed fails with it; one with nothing read is not on file.
function passThrough<T>(status: SectionStatus<unknown>): SectionStatus<T> {
  return status.status === "ok" ? { status: "not_on_file" } : status;
}

function nonEmpty<T>(rows: ReadonlyArray<T>): SectionStatus<ReadonlyArray<T>> {
  return rows.length === 0 ? { status: "not_on_file" } : { status: "ok", data: rows };
}

function mapRows<R>(section: SectionStatus<ReadonlyArray<R>>, entry: (row: R) => string): SectionStatus<ReadonlyArray<string>> {
  return section.status === "ok" ? nonEmpty(section.data.map(entry)) : section;
}

// One fact per metric and period end: the loaders already chose one per period.
export type Period = Readonly<{ end: IsoDate; label: string; facts: ReadonlyMap<string, FactRow> }>;

// Rows in one order whatever order they arrived in, so a period that holds two of a metric keeps the same one.
const byIdentity = (a: FactRow, b: FactRow) =>
  (a.period_end ?? "").localeCompare(b.period_end ?? "") || a.metric_key.localeCompare(b.metric_key) || a.period_kind.localeCompare(b.period_kind)
  || (a.period_start ?? "").localeCompare(b.period_start ?? "") || a.fact_id.localeCompare(b.fact_id);

function sameFactFigure(left: FactRow, right: FactRow): boolean {
  const a = rational(left.value);
  const b = rational(right.value);
  if (a === null || b === null || compareRationals(a, b) !== 0) return false;
  return (left.currency ?? "").trim().toUpperCase() === (right.currency ?? "").trim().toUpperCase();
}

function periodsOf(rows: ReadonlyArray<FactRow>, kind: "fiscal_q" | "fiscal_y"): Period[] {
  const length = kind === "fiscal_q" ? "quarter" : "annual";
  const byEnd = new Map<IsoDate, Map<string, FactRow>>();
  const conflicted = new Map<IsoDate, Set<string>>();
  for (const row of [...rows].sort(byIdentity)) {
    if (row.period_kind !== kind || row.period_end === null) continue;
    // A duration that is not one quarter or one year (a year to date) is not this period.
    if (row.period_start !== null && classifyDuration({ kind: "duration", start: row.period_start, end: row.period_end, fiscal_year: null, fiscal_period: null, calendar_version: null }) !== length) continue;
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
    .filter(([, metrics]) => metrics.has("revenue"))
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([end, metrics]) => ({ end, label: periodLabel(metrics.get("revenue")!), facts: metrics }));
}

// Year-end balances are point facts dated the fiscal year's end (sec-facts-repository.ts).
export function balancesAt(rows: ReadonlyArray<FactRow>, end: IsoDate): Map<string, FactRow> {
  const found = new Map<string, FactRow>();
  const conflicted = new Set<string>();
  for (const row of [...rows].sort(byIdentity)) {
    if ((row.period_kind !== "point" && row.period_kind !== "fiscal_y") || row.period_end !== end) continue;
    const existing = found.get(row.metric_key);
    if (existing === undefined) found.set(row.metric_key, row);
    else if (!sameFactFigure(existing, row)) conflicted.add(row.metric_key);
  }
  for (const key of conflicted) found.delete(key);
  return found;
}

function conceptScopesOf(rows: ReadonlyArray<FactRow | undefined>): ConceptScopeV1["kind"][] {
  return [...new Set(rows.flatMap((row) => row?.concept_scopes ?? []))].sort((a, b) => a.localeCompare(b));
}

function periodTables(
  rows: ReadonlyArray<FactRow>,
  company: Company,
  book: Book,
  balancePresence?: SectionStatus<BalanceComponentPresence>,
  balanceFaces?: SectionStatus<ReadonlyArray<BalanceFaceRead>>,
): { quarters: PeriodRow[]; years: PeriodRow[] } {
  const quarters = periodsOf(rows, "fiscal_q");
  const years = periodsOf(rows, "fiscal_y");
  return {
    quarters: quarters.slice(0, QUARTERS_SHOWN).map((period) =>
      periodRow(period, company, book, quarters.find((prior) => endsQuartersApart(period.end, prior.end, 4)), null, rows, balancePresence, balanceFaces)),
    years: years.slice(0, YEARS_SHOWN).map((period) =>
      periodRow(period, company, book, years.find((prior) => endsStepsApart(period.end, prior.end, 12)), balancesAt(rows, period.end), rows, balancePresence, balanceFaces)),
  };
}

function periodRow(
  period: Period,
  company: Company,
  book: Book,
  prior: Period | undefined,
  balances: Map<string, FactRow> | null,
  allRows: ReadonlyArray<FactRow>,
  balancePresence?: SectionStatus<BalanceComponentPresence>,
  balanceFaces?: SectionStatus<ReadonlyArray<BalanceFaceRead>>,
): PeriodRow {
  const values: Partial<Record<PeriodMetric, string>> = {};
  const fact = (key: string) => period.facts.get(key);
  const value = (row: FactRow | undefined) => (row === undefined ? null : rational(row.value));
  const put = (metric: PeriodMetric, row: FactRow | undefined) => {
    if (row !== undefined) values[metric] = book.fact(row, company);
  };
  const sameCurrencies = (rows: ReadonlyArray<FactRow>) => {
    const codes = new Set(rows.map((row) => row.currency?.trim().toUpperCase() ?? ""));
    return codes.size === 1;
  };
  const derived = (metric: PeriodMetric, label: string, result: ExactRational | null, unit: DossierUnit, formula: string, operands: ReadonlyArray<FactRow | undefined>) => {
    if (result === null || operands.some((row) => row === undefined)) return;
    const used = operands as FactRow[];
    if (!sameCurrencies(used)) return;
    values[metric] = book.derived({
      company, label, period: period.label, period_end: period.end, value: result, unit,
      ...(used[0]!.currency ? { currency: used[0]!.currency } : {}),
      formula, primary: used[0]!, operands: used,
    });
  };
  const [revenue, gross, operating, net, netConsolidated, ocf, capex, eps] = ["revenue", "gross_profit", "operating_income", "net_income", "net_income_consolidated", "operating_cash_flow", "capex", "eps_diluted"].map(fact);
  const sbc = fact("stock_based_compensation") ?? fact("stock_based_compensation_expense");
  put("revenue", revenue);
  put("gross_profit", gross);
  put("operating_income", operating);
  put("net_income", net);
  put("operating_cash_flow", ocf);
  put("capex", capex);
  // Capex is a nonnegative outflow (definitions.ts), so free cash flow is OCF less it.
  // Scoped OCF/capex keep their scope-specific FCF label and decline non-comparable FCF ratios (operations.ts ratio).
  const fcfScopes = conceptScopesOf([ocf, capex]);
  const fcfLabel = fcfScopes.length > 0 ? figureLabel("free_cash_flow", fcfScopes)! : "Free cash flow";
  const fcf = ocf && capex ? sub(value(ocf), value(capex)) : null;
  derived("free_cash_flow", fcfLabel, fcf, "currency", "operating cash flow − capex", [ocf, capex]);
  put("sbc", sbc);
  put("eps_diluted", eps);
  const rev = value(revenue)!;
  derived("gross_margin", "Gross margin", gross ? percentOf(value(gross)!, rev) : null, "percent", "gross profit / revenue", [gross, revenue]);
  derived("operating_margin", "Operating margin", operating ? percentOf(value(operating)!, rev) : null, "percent", "operating income / revenue", [operating, revenue]);
  derived("net_margin", "Net margin", net ? percentOf(value(net)!, rev) : null, "percent", "net income / revenue", [net, revenue]);
  const priorRevenue = prior?.facts.get("revenue");
  derived("revenue_growth_yoy", `Revenue growth vs ${prior?.label ?? "a year earlier"}`, priorRevenue ? growthPercent(rev, value(priorRevenue)!) : null, "percent",
    "(revenue − revenue a year earlier) / revenue a year earlier, matched by period end", [revenue, priorRevenue]);
  if (fcfScopes.length === 0) {
    derived("fcf_conversion", "FCF conversion", fcf && netConsolidated ? percentOf(fcf, value(netConsolidated)!) : null, "percent", "free cash flow / consolidated net income", [ocf, capex, netConsolidated]);
  }
  if (balances !== null) {
    put("diluted_shares", fact("weighted_average_diluted_shares"));
    put("dividends_paid", fact("dividends_paid"));
    put("share_repurchases", fact("share_repurchases"));
    const cashSum = balanceSum(balances, "cash", allRows, period.end, balancePresence);
    const debtRow = balances.get("total_debt");
    const debtSum: BalanceSumResult = debtRow
      ? { status: "ok", value: value(debtRow)!, rows: [debtRow], absent: [], leases: [] }
      : balanceSum(balances, "debt", allRows, period.end, balancePresence, balanceFaces);
    const cash = cashSum.status === "ok" ? cashSum : null;
    const debt = debtSum.status === "ok" ? debtSum : null;
    // One line read alone is its fact; a sum, or a line beside another proven absent or a finance lease, is a derivation naming the proof.
    // A debt-free balance sheet's zero total debt has no line: it is in the cash lines' currency.
    const sum = (label: string, total: BalanceSum, formula: string) => {
      const proven = provenAbsent(formula, [total]);
      const currency = (total.rows[0] ?? cash?.rows[0])?.currency;
      return book.derived({ company, label, period: period.label, period_end: period.end, value: total.value, unit: "currency", ...(currency ? { currency } : {}), formula: proven.formula, primary: total.rows[0] ?? null, operands: total.rows, sources: proven.sources });
    };
    if (cash && sameCurrencies(cash.rows)) {
      values.cash = cash.rows.length === 1 && cash.absent.length === 0
        ? book.fact(cash.rows[0]!, company)
        : sum("Cash and investments", cash, "sum of cash, equivalents and investment balances");
    }
    if (debt && (debt.rows.length === 0 || sameCurrencies(debt.rows))) {
      values.total_debt = debt.rows.length === 1 && debt.absent.length === 0 && debt.leases.length === 0
        ? book.fact(debt.rows[0]!, company, "Total debt")
        : sum("Total debt", debt, "sum of debt balances");
    }
    // A debt line not on file is unknown, never zero, so net cash needs one.
    if (cash && debt && sameCurrencies([...cash.rows, ...debt.rows])) {
      const proven = provenAbsent("cash and investments − total debt", [cash, debt]);
      values.net_cash = book.derived({ company, label: "Net cash", period: period.label, period_end: period.end, value: sub(cash.value, debt.value)!, unit: "currency", ...(cash.rows[0]!.currency ? { currency: cash.rows[0]!.currency } : {}), formula: proven.formula, primary: cash.rows[0]!, operands: [...cash.rows, ...debt.rows], sources: proven.sources });
    }
    if (fcfScopes.length === 0) {
      derived("sbc_share_of_fcf", "SBC as % of FCF", fcf && sbc && rationalSign(fcf) > 0 ? percentOf(value(sbc)!, fcf) : null, "percent", "stock-based compensation / free cash flow", [sbc, ocf, capex]);
    }
  }
  return { period: period.label, period_end: period.end, values };
}

// A component a sum treats as absent because a 10-K's balance sheet proves it is (#807).
type ProvenAbsent = BalanceLineAbsence & Readonly<{ metric_key: string }>;
// `rows` are the facts summed; `leases` each finance lease the filing states, counted among them or already inside one (#949).
export type BalanceSum = Readonly<{ status: "ok"; value: ExactRational; rows: FactRow[]; absent: ReadonlyArray<ProvenAbsent>; leases: ReadonlyArray<PlacedLease> }>;

export type BalanceSumResult =
  | BalanceSum
  | Readonly<{ status: "unverified"; reason: "conflict" | "mixed_currency" | "missing" }>
  // Total debt alone: why the 10-K's balance sheet does not support the sum (#886, #890, #949).
  | Readonly<{ status: "unverified"; reason: "debt_withheld"; text: string }>
  | Readonly<{ status: "missing" }>;

export function balanceSum(
  balances: ReadonlyMap<string, FactRow>,
  side: "cash" | "debt",
  allRows: ReadonlyArray<FactRow>,
  end: IsoDate,
  balancePresence?: SectionStatus<BalanceComponentPresence>,
  balanceFaces?: SectionStatus<ReadonlyArray<BalanceFaceRead>>,
  excluded: ReadonlySet<string> = new Set(),
): BalanceSumResult {
  if (balancePresence?.status === "read_failed") return { status: "unverified", reason: "missing" };
  // Total debt sums the lines the store maps, so a face line nothing reads may hold debt it leaves out (#886).
  const faces = balanceFaces?.status === "ok" ? balanceFaces.data : [];
  const face = newestFaceRead(faces, end);
  if (side === "debt") {
    if (balanceFaces?.status === "read_failed") return { status: "unverified", reason: "missing" };
    if (face !== undefined && (face.failure !== null || (face.unread_debt_lines?.length ?? 0) > 0 || (face.off_face_debt_lines?.length ?? 0) > 0)) {
      return { status: "unverified", reason: "debt_withheld", text: faceUnreadText(face) };
    }
  }
  const leaseRows = side === "debt" ? FINANCE_LEASE_KEYS.flatMap((key) => balances.get(key) ?? []) : [];
  const components = componentSum(balances, side, allRows, end, balancePresence?.status === "ok" ? balancePresence.data : undefined, leaseRows, excluded);
  if (components.status === "unverified" && components.reason === "missing") return { status: "unverified", reason: "missing" };
  if (components.status !== "ok") return components;
  const { present, absent, reported } = components;
  const presence = balancePresence?.status === "ok" ? balancePresence.data : undefined;
  const placed = side === "debt"
    ? financeLeasesAt({ end, balances, rows: allRows, face, faces, presence, debt: reported })
    : { status: "ok" as const, leases: [] };
  if (placed.status !== "ok") return placed;
  const rows = [...present.values(), ...placed.leases.flatMap((lease) => (lease.placed === "counted" ? [balances.get(lease.metric_key)!] : []))];
  const total = rows.reduce<ExactRational | null>((sum, row) => add(sum, rational(row.value)), rational("0"));
  return total === null ? { status: "missing" } : { status: "ok", value: total, rows, absent, leases: placed.leases };
}

// The components of one balance side on a date, before any face read or finance lease: the overlap rules,
// and each optional component absent only where a 10-K proves it. A component reported before and missing
// now is `missing`, with the components present and the keys missing, so a range can stand on them.
export type ComponentSum =
  | Readonly<{ status: "ok"; value: ExactRational; present: ReadonlyMap<string, FactRow>; absent: ReadonlyArray<ProvenAbsent>; reported: ReadonlyMap<string, ExactRational> }>
  | Readonly<{ status: "unverified"; reason: "conflict" | "mixed_currency" }>
  | Readonly<{ status: "unverified"; reason: "missing"; present: ReadonlyMap<string, FactRow>; missing: ReadonlyArray<string> }>
  | Readonly<{ status: "missing" }>;

export function componentSum(
  balances: ReadonlyMap<string, FactRow>,
  side: "cash" | "debt",
  allRows: ReadonlyArray<FactRow>,
  end: IsoDate,
  presence: BalanceComponentPresence | undefined,
  // Rows whose currency must match the components' too: the finance leases a debt sum may count.
  currencyRows: ReadonlyArray<FactRow> = [],
  excluded: ReadonlySet<string> = new Set(),
): ComponentSum {
  const sideComponents: ReadonlyArray<BalanceComponent> = BALANCE_COMPONENTS.filter((component) => component.side === side && !excluded.has(component.metric_key));
  const reported = sideComponents
    .filter((component) => balances.has(component.metric_key))
    .map((component) => {
      const row = balances.get(component.metric_key)!;
      return { component, row, value: rational(row.value) };
    });
  if (new Set([...reported.map(({ row }) => row), ...currencyRows].map((row) => row.currency?.trim().toUpperCase() ?? "")).size > 1) return { status: "unverified", reason: "mixed_currency" };
  const selection = selectBalanceComponents(
    reported,
    (parts, total) => {
      const sum = parts.reduce<ExactRational | null>((acc, part) => add(acc, part.value), rational("0"));
      return sum !== null && total.value !== null && compareRationals(sum, total.value) > 0;
    },
    (a, b) => a.value !== null && b.value !== null && rationalSign(a.value) > 0 && compareRationals(a.value, b.value) === 0,
  );
  if (!selection.ok) return { status: "unverified", reason: "conflict" };
  const present = new Map(selection.selected.map(({ component, row }) => [component.metric_key, row]));
  const proofOf = (component: BalanceComponent) => [...(presence?.[component.metric_key]?.absences ?? [])]
    .filter((absence) => absence.period_end === end)
    .sort((a, b) => b.reported_at.localeCompare(a.reported_at) || b.observed_at.localeCompare(a.observed_at) || a.source_id.localeCompare(b.source_id))[0];
  if (side === "cash" && !present.has("cash_and_equivalents")) return { status: "missing" };
  // A side with no line is zero only when a 10-K proves each of its components absent on the date: a debt-free balance sheet (#876).
  if (present.size === 0 && !sideComponents.every((component) => proofOf(component) !== undefined)) return { status: "missing" };
  const absent: ProvenAbsent[] = [];
  const missing: string[] = [];
  for (const component of sideComponents) {
    if (component.required || balances.has(component.metric_key)) continue;
    if (sideComponents.some((other) => balances.has(other.metric_key) && explainsAbsence(other, component))) continue;
    const record = presence?.[component.metric_key];
    if (record?.ineligible_ends.includes(end)) {
      missing.push(component.metric_key);
      continue;
    }
    const proof = proofOf(component);
    if (proof) {
      absent.push({ ...proof, metric_key: component.metric_key });
      continue;
    }
    const reportedEarlier = (record?.earliest_end !== null && record?.earliest_end !== undefined && record.earliest_end <= end) || allRows.some(
      (row) => row.metric_key === component.metric_key
        && (row.period_kind === "point" || row.period_kind === "fiscal_y")
        && row.period_end !== null
        && row.period_end <= end,
    );
    if (reportedEarlier) missing.push(component.metric_key);
  }
  if (missing.length > 0) return { status: "unverified", reason: "missing", present, missing };
  const total = [...present.values()].reduce<ExactRational | null>((sum, row) => add(sum, rational(row.value)), rational("0"));
  if (total === null) return { status: "missing" };
  return { status: "ok", value: total, present, absent, reported: new Map(reported.flatMap(({ component, value }) => (value === null ? [] : [[component.metric_key, value] as const]))) };
}

/**
 * The read of the newest 10-K known for a balance date: a read of its index
 * over a failure to fetch it, since a filing's index never changes once filed,
 * and of those the newest, so a later reading of the same index (a line
 * reviewed since, or a parser that now rejects it) supersedes an earlier one.
 */
export function newestFaceRead(faces: ReadonlyArray<BalanceFaceRead>, end: IsoDate): BalanceFaceRead | undefined {
  return faces
    .filter((face) => face.period_end === end)
    .sort((a, b) => b.reported_at.localeCompare(a.reported_at)
      || Number(a.evidence_hash === null) - Number(b.evidence_hash === null)
      || b.observed_at.localeCompare(a.observed_at)
      || a.source_id.localeCompare(b.source_id))[0];
}

/**
 * Why total debt at a balance date is withheld: the face lines nothing reads (#886), the debt lines the 10-K
 * states on no face line that a presented line may hold (#890), or why the face was not read.
 */
function faceUnreadText(face: BalanceFaceRead): string {
  const filing = `the 10-K filed ${face.reported_at.slice(0, 10)}`;
  const index = face.evidence_hash === null ? face.evidence_ref : `${face.evidence_ref} (sha256 ${face.evidence_hash})`;
  if (face.failure !== null) return `total debt at ${face.period_end} is withheld: the balance sheet of ${filing} was not read for lines that may hold debt, since ${face.failure}, per ${index}`;
  const named = (lines: ReadonlyArray<string>) => lines.map((line) => (line.includes(":") ? line : `us-gaap:${line}`)).join(", ");
  const unread = face.unread_debt_lines ?? [];
  const offFace = face.off_face_debt_lines ?? [];
  const them = offFace.length === 1 ? "it" : "them";
  const why = [
    ...(unread.length > 0 ? [`the balance sheet (${face.statement_role}) of ${filing} presents ${named(unread)}, which may hold debt the stored debt lines do not account for`] : []),
    ...(offFace.length > 0 ? [`${filing} states ${named(offFace)} on no line of its balance sheet (${face.statement_role}), so a presented debt line may already hold ${them} and the sum would count ${them} twice`] : []),
  ];
  return `total debt at ${face.period_end} is withheld: ${why.join("; and ")}, per ${index}`;
}

/**
 * A derivation over balance sums, naming each line a sum read as absent: the
 * 10-K whose balance sheet proves it (#807), the statement role read, and the
 * renderer index with its hash. The 10-K is a source of the derivation. Each
 * finance lease is named too, counted or already held (#949).
 */
export function provenAbsent(formula: string, sums: ReadonlyArray<BalanceSum>): { formula: string; sources: string[]; notes: string[] } {
  const absent = sums.flatMap((sum) => sum.absent);
  const filing = (line: ProvenAbsent) => `the balance sheet (${line.statement_role}) of the 10-K filed ${line.reported_at.slice(0, 10)}, per ${line.evidence_ref} (sha256 ${line.evidence_hash})`;
  const named = sums.flatMap((sum) => {
    // Only the debt side can have no line (balanceSum): one proof names the debt-free balance sheet once, not each component.
    const proofs = new Set(sum.absent.map((line) => `${line.period_end} ${filing(line)}`));
    const leases = sum.leases.map(financeLeaseText);
    const counted = sum.leases.filter((lease) => lease.placed === "counted").length;
    if (sum.rows.length === counted && proofs.size === 1) {
      return [`total debt${counted > 0 ? " other than finance leases" : ""} proven zero at ${sum.absent[0]!.period_end}: no debt line on ${filing(sum.absent[0]!)}`, ...leases];
    }
    return [...sum.absent.map((line) => `${line.metric_key.replaceAll("_", " ")} proven absent at ${line.period_end}: no line for it on ${filing(line)}`), ...leases];
  });
  return {
    formula: [formula, ...named].join("; "),
    sources: [...new Set(absent.map((line) => line.source_id))],
    notes: named.map((text) => `Note: ${text}.`),
  };
}

// ---------------------------------------------------------------------------
// Valuation

/** A company's split basis at the cutoff: prices and filed per-share figures restated to its reference date, by the split history when it is verified through it. */
export type SplitBasis = ReturnType<typeof splitBasis>;

function splitBasis(read: CompanyRead, asOf: string) {
  const profile = read.profile.status === "ok" ? read.profile.data : null;
  const zone = profile?.listing_timezone ?? "America/New_York";
  const reference = splitReferenceDate(asOf, zone);
  const splits = read.splits?.status === "ok" && splitHistoryCovers(read.splits.checked_at, reference, zone) ? read.splits : null;
  const restate = (native: ExactRational, kind: MetricValueKind, filedOn: IsoDate): ExactRational | null => {
    if (filedOn > reference) return null;
    // Only splits after the filing and by the reference date move a value, so one stated on the reference date already is on its basis.
    if (filedOn === reference) return native;
    if (splits === null) return null;
    const restated = restateToReference({ native, value_kind: kind, as_filed_on: filedOn, reference_date: reference, listing_id: splits.listing_id, listing_timezone: zone, splits: splits.splits });
    return restated.ok ? restated.value : null;
  };
  const restateFact = (row: FactRow, kind: "share_count" | "share_count_average" | "per_share"): RestatedFact => {
    if (splits === null) return { status: "split_history_unverified" };
    if (row.adjustment_basis != null && row.adjustment_basis !== "as_filed") return { status: "incompatible_basis" };
    const asFiledOn = row.adjustment_basis === "as_filed"
      ? row.as_filed_on ?? null
      : row.as_filed_on ?? (
        kind === "share_count" && row.period_end !== null
          ? row.period_end
          : row.reported_at !== null
            ? row.reported_at.slice(0, 10)
            : localDateOf(Date.parse(row.as_of), zone)
      );
    if (asFiledOn === null || asFiledOn > reference) return { status: "incompatible_basis" };
    if (kind === "share_count" && splitNearCount(asFiledOn, row.reported_at, splits.splits)) {
      return { status: "incompatible_basis" };
    }
    const native = rational(row.value);
    if (native === null) return { status: "incompatible_basis" };
    const restated = restateToReference({
      native,
      value_kind: kind,
      as_filed_on: asFiledOn,
      reference_date: reference,
      listing_id: splits.listing_id,
      listing_timezone: zone,
      splits: splits.splits,
    });
    return restated.ok ? { status: "ok", value: restated.value } : { status: "incompatible_basis" };
  };
  return { zone, splits, restate, restateFact };
}

function valuationSection(read: CompanyRead, rows: ReadonlyArray<FactRow>, company: Company, book: Book, asOf: string): SectionStatus<ValuationData> {
  if (read.price.status === "declined") {
    return { status: "ok", data: { values: {}, inputs: null, reverse_dcf: declined(read.price.reason_code, read.price.text), flags: [], notes: [read.price.text] } };
  }
  if (read.price.status !== "ok") return read.price.status === "read_failed" ? read.price : { status: "not_on_file" };
  const basis = splitBasis(read, asOf);
  const { zone, restate, restateFact } = basis;
  const price = read.price.data;
  const notes: string[] = [];
  const values: Partial<Record<ValuationMetric, string>> = {};
  if (!price.frozen && price.trade_date < lastRegularSessionDate(asOf, zone)) {
    const text = "The price is not shown: the latest stored price is older than the last completed trading session.";
    return { status: "ok", data: { values, inputs: null, reverse_dcf: declined("stale_input", text), flags: [], notes: [text] } };
  }
  const priceValue = price.as_filed_on === null ? rational(price.value) : restate(rational(price.value)!, "price", price.as_filed_on);
  const priceSource = [price.source_id];
  const priceCurrency = price.currency.trim().toUpperCase();
  const sameCurrency = (operands: ReadonlyArray<FactRow>, currency: string): boolean =>
    currency !== "" && operands.every((row) => row.currency !== null && row.currency.trim().toUpperCase() === currency);
  const plain = (label: string, value: ExactRational, unit: DossierUnit, formula: string, operands: ReadonlyArray<FactRow>, period: string, sources: ReadonlyArray<string> = priceSource) =>
    book.derived({ company, label, period, value, unit, currency: priceCurrency, formula, primary: null, operands, sources });
  if (priceValue === null) {
    const text = "The price is not shown: the split history is not verified through the cutoff, so the stored close cannot be put on its share basis.";
    return { status: "ok", data: { values, inputs: null, reverse_dcf: declined("split_history_unverified", text), flags: [], notes: [text] } };
  }
  values.price = plain(price.kind === "price_observation" ? "Share price" : "Last close", priceValue, "per_share",
    price.kind === "price_observation" ? `latest price observation known by the cutoff, traded ${price.trade_date}` : `close of the ${price.trade_date} session (split-adjusted market bar)`, [], `on ${price.trade_date}`);

  const years = periodsOf(rows, "fiscal_y");
  const quarters = periodsOf(rows, "fiscal_q");
  const latest = years[0];
  const period = `at the ${price.trade_date} price`;
  const facts = latest?.facts;
  const eps = facts?.get("eps_diluted");

  // Resolve share-count eligibility separately from P/E so issuers with missing, partial, stale,
  // or split-ambiguous share counts still receive P/E when price, EPS, and split history are valid.
  let shareDecline: { reason: string; text: string } | null = null;
  let shareRow: FactRow | null = null;
  let shares: ExactRational | null = null;
  const shareSelection = latestShares(rows, latest, asOf);
  if (shareSelection.status !== "ok") {
    const [reason, text] = shareSelection.status === "partial"
      ? ["incompatible_scope", "Market cap, enterprise value, and reverse DCF are not shown: the stored share count is partial and does not cover all share classes."]
      : shareSelection.status === "stale"
        ? ["stale_input", "Market cap, enterprise value, and reverse DCF are not shown: the latest share count on file is stale."]
        : shareSelection.status === "conflict"
          ? ["conflicting_evidence", "Market cap, enterprise value, and reverse DCF are not shown: conflicting share counts are on file for the latest filing."]
          : ["missing_input", "Market cap, enterprise value, and reverse DCF are not shown: no share count is on file."];
    shareDecline = { reason, text };
    notes.push(text);
  } else {
    const candidate = shareSelection.row;
    const shareKind = candidate.metric_key === "shares_outstanding" ? "share_count" : "share_count_average";
    const restatedShares = restateFact(candidate, shareKind);
    if (restatedShares.status !== "ok") {
      const [reason, text] = restatedShares.status === "split_history_unverified"
        ? ["split_history_unverified", "Share-based multiples are not shown: the split history is not verified through the cutoff."]
        : ["incompatible_basis", "Market cap, enterprise value, and reverse DCF are not shown: the share count's split basis is ambiguous or unverified around a stock split."];
      shareDecline = { reason, text };
      notes.push(text);
    } else {
      shareRow = candidate;
      shares = restatedShares.value;
    }
  }

  let cash: BalanceSum | null = null;
  let debt: BalanceSum | null = null;
  let balanceRows: FactRow[] = [];
  // The price, and any 10-K whose balance sheet proves a dropped line absent: what EV and the reverse DCF rest on beside their facts.
  let evSources: ReadonlyArray<string> = priceSource;
  let netCash: ExactRational | null = null;
  let fyEv: ExactRational | null = null;
  let marketCapValue: ExactRational | null = null;
  // Why the 10-K's balance sheet withholds total debt, and with it net cash, EV and the reverse DCF (#886, #949).
  let debtWithheld: string | null = null;
  let approximate: ApproximateValuation | undefined;
  const ocf = facts?.get("operating_cash_flow");
  const capex = facts?.get("capex");
  const fcfScopes = conceptScopesOf([ocf, capex]);
  const operating = facts?.get("operating_income");
  const revenue = facts?.get("revenue");
  const sbc = facts?.get("stock_based_compensation") ?? facts?.get("stock_based_compensation_expense");
  const sbcText = sbc && rational(sbc.value) !== null && rationalSign(rational(sbc.value)!) >= 0 && sameCurrency([sbc], priceCurrency) ? sbc.value : undefined;

  // The fiscal year's balance sheet, read whether or not a share count is on file: a later 10-Q's net cash keeps to its debt rule.
  const balances = latest ? balancesAt(rows, latest.end) : new Map<string, FactRow>();
  const cashSum: BalanceSumResult = latest ? balanceSum(balances, "cash", rows, latest.end, read.balance_presence) : { status: "missing" };
  const debtRow = balances.get("total_debt");
  const debtSum: BalanceSumResult = debtRow
    ? { status: "ok", value: rational(debtRow.value)!, rows: [debtRow], absent: [], leases: [] }
    : latest
      ? balanceSum(balances, "debt", rows, latest.end, read.balance_presence, read.balance_faces)
      : { status: "missing" };
  cash = cashSum.status === "ok" ? cashSum : null;
  debt = debtSum.status === "ok" ? debtSum : null;
  if (debtSum.status === "unverified" && debtSum.reason === "debt_withheld") debtWithheld = debtSum.text;
  balanceRows = cash && debt ? [...cash.rows, ...debt.rows] : [];
  // A presence read that failed may hold the proof that settles cash: missing then asserts nothing, and no range stands on it.
  const cashMissing = cashSum.status === "unverified" && cashSum.reason === "missing" && read.balance_presence?.status !== "read_failed";

  if (shareRow !== null && shares !== null) {
    values.shares = book.derived({ company, label: "Shares (split-restated)", period: periodLabel(shareRow), value: shares, unit: "shares", formula: "share count restated to the cutoff's split basis", primary: shareRow, operands: [shareRow] });
    const marketCap = mul(priceValue, shares)!;
    marketCapValue = marketCap;
    values.market_cap = plain("Market cap", marketCap, "currency", "price × shares", [shareRow], period);

    if (latest && (debtWithheld !== null || cashMissing)) {
      const presence = read.balance_presence?.status === "ok" ? read.balance_presence.data : undefined;
      const range = { end: latest.end, balances, rows, presence };
      const debtR = debtWithheld !== null ? debtRange({ ...range, faces: read.balance_faces?.status === "ok" ? read.balance_faces.data : [] }) : null;
      const cashR = cashMissing ? cashRange(range) : null;
      const debtEnds = debtR ?? (debt && { low: debt.value, high: debt.value, rows: debt.rows });
      const cashEnds = cashR ?? (cash && { low: cash.value, high: cash.value, rows: cash.rows });
      if ((debtR || cashR) && debtEnds && cashEnds) {
        approximate = approximateValuation({
          debt: debtR, cash: cashR, debtEnds, cashEnds, end: latest, marketCap, shareRow, shares, priceValue, priceCurrency, price, zone, asOf,
          ocf, capex, revenue, sbcText, fcfLabel: fcfScopes.length > 0 ? `EV / ${latest.label} ${figureLabel("free_cash_flow", fcfScopes)}` : `EV / ${latest.label} FCF`,
          // The side left certified may stand on a 10-K's absence proof, a source as the certified valuation's is.
          sources: [...new Set([...priceSource, ...(debtR ? [debtR.face.source_id] : []), ...provenAbsent("", [...(debtR ? [] : [debt!]), ...(cashR ? [] : [cash!])]).sources])],
          years, company, book,
        });
      }
    }
    const balanceCurrencyOk = cash !== null && debt !== null && sameCurrency(balanceRows, priceCurrency);
    netCash = cash && debt && sameCurrency(balanceRows, cash.rows[0]?.currency?.trim().toUpperCase() ?? "") ? sub(cash.value, debt.value) : null;
    if (balanceCurrencyOk && netCash !== null) {
      const ev = sub(marketCap, netCash)!;
      fyEv = ev;
      const proven = provenAbsent("market cap − net cash", [cash!, debt!]);
      evSources = [...priceSource, ...proven.sources];
      values.enterprise_value = plain("Enterprise value", ev, "currency", proven.formula, [shareRow, ...balanceRows], period, evSources);
      if (proven.notes.length > 0) notes.push(...proven.notes);
      if (ocf && capex) {
        if (sameCurrency([ocf, capex], priceCurrency)) {
          const fcf = sub(rational(ocf.value), rational(capex.value))!;
          if (rationalSign(fcf) > 0) {
            const evFcfLabel = fcfScopes.length > 0
              ? `EV / ${latest!.label} ${figureLabel("free_cash_flow", fcfScopes)}`
              : `EV / ${latest!.label} FCF`;
            values.ev_to_fcf = plain(evFcfLabel, div(ev, fcf)!, "multiple", "enterprise value / free cash flow", [shareRow, ...balanceRows, ocf, capex], period, evSources);
          }
          if (fcfScopes.length > 0) notes.push(`Note: ${latest!.label} ${figureLabel("free_cash_flow", fcfScopes)}.`);
        } else {
          notes.push(`EV / ${latest!.label} FCF is not shown: cash-flow figures are not in ${priceCurrency}.`);
        }
      }
      if (operating && rationalSign(rational(operating.value)!) > 0) {
        if (sameCurrency([operating], priceCurrency)) {
          values.ev_to_ebit = plain(`EV / ${latest!.label} operating income`, div(ev, rational(operating.value))!, "multiple", "enterprise value / operating income", [shareRow, ...balanceRows, operating], period, evSources);
        } else {
          notes.push(`EV / ${latest!.label} operating income is not shown: operating income is not in ${priceCurrency}.`);
        }
      }
      // Computes when FCF is at or below zero, where EV/FCF does not.
      if (revenue && rationalSign(rational(revenue.value)!) > 0) {
        if (sameCurrency([revenue], priceCurrency)) {
          values.ev_to_revenue = plain(`EV / ${latest!.label} revenue`, div(ev, rational(revenue.value))!, "multiple", "enterprise value / revenue", [shareRow, ...balanceRows, revenue], period, evSources);
        } else {
          notes.push(`EV / ${latest!.label} revenue is not shown: revenue is not in ${priceCurrency}.`);
        }
      }
    } else if (cash && debt) {
      notes.push(`Enterprise value is not shown: price is in ${priceCurrency} while balance-sheet figures are in another currency.`);
    } else if (debtWithheld !== null) {
      notes.push(`Enterprise value is not shown: ${debtWithheld}.`);
    } else if (cashSum.status === "unverified" || debtSum.status === "unverified") {
      const reasons = [cashSum, debtSum].flatMap((sum) => (sum.status === "unverified" ? [sum.reason] : []));
      if (reasons.includes("mixed_currency")) {
        notes.push("Enterprise value is not shown: latest fiscal year cash or debt balance lines are reported in different currencies.");
      } else if (reasons.includes("conflict")) {
        notes.push("Enterprise value is not shown: latest fiscal year cash or debt balance lines conflict or overlap, so they cannot be summed safely.");
      } else {
        notes.push("Enterprise value is not shown: a previously reported cash or debt balance component is missing or ineligible for the latest fiscal year, so it cannot be treated as zero.");
      }
    } else {
      notes.push("Enterprise value is not shown: the latest fiscal year's cash or debt balances are not on file.");
    }
  }

  let pe: FlagInput["pe"] = null;
  if (eps) {
    if (sameCurrency([eps], priceCurrency)) {
      // Diluted EPS filed for continuing operations (#875) names that scope in P/E's label, as FCF's does in EV/FCF.
      const epsScopes = conceptScopesOf([eps]);
      const epsLabel = epsScopes.length > 0 ? figureLabel("eps_diluted", epsScopes)! : "diluted EPS";
      const restatedEps = restateFact(eps, "per_share");
      if (restatedEps.status === "ok" && rationalSign(restatedEps.value) > 0) {
        values.pe = plain(`P/E on ${latest!.label} ${epsLabel}`, div(priceValue, restatedEps.value)!, "multiple", "price / diluted EPS (split-restated)", [eps], period);
        pe = { id: values.pe, eps: restatedEps.value, row: eps, period: latest!.label };
        if (epsScopes.length > 0) notes.push(`Note: ${latest!.label} ${epsLabel}.`);
      } else if (restatedEps.status === "incompatible_basis") {
        notes.push("P/E is not shown: diluted EPS does not have a verifiable as-filed split basis.");
      } else if (restatedEps.status === "split_history_unverified" && shareDecline?.reason !== "split_history_unverified") {
        notes.push("P/E is not shown: the split history is not verified through the cutoff.");
      }
    } else {
      notes.push(`P/E is not shown: price is in ${priceCurrency} while diluted EPS is not in ${priceCurrency}.`);
    }
  }

  const ltmEnd = quarters[0] && (!latest || quarters[0].end >= latest.end) ? quarters[0].end : latest?.end ?? null;
  let ltmEvBalanceDate: Readonly<{ ltm_ev_balance_date?: IsoDate }> = {};
  if (ltmEnd !== null) {
    const uniqueRows = (items: ReadonlyArray<FactRow>) => [...new Map(items.map((row) => [row.fact_id, row])).values()];
    const ltmEps = ltmFlowAt(rows, "eps_diluted", ltmEnd, basis, priceCurrency);
    if (ltmEps !== null && rationalSign(ltmEps.value) > 0) {
      const ltmEpsLabel = ltmEps.scopes.length > 0 ? figureLabel("eps_diluted", ltmEps.scopes)! : "diluted EPS";
      values.ltm_pe = plain(
        ltmEps.scopes.length > 0 ? `LTM P/E on ${ltmEpsLabel} (to ${ltmEnd})` : `LTM P/E (to ${ltmEnd})`,
        div(priceValue, ltmEps.value)!, "multiple", `price / LTM diluted EPS (split-restated); ${ltmEps.rule}`, uniqueRows(ltmEps.rows), period,
      );
    }
    // A 10-Q newer than the fiscal year: its net cash, which the LTM EV and a driver model run take over the fiscal year's.
    // It needs no share count, so a run that overrides a withheld one still reads it.
    let qNet: Readonly<{ value: ExactRational; rows: ReadonlyArray<FactRow>; sources: ReadonlyArray<string> }> | null = null;
    if (ltmEnd !== latest?.end) {
      const qBalances = balancesAt(rows, ltmEnd);
      const qDebtRow = qBalances.get("total_debt");
      const qFace = read.balance_faces?.status === "ok" ? newestFaceRead(read.balance_faces.data, ltmEnd) : undefined;
      const qDebtAllowed = debtWithheld === null
        || qDebtRow !== undefined
        || (qFace !== undefined && qFace.failure === null && (qFace.unread_debt_lines?.length ?? 0) === 0 && (qFace.off_face_debt_lines?.length ?? 0) === 0);
      if (qDebtAllowed) {
        const qCashSum = balanceSum(qBalances, "cash", rows, ltmEnd, read.balance_presence);
        const qDebtSum: BalanceSumResult = qDebtRow
          ? { status: "ok", value: rational(qDebtRow.value)!, rows: [qDebtRow], absent: [], leases: [] }
          : balanceSum(qBalances, "debt", rows, ltmEnd, read.balance_presence, read.balance_faces);
        if (qCashSum.status === "ok" && qDebtSum.status === "ok") {
          const qRows = [...qCashSum.rows, ...qDebtSum.rows];
          if (sameCurrency(qRows, priceCurrency)) {
            const qNetCash = sub(qCashSum.value, qDebtSum.value)!;
            const proven = provenAbsent("market cap − net cash", [qCashSum, qDebtSum]);
            const netProven = provenAbsent("cash and investments − total debt", [qCashSum, qDebtSum]);
            values.ltm_ev_net_cash = book.derived({
              company, label: "Net cash", period: `balance sheet ${ltmEnd}`, period_end: ltmEnd, value: qNetCash, unit: "currency", currency: priceCurrency,
              formula: netProven.formula, primary: qCashSum.rows[0] ?? null, operands: qRows, sources: netProven.sources,
            });
            qNet = { value: qNetCash, rows: qRows, sources: [...priceSource, ...proven.sources] };
          }
        }
      }
    }
    if (shareRow !== null && marketCapValue !== null) {
      let ltmEv: Readonly<{ value: ExactRational; balanceRows: ReadonlyArray<FactRow>; sources: ReadonlyArray<string>; balanceNote: string; balanceDate: IsoDate }> | null = qNet && {
        value: sub(marketCapValue, qNet.value)!,
        balanceRows: qNet.rows,
        sources: qNet.sources,
        balanceNote: `balance sheet ${ltmEnd}`,
        balanceDate: ltmEnd,
      };
      if (ltmEv === null && fyEv !== null && latest !== undefined) {
        ltmEv = {
          value: fyEv,
          balanceRows,
          sources: evSources,
          balanceNote: ltmEnd === latest.end ? `balance sheet ${latest.end}` : `FY balance sheet ${latest.end}`,
          balanceDate: latest.end,
        };
      }
      if (ltmEv !== null) {
        ltmEvBalanceDate = { ltm_ev_balance_date: ltmEv.balanceDate };
        const ltmOcf = ltmFlowAt(rows, "operating_cash_flow", ltmEnd, basis, priceCurrency);
        const ltmCapex = ltmFlowAt(rows, "capex", ltmEnd, basis, priceCurrency);
        if (ltmOcf !== null && ltmCapex !== null) {
          const ltmFcf = sub(ltmOcf.value, ltmCapex.value)!;
          if (rationalSign(ltmFcf) > 0) {
            const scopes = conceptScopesOf([...ltmOcf.rows, ...ltmCapex.rows]);
            const fcfName = scopes.length > 0 ? figureLabel("free_cash_flow", scopes)! : "FCF";
            values.ev_to_ltm_fcf = plain(
              `EV / LTM ${fcfName} (to ${ltmEnd}; ${ltmEv.balanceNote})`,
              div(ltmEv.value, ltmFcf)!, "multiple", `enterprise value (${ltmEv.balanceNote}) / LTM free cash flow; ${ltmOcf.rule}`,
              uniqueRows([shareRow, ...ltmEv.balanceRows, ...ltmOcf.rows, ...ltmCapex.rows]), period, ltmEv.sources,
            );
          }
        }
        const ltmEbit = ltmFlowAt(rows, "operating_income", ltmEnd, basis, priceCurrency);
        if (ltmEbit !== null && rationalSign(ltmEbit.value) > 0) {
          values.ev_to_ltm_ebit = plain(
            `EV / LTM operating income (to ${ltmEnd}; ${ltmEv.balanceNote})`,
            div(ltmEv.value, ltmEbit.value)!, "multiple", `enterprise value (${ltmEv.balanceNote}) / LTM operating income; ${ltmEbit.rule}`,
            uniqueRows([shareRow, ...ltmEv.balanceRows, ...ltmEbit.rows]), period, ltmEv.sources,
          );
        }
        const ltmRevenue = ltmFlowAt(rows, "revenue", ltmEnd, basis, priceCurrency);
        if (ltmRevenue !== null && rationalSign(ltmRevenue.value) > 0) {
          values.ev_to_ltm_revenue = plain(
            `EV / LTM revenue (to ${ltmEnd}; ${ltmEv.balanceNote})`,
            div(ltmEv.value, ltmRevenue.value)!, "multiple", `enterprise value (${ltmEv.balanceNote}) / LTM revenue; ${ltmRevenue.rule}`,
            uniqueRows([shareRow, ...ltmEv.balanceRows, ...ltmRevenue.rows]), period, ltmEv.sources,
          );
        }
        if (ltmEbit !== null) {
          const ltmDa = ltmFlowAt(rows, "depreciation_and_amortization", ltmEnd, basis, priceCurrency);
          if (ltmDa !== null) {
            const ltmEbitda = add(ltmEbit.value, ltmDa.value)!;
            if (rationalSign(ltmEbitda) > 0) {
              // A D&A line filed under a narrower concept (depreciation only, depletion left out) is named, so the EBITDA reads as what it adds back.
              const daScopes = conceptScopesOf(ltmDa.rows);
              const daLabel = daScopes.length === 0 ? null : figureLabel("depreciation_and_amortization", daScopes);
              values.ev_to_ltm_ebitda = plain(
                `EV / LTM EBITDA (${daLabel === null ? "" : `D&A: ${daLabel}; `}to ${ltmEnd}; ${ltmEv.balanceNote})`,
                div(ltmEv.value, ltmEbitda)!, "multiple", `enterprise value (${ltmEv.balanceNote}) / (LTM operating income + LTM ${daLabel ?? "depreciation and amortization"}); ${ltmEbit.rule}`,
                uniqueRows([shareRow, ...ltmEv.balanceRows, ...ltmEbit.rows, ...ltmDa.rows]), period, ltmEv.sources,
              );
            }
          }
        }
      }
    }
  }

  const flags = multipleFlags({
    company, book, years, quarters, price: { value: priceValue, currency: priceCurrency, period, source_ids: priceSource }, pe, ev_to_fcf: values.ev_to_fcf,
    restate_shares: (row) => {
      const restated = restateFact(row, "share_count_average");
      return restated.status === "ok" ? restated.value : null;
    },
  });

  if (shareDecline !== null || shareRow === null || shares === null) {
    const decline = shareDecline ?? { reason: "missing_input", text: "No share count is on file." };
    return { status: "ok", data: { values, inputs: null, reverse_dcf: declined(decline.reason, decline.text), flags, notes, ...ltmEvBalanceDate } };
  }

  const reportingCurrency = ocf?.currency?.trim().toUpperCase() ?? "";
  const fcfOperandsMatch = ocf && capex && revenue && sameCurrency([ocf, capex, revenue, ...balanceRows], reportingCurrency);
  const inputs: ValuationInputsText | null = latest && ocf && capex && netCash !== null && revenue && fcfOperandsMatch
    ? {
      call_date: localDateOf(Date.parse(asOf), zone),
      listing_timezone: zone,
      free_cash_flow: decimalText(sub(rational(ocf.value), rational(capex.value))!),
      fcf_period_end: latest.end,
      revenue: revenue.value,
      shares: decimalText(shares),
      net_cash: decimalText(netCash),
      price: decimalText(priceValue),
      price_date: price.trade_date,
      currency: priceCurrency,
      reporting_currency: reportingCurrency,
      ...(sbcText === undefined ? {} : { stock_based_compensation: sbcText }),
      frozen: price.frozen === true,
    }
    : null;
  if (inputs === null) {
    if (latest && ocf && capex && revenue && balanceRows.length > 0 && !fcfOperandsMatch) {
      return { status: "ok", data: { values, inputs, reverse_dcf: declined("incompatible_currency", "The reverse DCF is not computed: filing operands are in different currencies."), flags, notes, ...(approximate && { approximate }), ...ltmEvBalanceDate } };
    }
    if (debtWithheld !== null) {
      return { status: "ok", data: { values, inputs, reverse_dcf: declined("absence_unverified", `The reverse DCF is not computed: ${debtWithheld}.`), flags, notes, ...(approximate && { approximate }), ...ltmEvBalanceDate } };
    }
    const missing = [!latest && "a fiscal year", latest && !(ocf && capex) && `${latest.label} operating cash flow and capex`, netCash === null && "net cash", latest && !revenue && "revenue"].filter(Boolean);
    return { status: "ok", data: { values, inputs, reverse_dcf: declined("missing_input", `The reverse DCF is not computed: ${missing.join(", ")} not on file.`), flags, notes, ...(approximate && { approximate }), ...ltmEvBalanceDate } };
  }
  const operands = [shareRow, ocf!, capex!, ...cash!.rows, ...debt!.rows];
  return {
    status: "ok",
    data: {
      values,
      inputs,
      provenance: derivedProvenance(operands, evSources),
      base_rate_provenance: derivedProvenance([...operands, revenue!], evSources),
      reverse_dcf: reverseDcfSection(reverseDcf(inputs, { required_return: REQUIRED_RETURN }), years, company, book, operands, evSources),
      flags,
      notes,
      ...ltmEvBalanceDate,
    },
  };
}

// LTM flow ending `end` in `currency`: the fiscal year ending then, else prior FY + YTD - prior YTD (TTM_SUM),
// else the sum of four consecutive quarters ending `end`. Diluted EPS is split-restated to the cutoff's basis.
function ltmFlowAt(
  rows: ReadonlyArray<FactRow>,
  metric: string,
  end: IsoDate,
  basis: SplitBasis,
  currency: string,
): Readonly<{ value: ExactRational; rows: ReadonlyArray<FactRow>; scopes: ReadonlyArray<ConceptScopeV1["kind"]>; rule: string }> | null {
  const table = (kind: "fiscal_q" | "fiscal_y") => {
    const length = kind === "fiscal_q" ? "quarter" : "annual";
    const found = new Map<IsoDate, FactRow | null>();
    for (const row of [...rows].sort(byIdentity)) {
      if (row.metric_key !== metric || row.period_kind !== kind || row.period_end === null) continue;
      if (row.period_start !== null && classifyDuration({ kind: "duration", start: row.period_start, end: row.period_end, fiscal_year: null, fiscal_period: null, calendar_version: null }) !== length) continue;
      const seen = found.get(row.period_end);
      found.set(row.period_end, seen === undefined ? row : seen !== null && sameFactFigure(seen, row) ? seen : null);
    }
    return new Map([...found].sort(([a], [b]) => b.localeCompare(a)));
  };
  const quarters = table("fiscal_q");
  const years = table("fiscal_y");
  const atSteps = (map: ReadonlyMap<IsoDate, FactRow | null>, target: IsoDate, steps: number): FactRow | null => {
    for (const [date, row] of map) if (steps === 0 ? date === target : endsQuartersApart(target, date, steps)) return row;
    return null;
  };
  type Term = Readonly<{ row: FactRow; sign: 1 | -1 }>;
  let terms: Term[] | null = null;
  let rule = TTM_SUM;
  const exactYear = atSteps(years, end, 0);
  if (exactYear !== null) {
    terms = [{ row: exactYear, sign: 1 }];
  } else {
    for (const k of [1, 2, 3]) {
      const priorYear = atSteps(years, end, k);
      if (priorYear === null) continue;
      const now = Array.from({ length: k }, (_, step) => atSteps(quarters, end, step));
      const ago = now.map((quarter) => (quarter === null ? null : atSteps(quarters, quarter.period_end!, 4)));
      if (![...now, ...ago].some((row) => row === null)) {
        terms = [{ row: priorYear, sign: 1 }, ...now.map((row) => ({ row: row!, sign: 1 as const })), ...ago.map((row) => ({ row: row!, sign: -1 as const }))];
        break;
      }
    }
    if (terms === null) {
      const four = [0, 1, 2, 3].map((step) => atSteps(quarters, end, step));
      if (!four.some((row) => row === null)) {
        terms = four.map((row) => ({ row: row!, sign: 1 as const }));
        rule = `sum of the four consecutive fiscal quarters to ${end}`;
      }
    }
  }
  if (terms === null) return null;
  const used = terms.map((term) => term.row);
  if (used.some((row) => (row.currency ?? "").trim().toUpperCase() !== currency)) return null;
  const scopeKeys = new Set(used.map((row) => conceptScopesOf([row]).join(",")));
  if (scopeKeys.size > 1) return null;
  let total = rational("0")!;
  for (const term of terms) {
    const amount = metric === "eps_diluted" ? basis.restateFact(term.row, "per_share") : { status: "ok" as const, value: rational(term.row.value) };
    if (amount.status !== "ok" || amount.value === null) return null;
    total = (term.sign === 1 ? add(total, amount.value) : sub(total, amount.value))!;
  }
  return { value: total, rows: used, scopes: conceptScopesOf(used), rule };
}

type RangeEnds = Readonly<{ low: ExactRational | null; high: ExactRational | null; rows: ReadonlyArray<FactRow> }>;

// Each end of the ranges priced as the certified valuation is, every entry labelled approximate.
function approximateValuation(input: Readonly<{
  debt: DebtRange | null; cash: CashRange | null; debtEnds: RangeEnds; cashEnds: RangeEnds; end: Period; marketCap: ExactRational;
  shareRow: FactRow; shares: ExactRational; priceValue: ExactRational; priceCurrency: string; price: Readonly<{ trade_date: IsoDate; frozen?: boolean }>;
  zone: string; asOf: string; ocf: FactRow | undefined; capex: FactRow | undefined; revenue: FactRow | undefined; sbcText: string | undefined; fcfLabel: string;
  sources: ReadonlyArray<string>; years: ReadonlyArray<Period>; company: Company; book: Book;
}>): ApproximateValuation {
  const { debt, cash, debtEnds, cashEnds, end, shareRow, priceCurrency, ocf, capex, revenue, sources, company, book } = input;
  const rows = [...new Set([...cashEnds.rows, ...debtEnds.rows])];
  const filingCurrency = rows[0]?.currency?.trim().toUpperCase() ?? "";
  const inCurrency = (operands: ReadonlyArray<FactRow>, currency: string) =>
    currency !== "" && operands.every((row) => row.currency !== null && row.currency.trim().toUpperCase() === currency);
  const period = `at the ${input.price.trade_date} price`;
  const fcf = ocf && capex ? sub(rational(ocf.value), rational(capex.value)) : null;
  const operands = [shareRow, ...(ocf && capex ? [ocf, capex] : []), ...rows];
  const ends = (cashWord: string, debtWord: string) => [cash && `cash at its ${cashWord}`, debt && `debt at its ${debtWord}`].filter(Boolean).join(" and ");
  const loose = debt?.high_basis === "liabilities_ceiling";
  const endLabels = { conservative: `${ends("floor", "widest")}${loose ? ", conservative end loose (at most total liabilities)" : ""}`, optimistic: ends("ceiling", "narrowest") };
  const at = (side: "conservative" | "optimistic") => {
    const word = endLabels[side];
    const suffix = `, approximate (${word})`;
    const [cashEnd, debtEnd] = side === "conservative" ? [cashEnds.low, debtEnds.high] : [cashEnds.high, debtEnds.low];
    const formula = !debt
      ? `${side === "conservative" ? "cash at its floor: the components present" : "cash at its ceiling"} − certified total debt`
      : side === "conservative"
        ? `${cash ? "cash at its floor" : "certified cash and investments"} − debt at its widest: ${loose ? `at most total liabilities, LiabilitiesAndStockholdersEquity less ${debt.face.liabilities_ceiling!.subtracted.join(" and ")}, which bound every debt line` : "every debt line whose placement the filing does not prove counted in full"}`
        : `${cash ? "cash at its ceiling" : "certified cash and investments"} − debt at its narrowest: every debt line whose placement the filing does not prove left out`;
    const net = inCurrency(rows, filingCurrency) ? sub(cashEnd, debtEnd) : null;
    const netId = net && book.derived({ company, label: `Net cash${suffix}`, period: `${end.label} (ended ${end.end})`, period_end: end.end, value: net, unit: "currency", currency: filingCurrency, formula, primary: null, operands: rows, sources });
    const priced = net !== null && inCurrency(rows, priceCurrency);
    const ev = priced ? sub(input.marketCap, net) : null;
    const plain = (label: string, value: ExactRational, unit: DossierUnit, f: string, more: ReadonlyArray<FactRow>) =>
      book.derived({ company, label: `${label}${suffix}`, period, value, unit, currency: priceCurrency, formula: f, primary: null, operands: [shareRow, ...rows, ...more], sources });
    const evId = ev && plain("Enterprise value", ev, "currency", "market cap − approximate net cash", []);
    const evFcfId = ev && fcf && rationalSign(fcf) > 0 && inCurrency([ocf!, capex!], priceCurrency)
      ? plain(input.fcfLabel, div(ev, fcf)!, "multiple", "approximate enterprise value / free cash flow", [ocf!, capex!])
      : null;
    const reportingCurrency = ocf?.currency?.trim().toUpperCase() ?? "";
    const inputs: ValuationInputsText | null = net !== null && fcf && revenue && inCurrency([ocf!, capex!, revenue, ...rows], reportingCurrency)
      ? {
        call_date: localDateOf(Date.parse(input.asOf), input.zone), listing_timezone: input.zone, free_cash_flow: decimalText(fcf), fcf_period_end: end.end,
        revenue: revenue.value, shares: decimalText(input.shares), net_cash: decimalText(net), price: decimalText(input.priceValue), price_date: input.price.trade_date,
        currency: priceCurrency, reporting_currency: reportingCurrency, ...(input.sbcText === undefined ? {} : { stock_based_compensation: input.sbcText }), frozen: input.price.frozen === true,
      }
      : null;
    const open = [
      ...(debtEnd === null ? (debt?.lines ?? []).filter((line) => line.amount === null).map((line) => line.concept) : []),
      ...(cashEnd === null ? cash?.missing ?? [] : []),
    ];
    const labelled: Book = { ...book, derived: (entry) => book.derived({ ...entry, label: `${entry.label}${suffix}` }) };
    const reverse = inputs
      ? reverseDcfSection(reverseDcf(inputs, { required_return: REQUIRED_RETURN }), input.years, company, labelled, operands, sources)
      : open.length > 0
        ? declined("approximate_open", `The approximate reverse DCF (${word}) is not computed: ${open.join(", ")} have no stored amount on ${end.end}.`)
        : cashEnd !== null && debtEnd !== null && fcf && revenue
          ? declined("incompatible_currency", "The approximate reverse DCF is not computed: filing operands are in different currencies.")
          : declined("missing_input", "The approximate reverse DCF is not computed: free cash flow, revenue or approximate net cash is not on file.");
    return { net: netId, ev: evId, evFcf: evFcfId, inputs, reverse };
  };
  const [low, high] = [at("conservative"), at("optimistic")];
  return {
    debt, cash,
    net_cash: { conservative: low.net, optimistic: high.net },
    ev: { conservative: low.ev, optimistic: high.ev },
    ev_to_fcf: { conservative: low.evFcf, optimistic: high.evFcf },
    inputs: { conservative: low.inputs, optimistic: high.inputs },
    reverse_dcf: { conservative: low.reverse, optimistic: high.reverse },
    provenance: derivedProvenance(revenue ? [...operands, revenue] : operands, sources),
    end_labels: endLabels,
    loose,
  };
}

const RANGE_WHY: Readonly<Record<RangeLine["why"], string>> = {
  off_face: "stated off the balance sheet, so a presented line may already hold it",
  unread_face: "presented on the balance sheet and read by no stored line",
  lease_placement: "a finance lease the filing does not place inside or outside the stored debt lines",
  lease_disagreement: "finance lease figures that disagree",
  lease_unread: "a finance lease, read before lease lines were recorded",
  missing_component: "reported before and missing on this date",
  liabilities_ceiling: "at most total liabilities, an upper bound and not debt",
};

// The dossier's "Approximate valuation" block: what differs between the ends, then each end priced.
function approximateLines(approximate: ApproximateValuation, named: (id: string) => string): string[] {
  const out = ["- Approximate valuation (the certified figures are withheld above; these bound them from stored lines, and are not certified):"];
  if (approximate.loose) out.push("  - The widest end is loose: only total liabilities bound its debt, so it decides nothing. The Call is undecided: never PASS on the conservative end, and the narrower end is not the answer.");
  const money = (value: ExactRational | null, row: FactRow | undefined) => (value === null ? "no stored amount" : displayValue(value, "currency", row?.currency ?? "USD"));
  for (const line of approximate.debt?.lines ?? []) {
    const less = line.subtracted === undefined ? "" : ` less ${line.subtracted.join(" and ")}`;
    const counted = line.counted_at === "high" ? "counted at the widest end only" : "bounded at the widest end by the liabilities ceiling, not counted";
    out.push(`  - Debt line ${line.concept}${less}: ${money(line.amount, approximate.debt!.rows[0])}, ${RANGE_WHY[line.why]}; ${counted}.`);
  }
  if (approximate.cash) {
    out.push(`  - Cash: floor ${money(approximate.cash.low, approximate.cash.rows[0])} from the lines present; ceiling open, since ${approximate.cash.missing.join(", ")} ${RANGE_WHY.missing_component}.`);
  }
  for (const pair of [approximate.net_cash, approximate.ev, approximate.ev_to_fcf]) {
    for (const id of [pair.conservative, pair.optimistic]) if (id) out.push(`  - ${named(id)}`);
  }
  for (const [word, section] of [[approximate.end_labels.conservative, approximate.reverse_dcf.conservative], [approximate.end_labels.optimistic, approximate.reverse_dcf.optimistic]] as const) {
    if (section === null) continue;
    if (section.kind === "value") out.push(`  - ${named(section.todays_multiple)}`, `  - ${named(section.required_growth)}`, `  - Share change the solve applies: ${section.share_change}`);
    else out.push(`  - Reverse DCF (${word}): ${section.text}`);
  }
  return out;
}

function declined(reason_code: string, text: string): ReverseDcfSection {
  return { kind: "declined", reason_code, text };
}

function reverseDcfSection(result: ReverseDcf, years: ReadonlyArray<Period>, company: Company, book: Book, operands: ReadonlyArray<FactRow>, sources: ReadonlyArray<string>): ReverseDcfSection {
  if (result.kind === "declined") return declined(result.reason_code ?? result.outcome, result.text);
  const entry = (label: string, value: ExactRational, unit: DossierUnit, formula: string) =>
    book.derived({ company, label, period: `at the ${result.inputs.price_date} price`, value, unit, formula, primary: null, operands, sources });
  const rate = result.base_rate;
  return {
    kind: "value",
    required_return: REQUIRED_RETURN,
    todays_multiple: entry("Today's EV / FCF (reverse DCF)", result.todays_multiple, "multiple", "(price × shares − net cash) / free cash flow"),
    required_growth: entry("FCF growth the price requires (5 years, exit at today's multiple, 10% return)", mul(result.required_growth, HUNDRED)!, "percent", "growth g where value per share at g equals the price, shares changing as the share change line says"),
    // The annual share change d the solve applied (ADR 0006), and its basis.
    share_change: `${fixed(roundRational(mul(result.share_change.value, HUNDRED)!, 2), 2)}% a year, ${result.share_change.text}`,
    base_rate: rate.kind === "value"
      ? book.derived({
        company, label: `Share of ${rate.n} five-year windows (${rate.bucket}) whose FCF grew at least ${rate.growth} a year`, period: `SEC filers' history, ${rate.archive_date} archive`,
        value: percentOf(rational(String(rate.at_or_above))!, rational(String(rate.n))!)!, unit: "percent",
        formula: `${rate.at_or_above} of ${rate.n} windows in base-rate table ${rate.table_sha256}; ${baseRateDisclosure(rate)}`, primary: null, operands: [],
      })
      : null,
    base_rate_note: rate.kind === "value" ? `${rate.at_or_above} of ${rate.n} five-year windows at this revenue scale grew FCF at least that fast (${baseRateDisclosure(rate)})` : rate.text,
    ...reverseDcfChecks(result, years, { book, company, operands, sources }),
  };
}

type RestatedFact =
  | Readonly<{ status: "ok"; value: ExactRational }>
  | Readonly<{ status: "split_history_unverified" | "incompatible_basis" }>;

type ShareSelection =
  | Readonly<{ status: "ok"; row: FactRow }>
  | Readonly<{ status: "partial" | "stale" | "conflict" | "missing" }>;

// A split within SHARE_COUNT_SPLIT_WINDOW_DAYS of the count date,
// or after it and on or before the filing date, leaves a cover-page share count's split basis unknown.
function splitNearCount(countDate: IsoDate, reportedAt: string | null, splits: ReadonlyArray<RecordedSplit>): boolean {
  if (reportedAt === null) return true;
  const parsed = Date.parse(reportedAt);
  if (Number.isNaN(parsed)) return true;
  const reportedDate = new Date(parsed).toISOString().slice(0, 10);
  const from = dayNumber(countDate) - SHARE_COUNT_SPLIT_WINDOW_DAYS;
  const to = Math.max(dayNumber(countDate) + SHARE_COUNT_SPLIT_WINDOW_DAYS, dayNumber(reportedDate));
  return splits.some((split) => dayNumber(split.execution_date) >= from && dayNumber(split.execution_date) <= to);
}

// Shares outstanding from the newest filing known by the cutoff; else the latest fiscal year's diluted weighted average.
// Partial, conflicting, or stale (> SHARE_COUNT_MAX_AGE_DAYS) cover counts decline issuer-wide valuation rather than falling back.
function latestShares(rows: ReadonlyArray<FactRow>, latest: Period | undefined, asOf: string): ShareSelection {
  const outstanding = rows.filter((row) => row.metric_key === "shares_outstanding" && row.period_end !== null);
  if (outstanding.length > 0) {
    const filedAt = (row: FactRow) => Date.parse(row.reported_at ?? `${row.period_end}T00:00:00.000Z`);
    const latestFiled = Math.max(...outstanding.map(filedAt));
    const newest = outstanding.filter((row) => filedAt(row) === latestFiled);
    if (newest.some((row) => row.coverage_level !== undefined && row.coverage_level !== "full")) {
      return { status: "partial" };
    }
    const parsedValues = newest.map((row) => rational(row.value));
    if (parsedValues.some((val) => val === null || compareRationals(val, parsedValues[0]!) !== 0)) {
      return { status: "conflict" };
    }
    const chosen = [...newest].sort((a, b) => b.period_end!.localeCompare(a.period_end!) || a.fact_id.localeCompare(b.fact_id))[0]!;
    if (freshnessAt(chosen.period_end!, asOf, SHARE_COUNT_MAX_AGE_DAYS) === "stale") {
      return { status: "stale" };
    }
    return { status: "ok", row: chosen };
  }
  const diluted = latest?.facts.get("weighted_average_diluted_shares");
  if (diluted === undefined) return { status: "missing" };
  if (diluted.coverage_level !== undefined && diluted.coverage_level !== "full") return { status: "partial" };
  return { status: "ok", row: diluted };
}

// ---------------------------------------------------------------------------
// The other sections

// The periods a breakdown shows: the latest and the two before it, as one 10-K states them.
const SEGMENT_PERIODS = 3;

function segmentsSection(
  rows: ReadonlyArray<SegmentFactRow>,
  issuerRows: ReadonlyArray<FactRow>,
  company: Company,
  book: Book,
  kind: "segment" | "region",
  operating: ReadonlyArray<SegmentFactRow>,
): SectionStatus<SegmentsData> {
  // The latest period's quarter before its fiscal year, when both end that day.
  const latest = [...rows].filter((row) => row.period_end !== null)
    .sort((a, b) => b.period_end!.localeCompare(a.period_end!) || a.period_kind.localeCompare(b.period_kind) || a.fact_id.localeCompare(b.fact_id))[0];
  if (latest === undefined) return { status: "not_on_file" };
  const ends = [...new Set(rows.flatMap((row) => (row.period_end !== null && row.period_kind === latest.period_kind ? [row.period_end] : [])))].sort().reverse();
  const ofPeriod = (end: string) => rows.filter((row) => row.period_end === end && row.period_kind === latest.period_kind)
    .sort((a, b) => a.segment_name.localeCompare(b.segment_name) || a.fact_id.localeCompare(b.fact_id));
  // Shares of the company's revenue for the same period when it is on file; else of the segments' sum.
  const shared = (row: SegmentFactRow, shown: ReadonlyArray<SegmentFactRow>): SegmentShare => {
    const total = issuerRows.find((issuerRow) => issuerRow.metric_key === "revenue" && issuerRow.period_kind === row.period_kind && issuerRow.period_end === row.period_end);
    const denominator = total ? rational(total.value) : shown.reduce<ExactRational | null>((acc, each) => add(acc, rational(each.value)), rational("0"));
    const share = denominator === null ? null : percentOf(rational(row.value)!, denominator);
    const revenue = book.fact(row, company, `${row.segment_name} revenue`);
    const shareId = share === null ? null : book.derived({ company, label: `${row.segment_name} share of revenue`, period: periodLabel(row), period_end: row.period_end!, value: share, unit: "percent",
      formula: total ? `${kind} revenue / company revenue` : `${kind} revenue / sum of ${kind} revenue`, primary: row, operands: total ? [row, total] : shown });
    // The same duration: a start each row carries must agree. Rows of two lengths ending that day that state two figures are no one figure.
    const incomes = operating.filter((each) => each.segment_name === row.segment_name && each.period_kind === row.period_kind && each.period_end === row.period_end
      && (each.period_start === null || row.period_start === null || each.period_start === row.period_start))
      .sort((a, b) => a.fact_id.localeCompare(b.fact_id));
    const income = incomes.every((each) => sameFactFigure(each, incomes[0]!)) ? incomes[0] : undefined;
    if (income === undefined) return { revenue, share: shareId };
    const margin = (income.currency ?? "").trim().toUpperCase() === (row.currency ?? "").trim().toUpperCase() ? percentOf(rational(income.value)!, rational(row.value)!) : null;
    return {
      revenue,
      share: shareId,
      operating_income: book.fact(income, company, `${row.segment_name} operating income`),
      ...(margin === null ? {} : {
        operating_margin: book.derived({ company, label: `${row.segment_name} operating margin`, period: periodLabel(row), period_end: row.period_end!, value: margin, unit: "percent",
          formula: "segment operating income / segment revenue", primary: income, operands: [income, row] }),
      }),
    };
  };
  const shown = ofPeriod(latest.period_end!);
  const earlier = ends.slice(1, SEGMENT_PERIODS).map(ofPeriod);
  return {
    status: "ok",
    data: {
      period: periodLabel(latest),
      period_end: latest.period_end!,
      period_count: ends.length,
      rows: shown.map((row) => ({
        name: row.segment_name,
        ...shared(row, shown),
        prior: earlier.flatMap((period) => period.filter((prior) => prior.segment_name === row.segment_name).map((prior) => ({ period: periodLabel(prior), ...shared(prior, period) }))),
      })),
    },
  };
}

const QUALITY_UNITS: Readonly<Record<QualityUnit, DossierUnit>> = {
  days: "number", days_delta: "number", percent: "percent", percentage_points: "percentage_points", currency: "currency", multiple: "multiple",
};

// Each figure's entry label, by the last key of its path.
const QUALITY_LABELS: Readonly<Record<string, string>> = {
  dso: "DSO", dio: "DIO", dpo: "DPO", ccc: "Cash conversion cycle",
  dso_yoy_days: "DSO YoY change", dio_yoy_days: "DIO YoY change", dpo_yoy_days: "DPO YoY change", ccc_yoy_days: "CCC YoY change",
  sloan_accruals: "Sloan accruals", fcf_less_sbc: "FCF less SBC", fcf_less_sbc_yield: "FCF less SBC yield",
  incremental_operating_margin: "Incremental operating margin", rule_of_40: "Rule of 40",
  deferred_rev_vs_rev_spread: "Deferred revenue (or RPO) growth less revenue growth", rd_pct_revenue: "R&D % of revenue", sga_pct_revenue: "SG&A % of revenue",
  enterprise_value: "Enterprise value (full bridge)", total_debt: "Total debt (EV bridge)", cash_and_investments: "Cash and investments (EV bridge)",
  preferred_stock: "Preferred stock", noncontrolling_interest: "Noncontrolling interest",
  net_debt_to_ebitda: "Net debt / EBITDA", interest_coverage: "Interest coverage",
};

// Every computed figure of the section's data, with its path, in the data's own order.
function qualityFigures(node: unknown, path = ""): Array<readonly [string, QualityValue]> {
  if (node === null || typeof node !== "object" || Array.isArray(node)) return [];
  if ("numeric_value" in node) return [[path, node as QualityValue]];
  return Object.entries(node).flatMap(([key, child]) => qualityFigures(child, path ? `${path}.${key}` : key));
}

// The data with each figure's display replaced, for the markdown.
function redisplayed(node: unknown, display: (path: string) => string, path = ""): unknown {
  if (node === null || typeof node !== "object" || Array.isArray(node)) return node;
  if ("numeric_value" in node) return { ...node, display: display(path) };
  return Object.fromEntries(Object.entries(node).map(([key, child]) => [key, redisplayed(child, display, path ? `${path}.${key}` : key)]));
}

/** accounting-quality.ts over the filed rows, each figure an entry on its operands; a figure resting on market cap also rests on the valuation's. */
function accountingQualitySection(read: CompanyRead, rows: ReadonlyArray<FactRow>, valuation: SectionStatus<ValuationData>, company: Company, book: Book): SectionStatus<AccountingQualitySection> {
  const capId = valuation.status === "ok" ? valuation.data.values.market_cap : undefined;
  const cap = capId === undefined ? undefined : book.entries.get(capId) as DerivedEntry;
  const computed = computeAccountingQuality({
    rows,
    market_cap: cap && read.price.status === "ok" ? { value: cap.numeric_value, currency: read.price.data.currency, price_date: read.price.data.trade_date } : null,
    ...(valuation.status === "ok" && valuation.data.ltm_ev_balance_date ? { ev_balance_date: valuation.data.ltm_ev_balance_date } : {}),
    ...(read.balance_presence ? { balance_presence: read.balance_presence } : {}),
    ...(read.balance_faces ? { balance_faces: read.balance_faces } : {}),
  });
  if (computed.status !== "ok") return computed;
  const data = computed.data;
  const bridge = data.credit_and_ev.full_ev_bridge;
  const byId = new Map(rows.map((row) => [row.fact_id, row]));
  const ids: Record<string, string> = {};
  for (const [path, figure] of qualityFigures(data)) {
    const key = path.slice(path.lastIndexOf(".") + 1);
    if (key === "market_cap" && capId !== undefined) {
      ids[path] = capId;
      continue;
    }
    const own = derivedProvenance(figure.operand_fact_ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])), figure.proof_source_ids);
    const onCap = cap !== undefined && (key === "fcf_less_sbc_yield" || key === "enterprise_value");
    ids[path] = book.derivedEntry({
      kind: "derived", company: company.label, issuer_id: company.issuer_id, label: figure.label ?? QUALITY_LABELS[key] ?? key, period: figure.period,
      period_end: path.startsWith("working_capital.") ? data.working_capital.period_end
        : path.startsWith("credit_and_ev.full_ev_bridge.") && bridge.kind === "value" ? bridge.balance_date
        : data.period_end,
      value_text: figure.display, numeric_value: decimalText(figure.value), unit: QUALITY_UNITS[figure.unit], formula: figure.formula, primary_fact_id: null,
      ...own,
      ...(onCap ? {
        operand_fact_ids: [...new Set([...own.operand_fact_ids, ...cap.operand_fact_ids])],
        source_ids: [...new Set([...own.source_ids, ...cap.source_ids])],
        bindings: [...new Map([...own.bindings, ...cap.bindings].map((binding) => [binding.fact_id, binding])).values()],
      } : {}),
    });
  }
  return { status: "ok", data: { data, ids } };
}

function accountingQualityLines(section: AccountingQualitySection, tagged: (id: string) => string | null): string[] {
  const figures = qualityFigures(section.data);
  const display = (path: string) => tagged(section.ids[path]!)!;
  const data = redisplayed(section.data, display) as AccountingQualityData;
  // A warning quotes its figure: the quote carries the figure's tag.
  const warnings = section.data.warnings.map((warning) => {
    const [path, figure] = figures.find(([each]) => each.endsWith(`.${warning.metric}`)) ?? [];
    return path === undefined ? warning : { ...warning, message: warning.message.replace(figure!.display, display(path)) };
  });
  return accountingQualityMarkdown({ ...data, warnings });
}

function performanceSection(read: PerfRead, company: Company, book: Book, charts: ReadonlyArray<Record<string, unknown>>): SectionStatus<PerformanceData> {
  const series = (metric: string) => {
    const figure = read.figures.find((entry) => entry.metric === metric);
    if (!figure?.series_ref) return null;
    const spec = specOf(charts, figure.series_ref);
    return book.series({
      kind: "series", series_ref: figure.series_ref, source_ids: figure.source_ids, series_spec: spec ?? {}, company: company.label, issuer_id: company.issuer_id,
      label: metric === "Price return" ? "Year-to-date price return" : "Last close", period: figure.period ?? "year to date", value_text: figure.value,
      // The chart's return is a fraction; the entry, like its label, is in percent.
      numeric_value: numericOf(figure, metric === "Price return"), unit: metric === "Price return" ? "percent" : "per_share",
      ...(metric === "Last close" ? { end_close_text: figure.value } : {}),
    });
  };
  const notes = read.gap === null ? [] : [read.gap];
  let oneYear: string | null = null;
  if (read.one_year !== null) {
    const growth = growthPercent(rational(read.one_year.end_close)!, rational(read.one_year.start_close)!);
    if (growth !== null) {
      oneYear = book.derived({ company, label: "One-year price return (split-adjusted closes)", period: `${read.one_year.start_date} close to ${read.one_year.end_date} close`, value: growth, unit: "percent",
        formula: "(end close − start close) / start close", primary: null, operands: [], sources: [read.one_year.source_id] });
    }
  } else notes.push("A one-year return is not shown: no current close with one from a year earlier is stored.");
  const ytd = series("Price return");
  const close = series("Last close");
  return ytd === null && close === null && oneYear === null ? { status: "not_on_file" } : { status: "ok", data: { ytd_return: ytd, last_close: close, one_year_return: oneYear, notes } };
}

/** A chart figure's exact value: a return, a fraction, in percent. */
export function numericOf(figure: Pick<PerfFigure, "quantity">, percent: boolean): string {
  const value = figure.quantity === undefined ? null : rational(String(figure.quantity.value));
  return value === null ? "" : decimalText(percent ? mul(value, HUNDRED)! : value);
}

function specOf(blocks: ReadonlyArray<Record<string, unknown>>, seriesRef: string): Record<string, unknown> | undefined {
  for (const block of blocks) {
    const specs = Array.isArray(block.provenance_series_specs) ? block.provenance_series_specs as Array<Record<string, unknown>> : [];
    const spec = specs.find((entry) => entry.series_ref === seriesRef);
    if (spec) return spec;
  }
  return undefined;
}

const usd = (value: number) => `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const releaseNumber = (value: number, unit: string) => (unit === "percent" ? `${value}%` : unit === "usd_per_share" || Math.abs(value) < 1000 ? usd(value) : displayValue(rational(String(value))!, "currency"));

function guidanceSection(read: GuidanceRead, company: Company, book: Book): SectionStatus<GuidanceData> {
  const { rows, hit_rates } = read.record;
  if (rows.length === 0) return { status: "not_on_file" };
  const lines = rows.map((row) => {
    const unit = row.unit;
    const guide = row.guided.low === row.guided.high ? releaseNumber(row.guided.low, unit) : `${releaseNumber(row.guided.low, unit)} to ${releaseNumber(row.guided.high, unit)}`;
    const claim = row.guided.source.claim_id ? read.claims.get(row.guided.source.claim_id) : undefined;
    const tag = claim ? ` [${book.claim(claim, company, "guidance")}]` : "";
    const actual = row.actual ? `reported ${releaseNumber(row.actual.value, unit)}` : "not yet reported";
    const outcome = row.outcome === "not_comparable" ? `not comparable (${row.reason?.replaceAll("_", " ")})` : row.outcome.replaceAll("_", " ");
    return `${row.quarter_end ? `quarter ended ${row.quarter_end}` : "next quarter"}: ${row.metric.replaceAll("_", " ")} (${row.basis === "gaap" ? "GAAP" : "non-GAAP"}) guided ${guide}${tag}, ${actual}: ${outcome}`;
  });
  const summary = hit_rates.map((rate) => `${rate.metric.replaceAll("_", " ")} (${rate.basis === "gaap" ? "GAAP" : "non-GAAP"}): met or beat ${rate.hits} of ${rate.compared} guides`);
  return { status: "ok", data: { rows: lines, summary } };
}

function nonGaapSection(history: NonGaapHistory, company: Company, book: Book): SectionStatus<NonGaapData> {
  const quarters = history.quarters.filter((quarter) => quarter.reconciled).slice(0, HISTORY_QUARTERS);
  if (quarters.length === 0) return { status: "not_on_file" };
  const ids = quarters.flatMap((quarter) => {
    const entry = (label: string, value: number, unit: DossierUnit, formula: string) =>
      book.derived({ company, label, period: `quarter ended ${quarter.quarter_end}`, period_end: quarter.quarter_end, value: rational(String(value))!, unit, formula: `${formula} (earnings release filed ${quarter.filed_on})`, primary: null, operands: [], sources: [quarter.source_id] });
    return [
      ...(quarter.eps ? [entry("Non-GAAP minus GAAP diluted EPS", quarter.eps.spread, "per_share", `non-GAAP ${quarter.eps.non_gaap} − GAAP ${quarter.eps.gaap}`)] : []),
      ...(quarter.operating_margin ? [entry("Non-GAAP minus GAAP operating margin", quarter.operating_margin.spread.value, "percentage_points", `non-GAAP ${quarter.operating_margin.non_gaap_pct}% − GAAP ${quarter.operating_margin.gaap_pct}%`)] : []),
      ...(quarter.sbc?.share_pct != null ? [entry("Stock-based compensation share of non-GAAP net income", quarter.sbc.share_pct, "percent", "stock-based compensation added back / non-GAAP net income")] : []),
    ];
  });
  const recurring = history.categories.filter((category) => category.recurring).map((category) => `${category.label} (in ${category.quarters} of ${category.of} quarters)`);
  return ids.length === 0 && recurring.length === 0 ? { status: "not_on_file" } : { status: "ok", data: { quarters: ids, recurring } };
}

function insiderEntry(row: InsiderRow, company: Company, book: Book): string {
  const action = row.transaction_type === "buy" ? "bought" : row.transaction_type === "sell" ? "sold" : row.transaction_type;
  return book.derived({
    company, label: `${row.insider_name} (${row.insider_role}) ${action} ${Number(row.shares).toLocaleString("en-US")} shares${row.price ? ` at $${row.price}` : ""}`,
    period: `on ${row.transaction_date}`, period_end: row.transaction_date, value: rational(row.value)!, unit: "currency", formula: "Form 4 transaction value", primary: null, operands: [], sources: [row.source_id],
    label_figures: [
      { numeric_value: row.shares, unit: "shares", value_text: displayValue(rational(row.shares)!, "shares") },
      ...(row.price ? [{ numeric_value: row.price, unit: "per_share" as const, value_text: displayValue(rational(row.price)!, "per_share") }] : []),
    ],
  });
}

function holdersSection(rows: ReadonlyArray<HolderRow>, company: Company, book: Book): SectionStatus<HoldersData> {
  if (rows.length === 0) return { status: "not_on_file" };
  return {
    status: "ok",
    data: {
      filing_period: rows[0]!.filing_period,
      ids: rows.map((row) => book.derived({
        company, label: `${row.filer_name}: ${displayValue(rational(row.shares)!, "shares")}`, period: `13F for the period ended ${row.filing_period}`, period_end: row.filing_period,
        value: rational(row.value_usd)!, unit: "currency", formula: `Form 13F position value, filed ${row.filing_date}`, primary: null, operands: [], sources: [row.source_id],
        label_figures: [{ numeric_value: row.shares, unit: "shares", value_text: displayValue(rational(row.shares)!, "shares") }],
      })),
    },
  };
}

/** The consensus changes shown, in calendar days before the latest capture, each against the latest capture up to CONSENSUS_BASELINE_DAYS earlier still. */
export const CONSENSUS_CHANGE_DAYS = [30, 60, 90] as const;
export const CONSENSUS_BASELINE_DAYS = 10;

const CONSENSUS_UNITS: Readonly<Record<string, DossierUnit>> = { usd_per_share: "per_share", percent: "percent", usd: "currency", recommendation_1_to_5: "number" };
// A change in a percent is in percentage points; a target price's is per share, so cents show.
const CONSENSUS_CHANGE_UNITS: Readonly<Record<string, DossierUnit>> = { usd_per_share: "per_share", percent: "percentage_points", usd: "per_share", recommendation_1_to_5: "number" };
// Finviz states these for "next Q", "this Y" or "next Y", which roll forward, so two captures compare only when both name the same fiscal period.
const ROLLING_FIELDS = new Set(["eps_next_q", "eps_next_y", "eps_growth_this_y", "eps_growth_next_y"]);
const GROWTH_FIELDS = new Set(["eps_growth_this_y", "eps_growth_next_y", "eps_growth_next_5y"]);

// A capture whose value is not a number ("-" for none) states nothing, so it is left out, never read as zero.
export const consensusValue = (row: ConsensusRow) => rational(row.raw_value.replace(/[%,$\s]/gu, ""));
const consensusLabel = (row: ConsensusRow) => `${row.raw_label}${row.fiscal_period ? ` (${row.fiscal_period})` : ""}`;
const newestCapture = (a: ConsensusRow, b: ConsensusRow) =>
  b.captured_on.localeCompare(a.captured_on) || a.field_key.localeCompare(b.field_key) || a.source_id.localeCompare(b.source_id) || a.capture_id.localeCompare(b.capture_id);

type ConsensusContext = Readonly<{
  company: Company;
  book: Book;
  years: ReadonlyArray<Period>;
  basis: SplitBasis;
  splits: CompanyRead["splits"];
  revenue_growth: string | undefined;
  required_growth: string | undefined;
}>;

function consensusSection(captures: ReadonlyArray<ConsensusRow>, context: ConsensusContext): SectionStatus<ConsensusData> {
  const { company, book } = context;
  const rows = [...captures].sort(newestCapture);
  const latest = rows[0]?.captured_on;
  if (latest === undefined) return { status: "not_on_file" };
  const splits = context.splits?.status === "ok" && splitHistoryCovers(context.splits.checked_at, latest, context.basis.zone) ? context.splits.splits : null;
  const named = (id: string) => {
    const entry = book.entries.get(id) as DerivedEntry;
    return `${entry.label}, ${entry.period}: ${entry.value_text} [${id}]`;
  };
  const windows = CONSENSUS_CHANGE_DAYS.map((days) => {
    const to = shiftDate(latest, -days);
    const from = shiftDate(to, -CONSENSUS_BASELINE_DAYS);
    return { days, from, to, captured: rows.some((row) => row.captured_on <= to && row.captured_on >= from) };
  });
  const change = (row: ConsensusRow, value: ExactRational, from: IsoDate, to: IsoDate): string => {
    const own = rows.filter((other) => other.field_key === row.field_key && other.source_id === row.source_id);
    const day = own.find((other) => other.captured_on <= to && other.captured_on >= from)?.captured_on;
    if (day === undefined) return `not shown: none captured from ${from} to ${to}`;
    const then = own.filter((other) => other.captured_on === day);
    const prior = then.length === 1 ? consensusValue(then[0]!) : null;
    if (prior === null) return `not shown: no single figure was captured on ${day}`;
    if (ROLLING_FIELDS.has(row.field_key) && (row.fiscal_period === null || row.fiscal_period !== then[0]!.fiscal_period)) {
      return row.fiscal_period !== null && then[0]!.fiscal_period !== null
        ? `not shown: on ${day} it covered ${then[0]!.fiscal_period}`
        : "not shown: the fiscal period it covers is not named on both captures";
    }
    // Each capture is on its own day's share count, and Finviz does not say when it restates for a split, so a split on either day counts.
    if (CONSENSUS_CHANGE_UNITS[row.unit] === "per_share") {
      if (splits === null) return `not shown: the split history is not verified through ${latest}`;
      if (splits.some((split) => split.execution_date >= day && split.execution_date <= latest)) return `not shown: a stock split executed from ${day} to ${latest}`;
    }
    const id = book.derived({
      company, label: `Change in analyst consensus: ${consensusLabel(row)}`, period: `captured ${day} to ${latest}`,
      value: subtractRationals(value, prior)!, unit: CONSENSUS_CHANGE_UNITS[row.unit] ?? "number",
      formula: `attributed consensus captured ${latest} − captured ${day} (${row.field_key})`, primary: null, operands: [], sources: [row.source_id],
    });
    return `since ${day}: ${(book.entries.get(id) as DerivedEntry).value_text} [${id}]`;
  };
  const shown = rows.filter((row) => row.captured_on === latest).flatMap((row) => {
    const value = consensusValue(row);
    if (value === null) return [];
    const id = book.derived({
      company, label: `Analyst consensus: ${consensusLabel(row)}`, period: `captured ${row.captured_on}`,
      value, unit: CONSENSUS_UNITS[row.unit] ?? "number", formula: `attributed consensus as captured (${row.field_key}); never a model input`, primary: null, operands: [], sources: [row.source_id],
    });
    const changes = windows.flatMap(({ days, from, to, captured }) => (captured ? [`${days}-day change ${change(row, value, from, to)}`] : []));
    return [{ row, value, id, line: [named(id), ...changes].join("; ") }];
  });
  if (shown.length === 0) return { status: "not_on_file" };
  const gaps = windows.filter(({ captured }) => !captured).map(({ days, from, to }) => `No ${days}-day change: no capture on file from ${from} to ${to}.`);
  return {
    status: "ok",
    data: { lines: [...shown.map(({ line }) => line), ...gaps], growth: growthLines(shown.filter(({ row }) => GROWTH_FIELDS.has(row.field_key)), context, named), ids: Object.fromEntries(shown.map(({ row, id }) => [row.capture_id, id])) },
  };
}

// Reported growth, consensus growth and the growth the price requires, side by side, and the gap
// between consensus EPS growth and reported EPS growth when consensus names the fiscal year after the latest reported.
function growthLines(
  consensus: ReadonlyArray<Readonly<{ row: ConsensusRow; value: ExactRational; id: string }>>,
  { company, book, years, basis, revenue_growth, required_growth }: ConsensusContext,
  named: (id: string) => string,
): string[] {
  if (consensus.length === 0) return [];
  const [latest] = years;
  const prior = latest && years.find((year) => endsStepsApart(latest.end, year.end, 12));
  const [now, then] = [latest?.facts.get("eps_diluted"), prior?.facts.get("eps_diluted")];
  const [nowEps, thenEps] = [now, then].map((row) => (row === undefined ? null : basis.restateFact(row, "per_share")));
  const sameCurrency = (now?.currency ?? "").trim().toUpperCase() === (then?.currency ?? "").trim().toUpperCase();
  // Diluted EPS filed for continuing operations (#875) grows only against the same scope, and names it.
  const [nowScopes, thenScopes] = [conceptScopesOf([now]), conceptScopesOf([then])];
  const epsName = (scopes: ReadonlyArray<string>) => (scopes.length > 0 ? figureLabel("eps_diluted", scopes)! : "diluted EPS");
  const sameScope = nowScopes.join() === thenScopes.join();
  const growth = nowEps?.status === "ok" && thenEps?.status === "ok" && sameCurrency && sameScope ? growthPercent(nowEps.value, thenEps.value) : null;
  const eps = growth === null ? undefined : book.derived({
    company, label: `${nowScopes.length > 0 ? epsName(nowScopes) : "Diluted EPS"} growth vs ${prior!.label}`, period: latest!.label, period_end: latest!.end, value: growth, unit: "percent",
    formula: "(diluted EPS − diluted EPS a year earlier) / diluted EPS a year earlier, both on the cutoff's split basis, matched by period end", primary: now!, operands: [now!, then!],
  });
  const lines = [
    ...[revenue_growth, eps].flatMap((id) => (id === undefined ? [] : [`Reported: ${named(id)}`])),
    ...consensus.map(({ id }) => `Attributed consensus: ${named(id)}`),
    ...(required_growth === undefined ? [] : [`Required by the price: ${named(required_growth)}`]),
  ];
  if (growth === null) {
    return [...lines, now !== undefined && then !== undefined && !sameScope
      ? `No gap to consensus: ${latest!.label} ${epsName(nowScopes)} and ${prior!.label} ${epsName(thenScopes)} are not on one scope.`
      : "No gap to consensus: diluted EPS growth for the latest fiscal year is not on file on one split basis."];
  }
  const nextYear = now!.fiscal_year === null ? null : `FY${now!.fiscal_year + 1}`;
  const next = consensus.find(({ row }) => nextYear !== null && row.fiscal_period === nextYear);
  if (next === undefined) return [...lines, `No gap to consensus: no consensus EPS growth on file names the fiscal year after ${latest!.label}.`];
  const gap = book.derived({
    company, label: `Attributed consensus EPS growth for ${nextYear} minus reported ${epsName(nowScopes)} growth for ${latest!.label}`, period: `consensus captured ${next.row.captured_on}`,
    value: subtractRationals(next.value, growth)!, unit: "percentage_points",
    formula: `${next.row.raw_label} (${next.row.field_key}, as captured; Finviz does not state its EPS basis) − ${epsName(nowScopes)} growth vs ${prior!.label}`,
    primary: null, operands: [now!, then!], sources: [next.row.source_id],
  });
  return [...lines, `Gap: ${named(gap)}`];
}

export const MAX_COMPARED = 5;
const CALENDAR_DAYS_APART = 45;

type Picker = (company: CompanyDossier) => string | undefined;

const latestYear = (company: CompanyDossier) => (company.annual_financials.status === "ok" ? company.annual_financials.data[0] : undefined);
const latestQuarter = (company: CompanyDossier) => (company.quarterly_financials.status === "ok" ? company.quarterly_financials.data[0] : undefined);
const valuationOf = (company: CompanyDossier) => (company.valuation.status === "ok" ? company.valuation.data : undefined);
const yearly = (metric: PeriodMetric): Picker => (company) => latestYear(company)?.values[metric];
const quarterly = (metric: PeriodMetric): Picker => (company) => latestQuarter(company)?.values[metric];
const valued = (metric: ValuationMetric): Picker => (company) => valuationOf(company)?.values[metric];
const reversed = (key: "required_growth" | "base_rate"): Picker => (company) => {
  const reverse = valuationOf(company)?.reverse_dcf;
  return reverse?.kind === "value" ? reverse[key] ?? undefined : undefined;
};
const performed = (key: "ytd_return" | "one_year_return"): Picker => (company) =>
  (company.price_performance.status === "ok" ? company.price_performance.data[key] ?? undefined : undefined);

const YEAR_COMPARED: ReadonlyArray<readonly [PeriodMetric, string]> = [
  ["revenue", "revenue"], ["revenue_growth_yoy", "revenue YoY"], ["gross_margin", "gross margin"], ["operating_margin", "operating margin"], ["net_margin", "net margin"],
  ["free_cash_flow", "FCF"], ["fcf_conversion", "FCF conversion"], ["sbc_share_of_fcf", "SBC/FCF"], ["net_cash", "net cash"], ["total_debt", "total debt"],
];
const QUARTER_COMPARED: ReadonlyArray<readonly [PeriodMetric, string]> = [["revenue", "revenue"], ["revenue_growth_yoy", "revenue YoY"], ["gross_margin", "gross margin"], ["operating_margin", "operating margin"]];
const VALUE_COMPARED: ReadonlyArray<readonly [name: string, pick: Picker, named?: true]> = [
  ["Market cap", valued("market_cap")], ["Enterprise value", valued("enterprise_value")], ["EV/FCF", valued("ev_to_fcf")], ["EV/EBIT", valued("ev_to_ebit")], ["EV/Revenue", valued("ev_to_revenue")], ["P/E", valued("pe")],
  ["Reverse DCF implied FCF growth", reversed("required_growth")], ["Historical windows meeting implied growth", reversed("base_rate"), true],
  ["YTD return", performed("ytd_return")], ["1Y return", performed("one_year_return")],
];

const comparableBasis = (entry: NumericEntry): string | null => {
  if (entry.kind !== "series") return entry.kind === "derived" ? (entry.concept_scopes ?? []).join(" ") : "";
  const window = entry.series_spec.window as Readonly<Record<string, unknown>> | undefined;
  const basis = [window?.baseline_date, window?.end_date, entry.series_spec.adjustment_basis];
  return basis.every((part) => typeof part === "string") ? basis.join(" ") : null;
};

const SPREADS: ReadonlyArray<readonly [name: string, scope: string | null, unit: DossierUnit, pick: Picker]> = [
  ["Operating margin spread", "latest FY", "percentage_points", yearly("operating_margin")],
  ["Gross margin spread", "latest FY", "percentage_points", yearly("gross_margin")],
  ["Net margin spread", "latest FY", "percentage_points", yearly("net_margin")],
  ["Revenue YoY spread", "latest FY", "percentage_points", yearly("revenue_growth_yoy")],
  ["Operating margin spread", "latest quarter", "percentage_points", quarterly("operating_margin")],
  ["EV/FCF spread", null, "multiple", valued("ev_to_fcf")],
  ["EV/EBIT spread", null, "multiple", valued("ev_to_ebit")],
  ["EV/Revenue spread", null, "multiple", valued("ev_to_revenue")],
  ["P/E spread", null, "multiple", valued("pe")],
  ["YTD return spread", null, "percentage_points", performed("ytd_return")],
];

function comparisonSection(companies: ReadonlyArray<CompanyDossier>, prior: ComparisonSection | undefined, book: Book): ComparisonSection | undefined {
  if (companies.length < 2 || companies.length > MAX_COMPARED) return undefined;
  const [base, ...others] = companies;
  const held = new Map((prior?.spreads ?? []).map((pair) => [pair.issuer_id, pair]));
  return { spreads: others.map((other) => held.get(other.issuer_id) ?? { issuer_id: other.issuer_id, ids: spreadsOf(base!, other, book) }) };
}

function spreadsOf(base: CompanyDossier, other: CompanyDossier, book: Book): string[] {
  const readSide = (company: CompanyDossier, pick: Picker) => {
    const id = pick(company);
    const entry = id === undefined ? undefined : book.entries.get(id);
    if (entry === undefined || entry.kind === "claim") return null;
    const value = rational(entry.numeric_value);
    return value === null ? null : { company: company.company, year: latestYear(company), entry, value, basis: comparableBasis(entry) };
  };
  return SPREADS.flatMap(([name, scope, unit, pick]) => {
    const first = readSide(base, pick);
    const second = readSide(other, pick);
    if (first === null || second === null || first.basis === null || first.basis !== second.basis) return [];
    const endOf = (side: typeof first) => (side.entry.kind === "series" ? undefined : side.entry.period_end ?? (scope === null ? side.year?.period_end : undefined));
    const firstEnd = endOf(first);
    const secondEnd = endOf(second);
    if (firstEnd != null && secondEnd != null && Math.abs(dayNumber(firstEnd) - dayNumber(secondEnd)) > CALENDAR_DAYS_APART) return [];
    const [high, low] = compareRationals(first.value, second.value) >= 0 ? [first, second] : [second, first];
    const periodOf = (side: typeof high) => {
      if (side.entry.kind === "series") return side.entry.period;
      if (side.entry.period_end) return `${side.entry.period} (ended ${side.entry.period_end})`;
      return side.year ? `${side.entry.period}, ${side.year.period} ended ${side.year.period_end}` : side.entry.period;
    };
    return [book.spread({
      company: { issuer_id: base.issuer_id, label: `${high.company} vs ${low.company}` },
      label: `${name} (${high.company} minus ${low.company}${scope ? `, ${scope}` : ""})`,
      period: periodOf(high) === periodOf(low) ? periodOf(high) : `${high.company} ${periodOf(high)} vs ${low.company} ${periodOf(low)}`,
      value: subtractRationals(high.value, low.value)!, unit,
      formula: `${high.company} ${high.entry.label}, ${high.entry.period} − ${low.company} ${low.entry.label}, ${low.entry.period}`,
      operands: [high.entry, low.entry],
    })];
  });
}

function calendarWarning(companies: ReadonlyArray<CompanyDossier>): string | null {
  const latest = companies.map((company) => ({ company: company.company, year: latestYear(company), quarter: latestQuarter(company) }));
  const spanOf = (dates: ReadonlyArray<IsoDate | undefined>) => {
    const days = dates.flatMap((date) => (date === undefined ? [] : [dayNumber(date)]));
    return days.length < 2 ? 0 : Math.max(...days) - Math.min(...days);
  };
  const apart = ([["latest fiscal years", spanOf(latest.map((end) => end.year?.period_end))], ["latest quarters", spanOf(latest.map((end) => end.quarter?.period_end))]] as const)
    .filter(([, days]) => days > CALENDAR_DAYS_APART)
    .map(([what, days]) => `${what} end about ${Math.round((days * 12) / 365)} months apart`);
  if (apart.length === 0) return null;
  const ended = (row: PeriodRow | undefined) => (row ? `${row.period} ended ${row.period_end}` : "unknown");
  const listed = latest.map((end) => `${end.company} latest fiscal year ${ended(end.year)}, latest quarter ${ended(end.quarter)}`);
  return `Fiscal calendars differ: ${listed.join("; ")}. The ${apart.join(" and ")}, so compare periods by end date, never by label.`;
}

// The figure a scoped derived entry was taken from: P/E's diluted EPS (#875), or any other's free cash flow (#731, #743).
// ponytail: no entry reads both EPS and a cash flow figure; name both once one does.
function scopedFigure(scopes: ReadonlyArray<ConceptScopeV1["kind"]>): string {
  return figureLabel(scopes.includes("continuing_operations_eps") ? "eps_diluted" : "free_cash_flow", scopes)!;
}

function comparisonMarkdown(companies: ReadonlyArray<CompanyDossier>, comparison: ComparisonSection, entries: ReadonlyMap<string, DossierEntry>, tagged: (id: string) => string | null): string[] {
  const idCell = (pick: Picker, named?: true) => (company: CompanyDossier) => {
    const id = pick(company);
    if (id === undefined) return null;
    const entry = entries.get(id);
    const scopes = entry?.kind === "derived" ? entry.concept_scopes : undefined;
    const shown = scopes ? `${tagged(id)} (${scopedFigure(scopes)})` : tagged(id);
    return named && entry?.kind === "derived" ? `${entry.label}: ${shown}` : shown;
  };
  const periodCell = (row: PeriodRow | undefined) => (row === undefined ? null : `${row.period} (${row.period_end})`);
  const rows: ReadonlyArray<readonly [string, (company: CompanyDossier) => string | null]> = [
    ["Latest FY", (company) => periodCell(latestYear(company))],
    ...YEAR_COMPARED.map(([metric, name]) => [`Latest FY ${name}`, idCell(yearly(metric))] as const),
    ["Latest quarter", (company) => periodCell(latestQuarter(company))],
    ...QUARTER_COMPARED.map(([metric, name]) => [`Latest quarter ${name}`, idCell(quarterly(metric))] as const),
    ...VALUE_COMPARED.map(([name, pick, named]) => [name, idCell(pick, named)] as const),
  ];
  const table = rows.flatMap(([name, cell]) => {
    const cells = companies.map(cell);
    return cells.every((text) => text === null) ? [] : [`| ${name} | ${cells.map((text) => text ?? "—").join(" | ")} |`];
  });
  const warning = calendarWarning(companies);
  const spreads = comparison.spreads.flatMap((pair) => pair.ids).flatMap((id) => {
    const entry = entries.get(id);
    if (entry?.kind !== "derived") return [];
    const scope = entry.concept_scopes ? ` (${scopedFigure(entry.concept_scopes)})` : "";
    const period = entry.period ? ` (${entry.period})` : "";
    return [`- ${entry.label}${scope}: ${tagged(id)}${period}`];
  });
  return [
    "## Side-by-side comparison",
    ...(warning ? [`- ${warning}`] : []),
    "",
    `| Metric | ${companies.map((company) => company.company).join(" | ")} |`,
    `| --- |${" --- |".repeat(companies.length)}`,
    ...table,
    ...(spreads.length > 0 ? ["", ...spreads] : []),
  ];
}

// ---------------------------------------------------------------------------
// Markdown

const METRIC_LABELS: Readonly<Record<PeriodMetric, string>> = {
  revenue: "revenue", gross_profit: "gross profit", operating_income: "operating income", net_income: "net income",
  operating_cash_flow: "OCF", capex: "capex", free_cash_flow: "FCF", sbc: "SBC", eps_diluted: "diluted EPS",
  gross_margin: "gross margin", operating_margin: "operating margin", net_margin: "net margin", revenue_growth_yoy: "revenue YoY",
  fcf_conversion: "FCF/consolidated net income", cash: "cash", total_debt: "debt", net_cash: "net cash", diluted_shares: "diluted shares", sbc_share_of_fcf: "SBC/FCF",
  dividends_paid: "dividends", share_repurchases: "buybacks",
};

// A figure filed in a concept scope shows it, so it never reads as the reviewed concept's (#731): its own label, or for a
// payout line, which every fiscal year repeats, that scope in short (#910).
const SCOPED_LABELS: Readonly<Partial<Record<PeriodMetric, string | null>>> = {
  operating_cash_flow: null, capex: null, free_cash_flow: null, eps_diluted: null,
  dividends_paid: "dividends (all classes)", share_repurchases: "buybacks (all equity)",
};

const SECTION_NAMES: ReadonlyArray<readonly [keyof CompanyDossier, string]> = [
  ["profile", "profile"], ["quarterly_financials", "quarterly financials"], ["annual_financials", "annual financials"], ["change_grid", "change grid"], ["returns_on_capital", "returns on capital"], ["reinvestment_profile", "reinvestment profile"], ["financial_bridges", "financial bridges"], ["accounting_quality", "accounting quality"], ["valuation", "valuation"],
  ["segments", "segments"], ["geographic_revenue", "geographic revenue"], ["price_performance", "price performance"], ["guidance_record", "guidance record"], ["non_gaap", "non-GAAP reconciliations"],
  ["insiders", "insider trades"], ["holders", "13F holders"], ["events", "8-K events"], ["filing_claims", "10-K claims and earnings-release commentary"], ["consensus", "analyst consensus"],
  ["price_move", "price move split"], ["floor_math", "floor math"], ["margin_history", "margin and ROIC history"], ["earnings_reactions", "earnings-day reactions"],
  ["market_structure", "market structure"],
];

export function renderComparisonMarkdown(dossier: TurnDossier): string | null {
  if (!dossier.comparison || dossier.companies.length < 2 || dossier.companies.length > MAX_COMPARED) return null;
  const tagged = (id: string | undefined) => {
    if (id === undefined) return null;
    const entry = dossier.entries.get(id)!;
    return entry.kind === "claim" ? `"${entry.text}" [${id}]` : `${entry.value_text} [${id}]`;
  };
  return `${comparisonMarkdown(dossier.companies, dossier.comparison, dossier.entries, tagged).join("\n")}\n`;
}

/** The dossier as a writer reads it: every value and claim tagged with its entry id; sections not on file folded into one line per company. */
export function renderDossierMarkdown(dossier: TurnDossier): string {
  const tagged = (id: string | undefined) => {
    if (id === undefined) return null;
    const entry = dossier.entries.get(id)!;
    return entry.kind === "claim" ? `"${entry.text}" [${id}]` : `${entry.value_text} [${id}]`;
  };
  const named = (id: string) => {
    const entry = dossier.entries.get(id)!;
    return entry.kind === "claim" ? tagged(id)! : `${entry.label}, ${entry.period}: ${tagged(id)}`;
  };
  const out = [`# Company dossier, as of ${dossier.as_of.slice(0, 10)}`, "", "Every value and quote carries its tag. Cite a figure by writing it followed by its tag, as `$62.10B [F1]`; cite a claim inline after a paraphrase or quote it after a colon with its tag, as `[C1]`."];
  for (const company of dossier.companies) {
    out.push("", `## ${company.company}`);
    const sections = company as unknown as Record<string, SectionStatus<unknown>>;
    if (company.profile.status === "ok") {
      const p = company.profile.data;
      out.push(`${p.legal_name}${p.ticker ? ` (${p.ticker}${p.exchange ? `, ${p.exchange}` : ""})` : ""}${p.cik ? `, CIK ${p.cik}` : ""}${p.sector ? `, ${p.sector}` : ""}${p.industry ? ` / ${p.industry}` : ""}.`);
    }
    const periods = (title: string, section: SectionStatus<ReadonlyArray<PeriodRow>>) => {
      if (section.status !== "ok") return;
      out.push("", `### ${title}`);
      for (const row of section.data) {
        const cells = PERIOD_METRICS.flatMap((metric) => {
          const id = row.values[metric];
          if (!id) return [];
          const entry = dossier.entries.get(id)!;
          const scoped = metric in SCOPED_LABELS && entry.kind !== "claim" && entry.kind !== "series" && entry.label.includes("(");
          const label = scoped ? SCOPED_LABELS[metric] ?? entry.label : METRIC_LABELS[metric];
          return [`${label} ${tagged(id)}`];
        });
        out.push(`- ${row.period} (ended ${row.period_end}): ${cells.join("; ")}`);
      }
    };
    periods("Quarters (newest first)", company.quarterly_financials);
    periods("Fiscal years (newest first)", company.annual_financials);
    if (company.change_grid.status === "ok") out.push("", ...changeGridMarkdown(company.change_grid.data, tagged));
    if (company.returns_on_capital.status === "ok") out.push("", ...returnsOnCapitalMarkdown(company.returns_on_capital.data, named, tagged));
    if (company.reinvestment_profile.status === "ok") out.push("", ...reinvestmentProfileMarkdown(company.reinvestment_profile.data, named, tagged));
    if (company.margin_history.status === "ok") out.push("", ...marginHistoryMarkdown(company.margin_history.data, tagged));
    if (company.financial_bridges.status === "ok") out.push("", ...financialBridgesMarkdown(company.financial_bridges.data, named, tagged));
    if (company.accounting_quality.status === "ok") out.push("", ...accountingQualityLines(company.accounting_quality.data, tagged));
    if (company.valuation.status === "ok") {
      const v = company.valuation.data;
      out.push("", "### Valuation");
      for (const metric of VALUATION_METRICS) if (v.values[metric]) out.push(`- ${named(v.values[metric])}`);
      if (v.reverse_dcf.kind === "value") {
        out.push(`- ${named(v.reverse_dcf.todays_multiple)}`, `- ${named(v.reverse_dcf.required_growth)}`, `- Share change the solve applies: ${v.reverse_dcf.share_change}`);
        if (v.reverse_dcf.base_rate) out.push(`- Base rate: ${v.reverse_dcf.base_rate_note}: ${tagged(v.reverse_dcf.base_rate)}`);
        else if (v.reverse_dcf.base_rate_note) out.push(`- Base rate: ${v.reverse_dcf.base_rate_note}`);
        out.push(...reverseDcfCheckLines(v.reverse_dcf, named, tagged));
      } else out.push(`- Reverse DCF: ${v.reverse_dcf.text}`);
      out.push(...flagLines(v.flags, named));
      for (const note of v.notes) out.push(`- ${note}`);
      if (v.approximate) out.push(...approximateLines(v.approximate, named));
    }
    if (company.floor_math.status === "ok") out.push("", ...floorMathLines(company.floor_math.data, tagged));
    const operating = (share: SegmentShare) =>
      `${share.operating_income ? `, operating income ${tagged(share.operating_income)}` : ""}${share.operating_margin ? `, ${tagged(share.operating_margin)} operating margin` : ""}`;
    const breakdown = (title: string, history: string, section: SectionStatus<SegmentsData>) => {
      if (section.status !== "ok") return;
      const s = section.data;
      out.push("", `### ${title}, ${s.period}${s.period_count === 1 ? ` (only period on file; no prior ${history} history)` : ""}`);
      for (const row of s.rows) {
        const prior = row.prior.map((earlier) => `; ${earlier.period}: ${tagged(earlier.revenue)}${earlier.share ? `, ${tagged(earlier.share)}` : ""}${operating(earlier)}`).join("");
        out.push(`- ${row.name}: ${tagged(row.revenue)}${row.share ? `, ${tagged(row.share)} of revenue` : ""}${operating(row)}${prior}`);
      }
    };
    breakdown("Segments", "segment", company.segments);
    breakdown("Revenue by geography", "geographic", company.geographic_revenue);
    if (company.price_performance.status === "ok") {
      const p = company.price_performance.data;
      out.push("", "### Price performance");
      for (const id of [p.ytd_return, p.last_close, p.one_year_return]) if (id) out.push(`- ${named(id)}`);
      for (const note of p.notes) out.push(`- ${note}`);
    }
    if (company.market_structure.status === "ok") out.push("", ...marketStructureMarkdown(company.market_structure.data, tagged));
    if (company.price_move.status === "ok") {
      const move = company.price_move.data;
      out.push("", "### Price move split: TTM diluted EPS and trailing P/E (price = EPS × P/E, so the log shares sum to 100%)");
      if (move.kind === "declined") out.push(`- ${move.text}`);
      else {
        for (const window of move.windows) {
          const over = `Over ${window.years === 1 ? "1 year" : `${window.years} years`}`;
          if (window.kind === "declined") {
            out.push(`- ${over}: not split. ${window.text}`);
            continue;
          }
          const shares = window.eps_share && window.pe_share ? `; of the log move, EPS ${tagged(window.eps_share)} and P/E ${tagged(window.pe_share)}` : "; the price did not move, so there is no move to share out";
          out.push(`- ${over} (${window.start_date} close to the ${move.price_date} price; TTM EPS to ${window.ttm_start} and to ${move.ttm_end}): price ${tagged(window.price)}, from EPS ${tagged(window.eps)} compounded with P/E ${tagged(window.pe)}${shares}`);
        }
      }
    }
    if (company.earnings_reactions.status === "ok") out.push("", ...earningsReactionsMarkdown(company.earnings_reactions.data, tagged));
    if (company.guidance_record.status === "ok") {
      out.push("", "### Guidance record", ...company.guidance_record.data.rows.map((row) => `- ${row}`), ...company.guidance_record.data.summary.map((row) => `- ${row}`));
    }
    if (company.non_gaap.status === "ok") {
      out.push("", "### Non-GAAP vs GAAP", ...company.non_gaap.data.quarters.map((id) => `- ${named(id)}`));
      if (company.non_gaap.data.recurring.length > 0) out.push(`- Recurring add-backs: ${company.non_gaap.data.recurring.join("; ")}`);
    }
    const list = (title: string, section: SectionStatus<ReadonlyArray<string>>) => {
      if (section.status === "ok") out.push("", `### ${title}`, ...section.data.map((id) => `- ${named(id)}`));
    };
    list("Insider open-market trades of $100k or more, last 365 days", company.insiders);
    if (company.holders.status === "ok") out.push("", `### Top 13F holders, period ended ${company.holders.data.filing_period}`, ...company.holders.data.ids.map((id) => `- ${named(id)}`));
    list("8-K events, last 365 days", company.events);
    if (company.filing_claims.status === "ok") {
      const claims = company.filing_claims.data.map((id) => dossier.entries.get(id) as ClaimEntry);
      const quoted = (entry: ClaimEntry) => `- ${entry.period}: ${tagged(entry.id)}`;
      const released = claims.filter((entry) => entry.category.startsWith("management.explanation."));
      const filed = claims.filter((entry) => !released.includes(entry));
      if (filed.length > 0) out.push("", "### 10-K claims", ...filed.map(quoted));
      if (released.length > 0) out.push("", "### Earnings-release commentary (8-K Item 2.02 exhibits, not the 10-K)", ...released.map(quoted));
    }
    if (company.consensus.status === "ok") {
      const { lines, growth } = company.consensus.data;
      out.push("", "### Analyst consensus (attributed, latest capture within 7 days of the cutoff, with its changes since 30, 60 and 90 days earlier)", ...lines.map((line) => `- ${line}`));
      if (growth.length > 0) out.push("", "### Growth: reported, attributed consensus, and required by the price", ...growth.map((line) => `- ${line}`));
    }
    const missing = SECTION_NAMES.filter(([key]) => sections[key]!.status === "not_on_file").map(([, name]) => name);
    const failed = SECTION_NAMES.flatMap(([key, name]) => {
      const section = sections[key]!;
      return section.status === "read_failed" ? [`${name} (${section.reason})`] : [];
    });
    if (missing.length > 0) out.push("", `Not on file: ${missing.join(", ")}.`);
    if (failed.length > 0) out.push(`Could not be read just now, so nothing is said about them: ${failed.join(", ")}.`);
  }
  const comparison = renderComparisonMarkdown(dossier);
  if (comparison !== null) out.push("", comparison.trimEnd());
  return `${out.join("\n")}\n`;
}
