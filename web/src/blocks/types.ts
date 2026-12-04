// TypeScript shapes mirroring `spec/finance_research_block_schema.json`.
// Runtime validation against the schema is a separate concern.

export const NARRATIVE_LAYOUT_BLOCK_KINDS = ['rich_text', 'section', 'metric_row', 'table'] as const
export type NarrativeLayoutBlockKind = (typeof NARRATIVE_LAYOUT_BLOCK_KINDS)[number]

export const CHART_COMPARISON_BLOCK_KINDS = [
  'line_chart',
  'revenue_bars',
  'perf_comparison',
  'segment_donut',
  'segment_trajectory',
  'metrics_comparison',
  'sentiment_trend',
  'mention_volume',
] as const
export type ChartComparisonBlockKind = (typeof CHART_COMPARISON_BLOCK_KINDS)[number]

export const RESEARCH_EVIDENCE_BLOCK_KINDS = [
  'analyst_consensus',
  'price_target_range',
  'eps_surprise',
  'filings_list',
  'news_cluster',
  'finding_card',
] as const
export type ResearchEvidenceBlockKind = (typeof RESEARCH_EVIDENCE_BLOCK_KINDS)[number]

export const TRUST_PROVENANCE_BLOCK_KINDS = ['sources', 'disclosure'] as const
export type TrustProvenanceBlockKind = (typeof TRUST_PROVENANCE_BLOCK_KINDS)[number]

// The financial lane's server-generated blocks. Only financial_answer carries a
// certificate; a scenario price comparison is source-linked (#224); a Call is
// the agent's opinion and claims nothing (#604).
export const FINANCIAL_LANE_BLOCK_KINDS = ['financial_answer', 'scenario_price_comparison', 'call'] as const
export type FinancialLaneBlockKind = (typeof FINANCIAL_LANE_BLOCK_KINDS)[number]

export const FINDING_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const
export type FindingSeverity = (typeof FINDING_SEVERITIES)[number]

export const DISCLOSURE_TIERS = [
  'real_time',
  'delayed_15m',
  'eod',
  'filing_time',
  'estimate',
  'candidate',
  'tertiary_source',
] as const
export type DisclosureTier = (typeof DISCLOSURE_TIERS)[number]

export type DataRef = {
  kind: string
  id: string
  params?: Readonly<Record<string, unknown>>
}

// Sentinel data_ref.kind for blocks that are still streaming (no canonical
// snapshot landed yet).
export const STREAMING_DATA_REF_KIND = 'streaming'

export type InteractiveSpec = {
  ranges?: ReadonlyArray<string>
  intervals?: ReadonlyArray<string>
  sort_fields?: ReadonlyArray<string>
  range_end_max?: string
  hover_details?: boolean
  collapsible?: boolean
}

export type BaseBlock = {
  id: string
  kind: string
  snapshot_id: string
  data_ref: DataRef
  source_refs: ReadonlyArray<string>
  as_of: string
  title?: string
  disclosure_tier?: DisclosureTier
  interactive?: InteractiveSpec
}

export type TextSegmentTone = 'positive' | 'negative' | 'neutral'
export type TextSegment = { type: 'text'; text: string; tone?: TextSegmentTone }

export const REF_SEGMENT_KINDS = ['fact', 'claim', 'event', 'series', 'result', 'source'] as const
export type RefSegmentKind = (typeof REF_SEGMENT_KINDS)[number]

export type RefSegment =
  // A quote (a claim ref, or a source ref for a claim with no claim row) names its source for a copied answer.
  | { type: 'ref'; ref_kind: Exclude<RefSegmentKind, 'result'>; ref_id: string; format?: string; source_label?: string }
  // An engine result in commentary on its financial answer, with its period as that answer labels it.
  | { type: 'ref'; ref_kind: 'result'; ref_id: string; format?: string; period?: string }

// A source a linked figure cites (#800): a ref as RefSegment states it, plus,
// for a claim, which of the figures its text states (counted from 1).
export type SourceRef = { ref_kind: 'result' | 'fact' | 'series' | 'claim'; ref_id: string; format?: string; period?: string; numeral?: number }
export type FigureDerivation = 'margin' | 'growth' | 'difference' | 'ratio' | 'share_of_total' | 'sum' | 'lowest' | 'highest' | 'floor' | 'ceiling'
// Indexes into a figure's sources: those added, less those subtracted, over the sum of those in over.
export type FigureOperand = { add: ReadonlyArray<number>; subtract: ReadonlyArray<number>; over: ReadonlyArray<number> | null }
// A figure the prose states, linked to the sources the seal checked it against.
// Without a derivation it reports its one source; near marks a last digit off, or a hedge.
export type FigureSegment = {
  type: 'figure'
  text: string
  sources: ReadonlyArray<SourceRef>
  derivation?: FigureDerivation
  operands?: ReadonlyArray<FigureOperand>
  near?: true
}
// A figure the sources contradict, struck, with a reason that names what they give.
export type StruckSegment = { type: 'struck'; text: string; reason: string; sources?: ReadonlyArray<SourceRef> }

