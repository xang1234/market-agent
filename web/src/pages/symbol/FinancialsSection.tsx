import { useState } from 'react'
import { Download } from 'lucide-react'
import { CopyButton } from '../../blocks/CopyButton.tsx'
import { downloadCsv, toTsv, type TableRows } from '../../blocks/tableCopy.ts'
import { pluralize } from '../../format/pluralize.ts'
import { useSubjectDetailContext } from '../../shell/subjectDetailOutletContext.ts'
import { Card } from '../../symbol/Card.tsx'
import { FetchStateView } from '../../symbol/FetchStateView.tsx'
import { issuerIdFromSubject } from '../../symbol/profile.ts'
import { SegmentedToggle } from '../../symbol/SegmentedToggle.tsx'
import { useResource } from '../../fetch/resource.ts'
import {
  financialStatements,
  findLineValue,
  recentFiscalQuarterPeriods,
  recentFyPeriods,
  type GetStatementsResponse,
  type NormalizedStatement,
  type StatementBasis,
  type StatementFamily,
  type StatementResultEntry,
} from '../../symbol/statements.ts'
import { formatCompactDollars } from '../../symbol/format.ts'
import { formatSignedPercent } from '../../symbol/quote.ts'
import {
  axisLabel,
  segmentFacts,
  type SegmentAxis,
  type SegmentFactsEnvelope,
} from '../../symbol/segments.ts'
import { formatPeriodLabel, revenueBarsFromStatements } from '../../symbol/financialsCharts.ts'
import { MetricBars, type MetricBar } from '../../symbol/MetricBars.tsx'
import { signedDirection } from '../../symbol/signedColor.ts'
import { seriesHexAt } from '../../symbol/seriesPalette.ts'
import { SECTION_STACK_CLASS } from '../../symbol/surfaceStyles.ts'

type PeriodMode = 'annual' | 'quarterly'

type StatementLineSpec = {
  metric_key: string
  label: string
  emphasis?: 'subtotal' | 'eps'
}

const PERIOD_COUNT = 5
const QUARTER_PERIOD_COUNT = 4
// Request a lookback window up to the current UTC year so live FY25/FY26
// issuers and older fixtures both populate the latest N available periods.
const ANNUAL_LOOKBACK_COUNT = 8
const QUARTER_LOOKBACK_COUNT = 12
const LATEST_FISCAL_QUARTER = 'Q4' as const

const INCOME_LINE_ORDER: ReadonlyArray<StatementLineSpec> = [
  { metric_key: 'revenue', label: 'Revenue' },
  { metric_key: 'cost_of_revenue', label: 'Cost of revenue' },
  { metric_key: 'gross_profit', label: 'Gross profit', emphasis: 'subtotal' },
  { metric_key: 'operating_expenses', label: 'Operating expenses' },
  { metric_key: 'operating_income', label: 'Operating income', emphasis: 'subtotal' },
  { metric_key: 'net_income', label: 'Net income', emphasis: 'subtotal' },
  { metric_key: 'eps_basic', label: 'EPS (basic)', emphasis: 'eps' },
  { metric_key: 'eps_diluted', label: 'EPS (diluted)', emphasis: 'eps' },
]

const BALANCE_LINE_ORDER: ReadonlyArray<StatementLineSpec> = [
  { metric_key: 'cash_and_equivalents', label: 'Cash and equivalents' },
  { metric_key: 'short_term_investments', label: 'Short-term investments' },
  { metric_key: 'marketable_securities_current', label: 'Marketable securities (current)' },
  { metric_key: 'marketable_securities_noncurrent', label: 'Marketable securities (non-current)' },
  { metric_key: 'total_assets', label: 'Total assets', emphasis: 'subtotal' },
  { metric_key: 'short_term_borrowings', label: 'Short-term borrowings' },
  { metric_key: 'commercial_paper', label: 'Commercial paper' },
  { metric_key: 'long_term_debt_current', label: 'Long-term debt (current)' },
  { metric_key: 'long_term_debt_noncurrent', label: 'Long-term debt (non-current)' },
  { metric_key: 'total_liabilities', label: 'Total liabilities', emphasis: 'subtotal' },
  { metric_key: 'total_equity', label: 'Total equity', emphasis: 'subtotal' },
]

