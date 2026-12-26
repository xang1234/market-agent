import { useMemo, useState, type ReactElement } from 'react'
import { ArrowDown, ArrowUp, Download } from 'lucide-react'
import type { MetricsComparisonBlock, MetricsComparisonCell, SubjectRef } from './types.ts'
import { formatSubjectRefShort } from './subjectRef.ts'
import { BODY_CELL_CLASS, HEAD_CELL_CLASS, parseFigure, STICKY_CELL_CLASS, TABLE_CARD_CLASS, TABLE_CLASS } from './table.ts'
import { CopyButton } from './CopyButton.tsx'
import { downloadCsv, provenanceRow, toTsv, type TableRows } from './tableCopy.ts'
import { NEGATIVE_CLASS, POSITIVE_CLASS } from '../symbol/signedColor.ts'
import { InspectableRef } from '../evidence/InspectableRef.tsx'

type MetricsComparisonProps = { block: MetricsComparisonBlock }

const TONE_CLASS: Readonly<Record<NonNullable<MetricsComparisonCell['tone']>, string>> = {
  positive: POSITIVE_CLASS,
  negative: NEGATIVE_CLASS,
  neutral: 'text-fg',
}

// The primary row's tint is an image over each cell's own background, so the
// opaque pinned cell and a hovered row keep it.
const PRIMARY_TINT_CLASS = 'bg-[image:linear-gradient(var(--color-accent-soft),var(--color-accent-soft))]'

type Sort = { column: number; descending: boolean } | null

const subjectMatches = (a: SubjectRef | undefined, b: SubjectRef): boolean =>
  a !== undefined && a.kind === b.kind && a.id === b.id

// Rows by the figure each shows in the sorted column. Gaps and cells that are
// not a figure go last in either direction; ties keep the block's order.
function rowOrder(block: MetricsComparisonBlock, sort: Sort): number[] {
  const rows = block.subjects.map((_, index) => index)
  if (sort === null) return rows
  const figure = (row: number) => {
    const format = block.cells?.[row]?.[sort.column]?.format
    return format === undefined ? null : parseFigure(format)
  }
  return rows.sort((a, b) => {
    const [x, y] = [figure(a), figure(b)]
    if (x === null || y === null) return Number(x === null) - Number(y === null) || a - b
    return (sort.descending ? y - x : x - y) || a - b
  })
}

// Each click on a metric steps its sort: highest first, lowest first, then the block's order.
const nextSort = (sort: Sort, column: number): Sort =>
  sort?.column !== column ? { column, descending: true } : sort.descending ? { column, descending: false } : null

function buildComparisonRows(block: MetricsComparisonBlock, order: ReadonlyArray<number>): TableRows {
  const header = ['Subject', ...block.metrics]
  const body = order.map((rowIndex) => {
    const subject = block.subjects[rowIndex]
    const label = block.subject_labels?.[rowIndex] ?? formatSubjectRefShort(subject)
    const cells = block.metrics.map((_, cellIndex) => block.cells?.[rowIndex]?.[cellIndex]?.format ?? '—')
    return [label, ...cells]
  })
  return [header, ...body, provenanceRow(block)]
}

function csvFilename(title: string | undefined, fallbackId: string): string {
  const slug = (title ?? fallbackId).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `${slug || 'comparison'}.csv`
}

