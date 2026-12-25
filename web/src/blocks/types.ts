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
  'comparison_bars',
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
  // A Pod IC memo: the agent's opinion, headed as such and never labelled verified (ADR 0007).
  agent_opinion?: true
  // The mode a user's question asked for, when it was not factual.
  analyst_mode?: 'pod_ic'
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

// What a value_ref names; absent means 'fact'. A series ref is a sealed price
// series whose chart ships in the same message.
export type ValueRefKind = 'fact' | 'series'

export type MetricCell = {
  label: string
  value_ref: string
  format?: string
  delta_ref?: string
  subtitle?: string
  tone?: 'positive' | 'negative' | 'warning' | 'neutral'
  tag?: string
  ref_kind?: ValueRefKind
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

export type ComparisonBarTone = 'primary' | 'secondary' | 'neutral' | 'positive' | 'negative' | 'warning'

export type ComparisonBar = {
  label: string
  value: number
  format: string
  value_ref: string
  ref_kind?: ValueRefKind
  tone?: ComparisonBarTone
}

export type ComparisonBarGroup = {
  label: string
  scope?: string
  badge?: { text: string; tone: 'positive' | 'negative' | 'warning' | 'neutral' }
  bars: ReadonlyArray<ComparisonBar>
}

export type ComparisonBarsBlock = BaseBlock & {
  kind: 'comparison_bars'
  title: string
  subtitle?: string
  legend?: ReadonlyArray<{ label: string; tone: ComparisonBarTone }>
  groups: ReadonlyArray<ComparisonBarGroup>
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
  | ComparisonBarsBlock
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

// Open variant lets Section.children carry kinds whose typed shape
// ships later. Narrow this once the full catalog is unioned.
export type Block =
  | NarrativeLayoutBlock
  | ChartComparisonBlock
  | ResearchEvidenceBlock
  | TrustProvenanceBlock
  | (BaseBlock & { kind: string })