const CASHFLOW_LINE_ORDER: ReadonlyArray<StatementLineSpec> = [
  { metric_key: 'operating_cash_flow', label: 'Operating cash flow', emphasis: 'subtotal' },
  { metric_key: 'depreciation_and_amortization', label: 'Depreciation & amortization' },
  { metric_key: 'stock_based_compensation', label: 'Stock-based compensation' },
  { metric_key: 'capex', label: 'Capital expenditures' },
  { metric_key: 'dividends_paid', label: 'Dividends paid' },
  { metric_key: 'share_repurchases', label: 'Share repurchases' },
]

const CANONICAL_LINES_BY_FAMILY: Readonly<Record<StatementFamily, ReadonlyArray<StatementLineSpec>>> = {
  income: INCOME_LINE_ORDER,
  balance: BALANCE_LINE_ORDER,
  cashflow: CASHFLOW_LINE_ORDER,
}

const STATEMENT_FAMILY_OPTIONS: ReadonlyArray<{ value: StatementFamily; label: string }> = [
  { value: 'income', label: 'Income Statement' },
  { value: 'balance', label: 'Balance Sheet' },
  { value: 'cashflow', label: 'Cash Flow' },
]

const STATEMENT_FAMILY_LABELS: Readonly<Record<StatementFamily, string>> = {
  income: 'Income statement',
  balance: 'Balance sheet',
  cashflow: 'Cash flow',
}

const BASIS_OPTIONS: ReadonlyArray<{ value: StatementBasis; label: string }> = [
  { value: 'as_reported', label: 'As reported' },
  { value: 'as_restated', label: 'As restated' },
]

const PERIOD_MODE_OPTIONS: ReadonlyArray<{ value: PeriodMode; label: string }> = [
  { value: 'annual', label: 'Annual' },
  { value: 'quarterly', label: 'Quarterly' },
]

const AXIS_OPTIONS: ReadonlyArray<{ value: SegmentAxis; label: string }> = [
  { value: 'business', label: axisLabel('business') },
  { value: 'geography', label: axisLabel('geography') },
]