export type RichTextSegment = TextSegment | RefSegment | FigureSegment | StruckSegment

// A quote's ref, shown as a numbered citation.
export type CitationRef = Extract<RefSegment, { ref_kind: Exclude<RefSegmentKind, 'result'> }> & { ref_kind: 'claim' | 'source' }

// One part of analyst commentary: a statement of figures, an inference the
// judge found entailed, one it found unsupported, one it is still checking,
// or a note. An inference's words are plain text, never Markdown.
export type CommentaryPart =
  | { kind: 'figures'; segments: ReadonlyArray<RichTextSegment> }
  | { kind: 'inference'; subject: string | null; basis: string | null; text: string; cites?: ReadonlyArray<CitationRef> }
  | { kind: 'unverified'; subject: string | null; text: string }
  | { kind: 'pending' }
  | { kind: 'note'; text: string }

export type RichTextBlock = BaseBlock & {
  kind: 'rich_text'
  segments: ReadonlyArray<RichTextSegment>
  // Commentary written on a financial answer's results, shown apart from it.
  analyst_commentary?: true
  // The same commentary as its parts, so it can lead with its inferences.
  // Messages saved before it have only segments.
  commentary?: ReadonlyArray<CommentaryPart>
  // The options a financial clarification offered (#626).
  clarification_choices?: ReadonlyArray<string>
}

export type SectionBlock = BaseBlock & {
  kind: 'section'
  children: ReadonlyArray<Block>
  collapsible?: boolean
}

export type MetricCell = {
  label: string
  value_ref: string
  format?: string
  delta_ref?: string
}

export type MetricRowBlock = BaseBlock & {
  kind: 'metric_row'
  items: ReadonlyArray<MetricCell>
}

// JSON-schema permits string | number | object cells; rendering coerces
// objects to JSON-stringified text in the renderer.
export type TableCellValue = string | number | Readonly<Record<string, unknown>>

export type TableBlock = BaseBlock & {
  kind: 'table'
  columns: ReadonlyArray<string>
  rows: ReadonlyArray<ReadonlyArray<TableCellValue>>
}

export type NarrativeLayoutBlock = RichTextBlock | SectionBlock | MetricRowBlock | TableBlock

import type { SubjectKind, SubjectRef } from '../symbol/search.ts'
export { SUBJECT_KINDS } from '../symbol/search.ts'
export type { SubjectKind, SubjectRef }

export type SeriesPoint = {
  x: string | number
  y: number
  label?: string
}

export type Series = {
  name: string
  points: ReadonlyArray<SeriesPoint>
  unit?: string
}

export const X_AXIS_TYPES = ['time', 'category'] as const
export type XAxisType = (typeof X_AXIS_TYPES)[number]

export type LineChartBlock = BaseBlock & {
  kind: 'line_chart'
  series: ReadonlyArray<Series>
  x_type: XAxisType
  y_format?: string
}

export type RevenueBar = {
  label: string
  value_ref: string
  delta_ref?: string
  magnitude?: number
  format?: string
}

export type RevenueBarsBlock = BaseBlock & {
  kind: 'revenue_bars'
  bars: ReadonlyArray<RevenueBar>
}

export const PERF_NORMALIZATIONS = ['raw', 'pct_return', 'index_100'] as const
export type PerfNormalization = (typeof PERF_NORMALIZATIONS)[number]

export type PerfComparisonBlock = BaseBlock & {
  kind: 'perf_comparison'
  subject_refs: ReadonlyArray<SubjectRef>
  // Display label per subject (e.g. a ticker), in subject_refs order.
  subject_labels?: ReadonlyArray<string>
  default_range: string
  basis: string
  normalization: PerfNormalization
  // Sealed series (one per subject, already normalized). When present the chart
  // shows exactly these and fetches nothing live.
  series?: ReadonlyArray<Series>
}

export type DonutSegment = {
  name: string
  value_ref: string
  definition_as_of?: string
}

export type SegmentDonutBlock = BaseBlock & {
  kind: 'segment_donut'
  segments: ReadonlyArray<DonutSegment>
  coverage_warnings?: ReadonlyArray<string>
}