export function MetricsComparison({ block }: MetricsComparisonProps): ReactElement {
  const [sort, setSort] = useState<Sort>(null)
  const order = useMemo(() => rowOrder(block, sort), [block, sort])
  const exportLabel = block.title ?? 'this comparison table'
  const exportRows = () => buildComparisonRows(block, order)
  const toolbar = (
    <div className="flex shrink-0 items-center gap-1">
      <CopyButton
        label="Copy TSV"
        what={exportLabel}
        purpose="for a spreadsheet"
        text={() => toTsv(exportRows())}
      />
      <button
        type="button"
        data-testid="metrics-comparison-export-csv"
        onClick={() => downloadCsv(csvFilename(block.title, block.id), exportRows())}
        aria-label={`Export ${exportLabel} as CSV`}
        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted hover:bg-surface-hover hover:text-fg"
      >
        <Download aria-hidden="true" className="h-3 w-3" strokeWidth={1.8} />
        Export CSV
      </button>
    </div>
  )
  return (
    <figure
      data-testid={`block-metrics-comparison-${block.id}`}
      data-block-kind="metrics_comparison"
      className={`${TABLE_CARD_CLASS} shadow-sm`}
    >
      {block.title ? (
        <figcaption className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <span className="text-sm font-semibold tracking-tight text-fg">{block.title}</span>
          {toolbar}
        </figcaption>
      ) : (
        <div className="flex justify-end border-b border-line px-1.5 py-1">
          {toolbar}
        </div>
      )}
      <div className="scroll-edge overflow-x-auto">
        <table className={`${TABLE_CLASS} text-left text-sm`}>
          <thead>
            <tr>
              <th scope="col" className={`${HEAD_CELL_CLASS} ${STICKY_CELL_CLASS}`}>
                Subject
              </th>
              {block.metrics.map((metric, index) => {
                const active = sort?.column === index ? sort : null
                return (
                  <th
                    key={`${block.id}-metric-${index}`}
                    scope="col"
                    aria-sort={active === null ? undefined : active.descending ? 'descending' : 'ascending'}
                    className={`${HEAD_CELL_CLASS} text-right`}
                  >
                    <button
                      type="button"
                      onClick={() => setSort((prev) => nextSort(prev, index))}
                      className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-fg"
                    >
                      {metric}
                      {active === null ? null : active.descending ? (
                        <ArrowDown aria-hidden="true" className="h-3 w-3" strokeWidth={2} />
                      ) : (
                        <ArrowUp aria-hidden="true" className="h-3 w-3" strokeWidth={2} />
                      )}
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {order.map((rowIndex) => {
              const subject = block.subjects[rowIndex]
              const isPrimary = subjectMatches(block.primary_subject_ref, subject)
              const tint = isPrimary ? ` ${PRIMARY_TINT_CLASS}` : ''
              return (
                <tr
                  key={`${block.id}-row-${rowIndex}`}
                  data-testid={`block-metrics-comparison-${block.id}-row-${rowIndex}`}
                  data-subject-kind={subject.kind}
                  data-subject-id={subject.id}
                  data-primary={isPrimary ? 'true' : undefined}
                >
                  <th
                    scope="row"
                    className={`${BODY_CELL_CLASS} ${STICKY_CELL_CLASS} text-left${tint} ${isPrimary ? 'font-semibold text-accent-ink shadow-[inset_2px_0_0_var(--color-accent)]' : 'font-medium text-fg'}`}
                  >
                    {block.subject_labels?.[rowIndex] ?? formatSubjectRefShort(subject)}
                  </th>
                  {block.metrics.map((_metric, cellIndex) => (
                    <ComparisonCell
                      key={`${block.id}-row-${rowIndex}-cell-${cellIndex}`}
                      snapshotId={block.snapshot_id}
                      cell={block.cells?.[rowIndex]?.[cellIndex]}
                      tint={tint}
                    />
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

// A present cell's value links to its backing fact via InspectableRef (the
// emitter now seals these facts, so the inspector resolves). A null/absent cell
// is a gap and renders a plain em-dash.
function ComparisonCell({
  cell,
  snapshotId,
  tint,
}: {
  cell: MetricsComparisonCell | null | undefined
  snapshotId: string
  tint: string
}): ReactElement {
  // null = an explicit gap (subject lacks this metric); undefined = no cells
  // matrix / short row. Both render as an em-dash.
  if (cell == null) {
    return <td className={`num ${BODY_CELL_CLASS} text-right text-muted${tint}`}>—</td>
  }
  const toneClass = cell.tone ? TONE_CLASS[cell.tone] : 'text-fg'
  return (
    <td className={`num ${BODY_CELL_CLASS} text-right ${toneClass}${tint}`}>
      <InspectableRef
        snapshotId={snapshotId}
        inspectionRef={{ kind: 'fact', id: cell.value_ref }}
        shownAs={cell.format || undefined}
        className="underline decoration-dotted underline-offset-2"
      >
        {cell.format ?? '—'}
      </InspectableRef>
    </td>
  )
}