export function FinancialsSection() {
  const { subject } = useSubjectDetailContext()
  const issuerId = issuerIdFromSubject(subject)
  const [statementFamily, setStatementFamily] = useState<StatementFamily>('income')
  const [periodMode, setPeriodMode] = useState<PeriodMode>('annual')
  const [basis, setBasis] = useState<StatementBasis>('as_reported')
  const [axis, setAxis] = useState<SegmentAxis>('business')

  const currentYear = new Date().getUTCFullYear()
  const displayCount = periodMode === 'annual' ? PERIOD_COUNT : QUARTER_PERIOD_COUNT
  const requestedPeriods =
    periodMode === 'annual'
      ? recentFyPeriods(currentYear, ANNUAL_LOOKBACK_COUNT)
      : // Fiscal quarters run ahead of the calendar (MSFT's Q1 FY2027 ends in Sep 2026), so they start a year on.
        recentFiscalQuarterPeriods(currentYear + 1, LATEST_FISCAL_QUARTER, QUARTER_LOOKBACK_COUNT)

  const periodSpan =
    periodMode === 'annual' ? `last ${PERIOD_COUNT} FY` : `last ${QUARTER_PERIOD_COUNT} quarters`

  const statements = useResource(
    financialStatements,
    issuerId === null
      ? null
      : {
          subject_ref: { kind: 'issuer', id: issuerId },
          statement: statementFamily,
          periods: requestedPeriods,
          basis,
        },
  )

  // Shares the same resource key as `statements` when Income Statement is selected.
  const incomeStatements = useResource(
    financialStatements,
    issuerId === null
      ? null
      : {
          subject_ref: { kind: 'issuer', id: issuerId },
          statement: 'income',
          periods: requestedPeriods,
          basis,
        },
  )

  const segmentPeriod = latestAvailableFyPeriod(incomeStatements.status === 'ready' ? incomeStatements.data : null)
    ?? recentFyPeriods(currentYear - 1, 1)[0]

  const segments = useResource(
    segmentFacts,
    issuerId === null
      ? null
      : {
          subject_ref: { kind: 'issuer', id: issuerId },
          axis,
          period: segmentPeriod,
          basis: 'as_reported',
        },
  )

  return (
    <div data-testid="section-financials" className={SECTION_STACK_CLASS}>
      <Card
        testId="financials-revenue"
        headingId="financials-revenue-heading"
        heading={`Revenue · ${periodSpan}`}
        action={
          <SegmentedToggle
            options={PERIOD_MODE_OPTIONS}
            value={periodMode}
            onChange={setPeriodMode}
            ariaLabel="Statement period mode"
            testIdPrefix="period-mode"
          />
        }
      >
        <FetchStateView
          state={incomeStatements}
          noun="revenue history"
          skeletonClassName="h-40"
        >
          {(data) => (
            <RevenueBars
              response={{ ...data, results: selectDisplayPeriods(data.results, displayCount) }}
            />
          )}
        </FetchStateView>
      </Card>
      <Card
        testId="financials-segments"
        headingId="financials-segments-heading"
        heading={`Segments · ${segmentPeriod} · revenue share`}
        action={
          <SegmentedToggle
            options={AXIS_OPTIONS}
            value={axis}
            onChange={setAxis}
            ariaLabel="Segment axis"
            testIdPrefix="axis"
          />
        }
      >
        <FetchStateView
          state={segments}
          noun="revenue segments"
          skeletonClassName="h-32"
        >
          {(envelope) => <SegmentsView envelope={envelope} />}
        </FetchStateView>
      </Card>
      {/* Statement grid is the detail layer — kept last so the section
          reads charts-first (revenue trend, then segment mix, then the table). */}
      <Card
        testId="financials-statements"
        headingId="financials-statements-heading"
        heading={`${STATEMENT_FAMILY_LABELS[statementFamily]} · ${periodSpan}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedToggle
              options={STATEMENT_FAMILY_OPTIONS}
              value={statementFamily}
              onChange={setStatementFamily}
              ariaLabel="Statement family"
              testIdPrefix="statement-family"
            />
            <SegmentedToggle
              options={BASIS_OPTIONS}
              value={basis}
              onChange={setBasis}
              ariaLabel="Statement basis"
              testIdPrefix="basis"
            />
          </div>
        }
      >
        <FetchStateView
          state={statements}
          noun={STATEMENT_FAMILY_LABELS[statementFamily].toLowerCase()}
          skeletonClassName="h-40"
        >
          {(data) => (
            <StatementsTable
              family={statementFamily}
              periods={selectDisplayPeriods(data.results, displayCount)}
              subjectLabel={subject.display_label ?? subject.display_name ?? issuerId ?? 'financials'}
            />
          )}
        </FetchStateView>
      </Card>
    </div>
  )
}

function selectDisplayPeriods(
  results: ReadonlyArray<StatementResultEntry>,
  count: number,
): ReadonlyArray<StatementResultEntry> {
  const available = results.filter((entry) => entry.outcome.outcome === 'available')
  if (available.length > 0) return available.slice(0, count)
  return results.slice(0, count)
}

function latestAvailableFyPeriod(response: GetStatementsResponse | null): string | null {
  if (!response) return null
  for (const entry of response.results) {
    if (entry.outcome.outcome === 'available' && entry.period.endsWith('-FY')) {
      return entry.period
    }
  }
  return null
}

function buildStatementRows(
  family: StatementFamily,
  periods: ReadonlyArray<StatementResultEntry>,
): ReadonlyArray<StatementLineSpec> {
  const canonical = CANONICAL_LINES_BY_FAMILY[family]
  const canonicalKeys = new Set(canonical.map((row) => row.metric_key))
  const presentKeys = new Set<string>()
  const extraRows: StatementLineSpec[] = []
  const extraSeen = new Set<string>()

  for (const entry of periods) {
    if (entry.outcome.outcome !== 'available') continue
    for (const line of entry.outcome.data.lines) {
      presentKeys.add(line.metric_key)
      if (!canonicalKeys.has(line.metric_key) && !extraSeen.has(line.metric_key)) {
        extraSeen.add(line.metric_key)
        extraRows.push({
          metric_key: line.metric_key,
          label: humanizeMetricKey(line.metric_key),
        })
      }
    }
  }

  const keepCanonical =
    family === 'income' || presentKeys.size === 0
      ? canonical
      : canonical.filter((row) => presentKeys.has(row.metric_key))

  return [...keepCanonical, ...extraRows]
}

function humanizeMetricKey(key: string): string {
  const words = key.split('_').filter((w) => w.length > 0)
  if (words.length === 0) return key
  const joined = words.join(' ')
  return joined.charAt(0).toUpperCase() + joined.slice(1)
}

// Revenue trend as labelled bars with period-over-period deltas — the
// Financials hero (charts-first), replacing a number-grid lede.
function RevenueBars({ response }: { response: GetStatementsResponse }) {
  const revenue = revenueBarsFromStatements(response)
  if (revenue.length === 0) {
    return <p className="text-sm text-muted">No revenue facts in this statement set.</p>
  }
  const max = Math.max(...revenue.map((b) => b.value))
  const bars: MetricBar[] = revenue.map((bar) => ({
    key: bar.period,
    label: formatPeriodLabel(bar.period),
    fraction: max === 0 ? 0 : bar.value / max,
    value: formatCompactDollars(bar.value),
    delta:
      bar.deltaPct === null
        ? undefined
        : { text: formatSignedPercent(bar.deltaPct * 100, 0), direction: signedDirection(bar.deltaPct) },
  }))
  return <MetricBars bars={bars} testId="revenue-bars" ariaLabel="Revenue by period" />
}

// Raw values for a spreadsheet, each line's unit beside it; a value not on file is an empty cell.
function buildExportRows(
  rows: ReadonlyArray<StatementLineSpec>,
  periods: ReadonlyArray<StatementResultEntry>,
): TableRows {
  const statements = periods.map((entry) => (entry.outcome.outcome === 'available' ? entry.outcome.data : null))
  const header = ['Line item', 'Unit', ...periods.map((entry) => entry.period)]
  const body = rows.map((row) => [
    row.label,
    exportUnit(statements, row.metric_key),
    ...statements.map((statement) => String(findLineValue(statement, row.metric_key) ?? '')),
  ])
  return [header, ...body]
}

// ponytail: the unit of the newest period that files the line; a line whose currency changed across periods shows the newest.
function exportUnit(statements: ReadonlyArray<NormalizedStatement | null>, metricKey: string): string {
  for (const statement of statements) {
    const line = statement?.lines.find((candidate) => candidate.metric_key === metricKey)
    if (!statement || !line) continue
    const currency = line.currency ?? statement.reporting_currency
    if (line.unit === 'currency') return currency
    return line.unit === 'currency_per_share' ? `${currency}/share` : line.unit
  }
  return ''
}

function statementCsvFilename(subjectLabel: string, family: StatementFamily): string {
  const slug = subjectLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `${slug || 'financials'}-${family}.csv`
}

function StatementsTable({
  family,
  periods,
  subjectLabel,
}: {
  family: StatementFamily
  periods: ReadonlyArray<StatementResultEntry>
  subjectLabel: string
}) {
  const reportingCurrency = firstAvailableCurrency(periods)
  const rows = buildStatementRows(family, periods)
  const label = STATEMENT_FAMILY_LABELS[family].toLowerCase()
  const exportRows = () => buildExportRows(rows, periods)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-end gap-1">
        <CopyButton
          label="Copy TSV"
          what={label}
          purpose="for a spreadsheet"
          text={() => toTsv(exportRows())}
        />
        <button
          type="button"
          data-testid="financials-export-csv"
          onClick={() => downloadCsv(statementCsvFilename(subjectLabel, family), exportRows())}
          aria-label={`Export ${label} as CSV`}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted hover:bg-surface-hover hover:text-fg"
        >
          <Download aria-hidden="true" className="h-3 w-3" strokeWidth={1.8} />
          Export CSV
        </button>
      </div>
      <div className="-mx-2 overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className="px-2 py-2 text-left font-medium text-muted">
                Line item
                {reportingCurrency && (
                  <span className="ml-1 text-xs font-normal text-faint">
                    ({reportingCurrency})
                  </span>
                )}
              </th>
              {periods.map((entry) => (
                <th
                  key={entry.period}
                  className="px-2 py-2 text-right font-medium text-muted"
                  scope="col"
                >
                  {entry.period}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.metric_key}
                className={
                  row.emphasis === 'subtotal'
                    ? 'border-t border-line font-medium'
                    : 'border-t border-transparent'
                }
              >
                <td className="px-2 py-1.5 text-fg">{row.label}</td>
                {periods.map((entry) => (
                  <td
                    key={`${row.metric_key}-${entry.period}`}
                    className="px-2 py-1.5 text-right num text-fg"
                  >
                    {formatLineCell(entry.outcome.outcome === 'available' ? entry.outcome.data : null, row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function firstAvailableCurrency(periods: ReadonlyArray<StatementResultEntry>): string | null {
  for (const entry of periods) {
    if (entry.outcome.outcome === 'available') return entry.outcome.data.reporting_currency
  }
  return null
}

function formatLineCell(
  statement: NormalizedStatement | null,
  row: { metric_key: string; emphasis?: 'subtotal' | 'eps' },
): string {
  const value = findLineValue(statement, row.metric_key)
  if (value === null) return '—'
  if (row.emphasis === 'eps') return value.toFixed(2)
  return formatCompactDollars(value)
}

function SegmentsView({ envelope }: { envelope: SegmentFactsEnvelope }) {
  const definitionsById = new Map(envelope.segment_definitions.map((d) => [d.segment_id, d]))
  const revenueFacts = envelope.facts.filter((f) => f.metric_key === 'revenue' && f.value_num !== null)
  let total = 0
  for (const fact of revenueFacts) total += fact.value_num as number
  const slices = revenueFacts.map((f) => ({
    segment_id: f.segment_id,
    value: f.value_num as number,
    share: total === 0 ? 0 : (f.value_num as number) / total,
    label: definitionsById.get(f.segment_id)?.segment_name ?? f.segment_id,
  }))

  if (slices.length === 0) {
    return <p className="text-sm text-muted">No revenue facts in this segment envelope.</p>
  }

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,140px)_minmax(0,1fr)] md:items-center">
      <SegmentDonut slices={slices} />
      <SegmentBreakdownList slices={slices} reportingCurrency={envelope.reporting_currency} />
      {envelope.coverage_warnings.length > 0 && (
        <div
          data-testid="segments-warnings"
          className="md:col-span-2 rounded-md border border-warning bg-warning-soft px-3 py-2 text-xs text-warning"
        >
          {envelope.coverage_warnings.length} {pluralize(envelope.coverage_warnings.length, 'coverage warning')}
        </div>
      )}
    </div>
  )
}

type DonutSlice = {
  segment_id: string
  value: number
  share: number
  label: string
}

function SegmentDonut({ slices }: { slices: DonutSlice[] }) {
  const size = 180
  const radius = 72
  const stroke = 24
  const cx = size / 2
  const cy = size / 2
  const circumference = 2 * Math.PI * radius
  const arcs = slices.reduce<{ slice: DonutSlice; index: number; length: number; offset: number }[]>((acc, slice, index) => {
    const length = circumference * slice.share
    const previous = acc[acc.length - 1]
    const offset = previous ? previous.offset + previous.length : 0
    acc.push({ slice, index, length, offset })
    return acc
  }, [])
  return (
    <svg
      role="img"
      aria-label="Segment revenue share"
      viewBox={`0 0 ${size} ${size}`}
      className="h-32 w-full max-w-[140px]"
    >
      <circle cx={cx} cy={cy} r={radius} fill="none" stroke="currentColor" strokeOpacity={0.08} strokeWidth={stroke} />
      {arcs.map(({ slice, index, length, offset }) => (
        <circle
          key={slice.segment_id}
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke={seriesHexAt(index)}
          strokeWidth={stroke}
          strokeDasharray={`${length} ${circumference - length}`}
          strokeDashoffset={-offset}
          transform={`rotate(-90 ${cx} ${cy})`}
        />
      ))}
    </svg>
  )
}

// Per-segment share + value legend beside the donut. (Named a "breakdown",
// not a trajectory — a single period, no time series.)
function SegmentBreakdownList({
  slices,
  reportingCurrency,
}: {
  slices: DonutSlice[]
  reportingCurrency: string
}) {
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {slices.map((slice, i) => (
        <li
          key={slice.segment_id}
          data-testid={`segment-row-${slice.segment_id}`}
          className="flex items-center gap-2"
        >
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={{ backgroundColor: seriesHexAt(i) }}
          />
          <span className="flex-1 truncate text-fg">{slice.label}</span>
          <span className="num text-muted">
            {(slice.share * 100).toFixed(1)}%
          </span>
          <span className="w-20 text-right num text-muted">
            {formatCompactDollars(slice.value)} {reportingCurrency}
          </span>
        </li>
      ))}
    </ul>
  )
}