export type SegmentTrajectoryBlock = BaseBlock & {
  kind: 'segment_trajectory'
  series: ReadonlyArray<Series>
}

export type MetricsComparisonCell = {
  value_ref: string
  format?: string
  tone?: 'positive' | 'negative' | 'neutral'
}

export type MetricsComparisonBlock = BaseBlock & {
  kind: 'metrics_comparison'
  subjects: ReadonlyArray<SubjectRef>
  // Display label per subject (e.g. a ticker), in subjects order; the row falls
  // back to the short reference when a label is absent.
  subject_labels?: ReadonlyArray<string>
  metrics: ReadonlyArray<string>
  // Value matrix indexed [subjectIndex][metricIndex]. Optional: when absent the
  // block renders metric labels with empty cells (the pre-values behavior). A
  // null entry is a gap (the subject lacks that metric) and renders as "—".
  cells?: ReadonlyArray<ReadonlyArray<MetricsComparisonCell | null>>
  // The queried subject to emphasize among the compared peers.
  primary_subject_ref?: SubjectRef
}

export type SentimentTrendBlock = BaseBlock & {
  kind: 'sentiment_trend'
  series: ReadonlyArray<Series>
}

export type MentionVolumeBlock = BaseBlock & {
  kind: 'mention_volume'
  series: ReadonlyArray<Series>
}

export type ChartComparisonBlock =
  | LineChartBlock
  | RevenueBarsBlock
  | PerfComparisonBlock
  | SegmentDonutBlock
  | SegmentTrajectoryBlock
  | MetricsComparisonBlock
  | SentimentTrendBlock
  | MentionVolumeBlock

export type AnalystDistributionBucket = {
  bucket: string
  count_ref: string
  count?: number
}

export type AnalystConsensusBlock = BaseBlock & {
  kind: 'analyst_consensus'
  analyst_count_ref: string
  distribution: ReadonlyArray<AnalystDistributionBucket>
  coverage_warning?: string
}

export type PriceTargetPoint = { position: number; format: string }

export type PriceTargetRangeDisplay = {
  current: PriceTargetPoint
  low: PriceTargetPoint
  avg: PriceTargetPoint
  high: PriceTargetPoint
}

export type PriceTargetRangeBlock = BaseBlock & {
  kind: 'price_target_range'
  current_price_ref: string
  low_ref: string
  avg_ref: string
  high_ref: string
  upside_ref?: string
  display?: PriceTargetRangeDisplay
}

export type EpsSurpriseQuarter = {
  label: string
  estimate_ref: string
  actual_ref: string
  surprise_ref?: string
}

export type EpsSurpriseBlock = BaseBlock & {
  kind: 'eps_surprise'
  quarters: ReadonlyArray<EpsSurpriseQuarter>
}

export type FilingItem = {
  document_id: string
  form: string
  filed_at: string
  period?: string
}

export type FilingsListBlock = BaseBlock & {
  kind: 'filings_list'
  items: ReadonlyArray<FilingItem>
}

export type NewsClusterBlock = BaseBlock & {
  kind: 'news_cluster'
  cluster_id: string
  headline: string
  claim_refs: ReadonlyArray<string>
  document_refs?: ReadonlyArray<string>
}

export type FindingCardBlock = BaseBlock & {
  kind: 'finding_card'
  finding_id: string
  headline: string
  severity: FindingSeverity
  subject_refs?: ReadonlyArray<SubjectRef>
}

export type ResearchEvidenceBlock =
  | AnalystConsensusBlock
  | PriceTargetRangeBlock
  | EpsSurpriseBlock
  | FilingsListBlock
  | NewsClusterBlock
  | FindingCardBlock

export type SourceItem = {
  source_id: string
  label: string
  url?: string
}

export type SourcesBlock = BaseBlock & {
  kind: 'sources'
  items: ReadonlyArray<SourceItem>
}

export type DisclosureBlock = BaseBlock & {
  kind: 'disclosure'
  items: ReadonlyArray<string>
}

export type TrustProvenanceBlock = SourcesBlock | DisclosureBlock

// Certified financial answers. Every string below is generated by the
// snapshot verifier from the committed results it just checked; the renderer
// prints them and never formats or compares numbers itself. Mirrors
// `FinancialAnswerContent` in services/financial-core, whose contract test
// checks the generator's output against the block schema.
export const SUPPORTED_FINANCIAL_PRESENTATION_VERSION = 'financial-presentation.v2'
export const FINANCIAL_PRESENTATION_V1 = 'financial-presentation.v1'
/** Content with P/E scenarios (#201); all other content stays v2. */
export const FINANCIAL_PRESENTATION_V3 = 'financial-presentation.v3'
/** Content that reads a figure in a concept scope, such as capex filed as productive assets (#731) or OCF filed for continuing operations (#743), labelled as its own measure; otherwise as v3. */
export const FINANCIAL_PRESENTATION_V4 = 'financial-presentation.v4'

export type FinancialUnit =
  | { kind: 'currency' | 'currency_per_share'; currency: string }
  | { kind: 'ratio' | 'percent' | 'percentage_points' | 'basis_points' | 'shares' | 'count' }

/** A measure in a concept scope names its scopes (#744); one stored before then names them only in its text. */
export type FinancialMeasureLabel = { kind: 'measure'; text: string; concept_scopes?: ReadonlyArray<'continuing_operations_ocf' | 'productive_assets_capex'> }

export type FinancialPresentationLabel =
  | { kind: 'subject'; text: string; slot_id: string }
  | FinancialMeasureLabel
  | { kind: 'period'; text: string }

export type FinancialPresentedPayload =
  | { kind: 'value'; text: string; full_text: string; value: string; unit: FinancialUnit; exact: boolean }
  | { kind: 'predicate'; text: string; outcome: boolean }
  | {
      kind: 'ranking'
      text: string
      complete: boolean
      // A peer ranking orders subjects; a period ranking orders one subject's periods.
      order: ReadonlyArray<{ subject_label_id: string; rank: number } | { period_label_id: string; rank: number }>
      leader_label_ids: ReadonlyArray<string> | null
    }
  | { kind: 'gap'; text: string; reason_code: string }

export type FinancialPresentedResult = {
  result_id: string
  output_id: string
  disposition: string
  subject_label_id: string | null
  measure_label_id: string
  period_label_id: string
  presented: FinancialPresentedPayload
  result_hash: string
}

export type FinancialTablePresentation = {
  kind: 'table'
  caption: string
  columns: ReadonlyArray<{ column_id: string; measure_label_id: string; period_label_id: string | null }>
  rows: ReadonlyArray<{ subject_label_id: string; cells: ReadonlyArray<string | null> }>
  ascending: Readonly<Record<string, ReadonlyArray<number>>>
}

export type FinancialSeriesPresentation = {
  kind: 'series'
  subject_label_id: string
  measure_label_id: string
  points: ReadonlyArray<{ period_label_id: string; result_id: string }>
}

/** Reported diluted EPS times each P/E the user supplied: a mechanical scenario, not a price target. */
export type FinancialScenariosPresentation = {
  kind: 'scenarios'
  earnings_result_id: string | null
  rows: ReadonlyArray<{
    scenario: 'bear' | 'base' | 'bull'
    assumption_id: string
    multiple_text: string
    attribution_text: string
    assumption_hash: string
    result_id: string
  }>
  disclosure: string
}

export type FinancialPresentation =
  | { kind: 'scalar' | 'predicate' | 'gap'; result_id: string }
  | FinancialTablePresentation
  | FinancialSeriesPresentation
  | FinancialScenariosPresentation

export type FinancialAnswerContent = {
  presentation_version: typeof SUPPORTED_FINANCIAL_PRESENTATION_VERSION | typeof FINANCIAL_PRESENTATION_V1 | typeof FINANCIAL_PRESENTATION_V3 | typeof FINANCIAL_PRESENTATION_V4
  template_version: string
  run_id: string
  unit_id: string
  knowledge_cutoff: string
  coverage: { state: 'complete' | 'partial' | 'none'; requested: number; verified: number }
  labels: Readonly<Record<string, FinancialPresentationLabel>>
  results: ReadonlyArray<FinancialPresentedResult>
  presentations: ReadonlyArray<FinancialPresentation>
}

export type FinancialAnswerBlock = Omit<BaseBlock, 'title'> & {
  kind: 'financial_answer'
  // No free-text title in the certified lane.
  title?: never
  presentation_hash: string
  // An unknown version is carried only so it can be shown as unsupported.
  financial: FinancialAnswerContent | { presentation_version: string }
}

export type ScenarioComparisonValue = { value: string; text: string; full_text: string }

/** A sealed P/E scenario set against one stored close (#224): server-written strings, source-linked, never a verified calculation. */
export type ScenarioPriceComparisonContent = {
  version: 'scenario-price-comparison.v1'
  selection_policy_version: string
  numeric_policy_version: string
  scenario: { snapshot_id: string; run_id: string; unit_id: string; presentation_hash: string }
  requested: { kind: 'latest' } | { kind: 'instant'; at: string } | { kind: 'session_date'; date: string }
  received_at: string
  cutoff: { at: string; inclusive: boolean; text: string } | null
  note: string
  outcome:
    | { kind: 'gap'; reason: string; text: string }
    | {
        kind: 'comparison'
        price: {
          observation_id: string
          kind: 'session_close'
          listing_id: string
          ticker: string
          currency: string
          session_date: string
          observed_at: string
          known_at: string
          fetched_at: string
          source_id: string
          source_name: string
          body_sha256: string
          adjustment_basis: 'unadjusted'
          heading: string
          price: ScenarioComparisonValue
        }
        basis: { eps_reference_date: string; price_session_date: string; split_history_checked_at: string; split_factor: '1'; text: string }
        rows: ReadonlyArray<{
          scenario: 'bear' | 'base' | 'bull'
          result_id: string
          multiple_text: string
          scenario_value: ScenarioComparisonValue
          difference: ScenarioComparisonValue
          percent: ScenarioComparisonValue & { exact: boolean }
        }>
      }
}

export type ScenarioPriceComparisonBlock = Omit<BaseBlock, 'title'> & {
  kind: 'scenario_price_comparison'
  title?: never
  subject_refs?: ReadonlyArray<SubjectRef>
  // An unknown version is carried only so it can be shown as unsupported.
  comparison: ScenarioPriceComparisonContent | { version: string }
}

export type CallRowId =
  | 'free_cash_flow'
  | 'net_cash'
  | 'stock_based_compensation'
  | 'shares_outstanding'
  | 'share_price'
  | 'revenue'
  | 'required_return'
  | 'exit_multiple'
  | 'anchored_exit_multiple'
  | 'share_change'
  | 'base_case'
  | 'bear_case'
  | 'required_growth'
  | 'required_growth_anchored'
  | 'base_rate'
  | 'consensus'

export type CallInputKind = 'reported_fact' | 'attributed_consensus' | 'market_observation' | 'owner_policy' | 'agent_assumption' | 'deterministic_result'

export type CallRow = {
  id: CallRowId
  label: string
  kind: CallInputKind
  basis: string
  figure: { kind: 'value'; text: string } | { kind: 'outcome'; outcome: string; reason_code: string | null; text: string }
  citations: ReadonlyArray<{ source_id: string; accession: string | null; period_end: string | null; date: string; text: string }>
  from: ReadonlyArray<CallRowId>
}

/** The agent's opinion on one company (ADR 0005, #604, #605): server-written strings, stored unchanged, never evidence. A call.v1 has the rows #604 wrote, before the exit multiple was anchored; a call.v2 has #605's, before the base rate. */
export type CallContent = {
  version: 'call.v1' | 'call.v2' | 'call.v3'
  call_date: string
  subject: { issuer_id: string; label: string }
  settings: { required_return: string; margin_of_safety: string; bear_loss_limit: string; near_band: string }
  inputs: { snapshot_id: string; run_id: string; unit_id: string; fingerprint: string }
  /** call.v3 only: the sha256 of the base-rate table the Call read. */
  base_rate_table?: string | null
  facts: ReadonlyArray<CallRow>
  assumptions: ReadonlyArray<CallRow>
  requires: ReadonlyArray<CallRow>
  stance: CallStance
}

type CallReason = { cites: CallRowId; text: string }

/** Declined under rules 0 to 3, or stated under 4 to 6 in ADR 0005's wording, naming the parts neither ADR defines. Only a call.v3 states one. */
export type CallStance =
  | { kind: 'declined'; rule: 0 | 1 | 2 | 3; text: string; reasons: ReadonlyArray<CallReason> }
  | {
    kind: 'stated'
    rule: 4 | 5 | 6
    text: 'Clears your hurdle.' | 'Near your hurdle.' | 'Falls short of your hurdle.'
    reasons: ReadonlyArray<CallReason>
    not_shown: ReadonlyArray<{ part: 'skew' | 'falsifiers'; text: string }>
  }

export type CallBlock = Omit<BaseBlock, 'title'> & {
  kind: 'call'
  title?: never
  subject_refs?: ReadonlyArray<SubjectRef>
  // An unknown version is carried only so it can be shown as unsupported.
  call: CallContent | { version: string }
}

// Open variant lets Section.children carry kinds whose typed shape
// ships later. Narrow this once the full catalog is unioned.
export type Block =
  | NarrativeLayoutBlock
  | ChartComparisonBlock
  | ResearchEvidenceBlock
  | TrustProvenanceBlock
  | FinancialAnswerBlock
  | ScenarioPriceComparisonBlock
  | CallBlock
  | (BaseBlock & { kind: string })
