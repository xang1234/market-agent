import type { ReactElement } from 'react'
import { InspectableRef } from '../evidence/InspectableRef.tsx'
import { valueRefKind } from '../evidence/inspectableRefs.ts'
import type { MetricCell, MetricRowBlock } from './types.ts'
import { METRIC_TONE_CLASS, metricCellDisplayValue, metricCellHasDelta } from './metricRow.ts'

type MetricRowProps = { block: MetricRowBlock }

export function MetricRow({ block }: MetricRowProps): ReactElement {
  const row = (
    <ul
      data-testid={`block-metric-row-${block.id}`}
      data-block-kind="metric_row"
      className="m-0 grid list-none grid-cols-2 gap-2.5 p-0 sm:grid-cols-4"
    >
      {block.items.map((cell, index) => (
        <MetricCard key={`${block.id}-${index}`} snapshotId={block.snapshot_id} blockId={block.id} index={index} cell={cell} />
      ))}
    </ul>
  )
  // The title says what the cells are when their labels alone can't: a period
  // ("Latest quarter (Q4 2026)"), or the metric of a row whose cells are quarters.
  const title = block.title?.trim()
  if (!title) return row
  return (
    <section aria-label={title} className="flex flex-col gap-1.5">
      <h4 className="text-sm font-medium text-fg" data-testid={`block-metric-row-${block.id}-title`}>
        {title}
      </h4>
      {row}
    </section>
  )
}

type MetricCardProps = {
  snapshotId: string
  blockId: string
  index: number
  cell: MetricCell
}

function MetricCard({ snapshotId, blockId, index, cell }: MetricCardProps): ReactElement {
  const testId = `block-metric-row-${blockId}-cell-${index}`
  return (
    <li
      data-testid={testId}
      data-value-ref={cell.value_ref}
      data-delta-ref={cell.delta_ref}
      className="flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-surface p-3.5"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] uppercase tracking-wide text-muted">{cell.label}</span>
        {cell.tag ? (
          <span className="num shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted" data-testid={`${testId}-tag`}>
            {cell.tag}
          </span>
        ) : null}
      </div>
      <InspectableRef
        snapshotId={snapshotId}
        inspectionRef={{ kind: valueRefKind(cell), id: cell.value_ref }}
        shownAs={cell.format || undefined}
        className={`num text-left text-xl font-bold tracking-tight ${METRIC_TONE_CLASS[cell.tone ?? 'neutral']} underline decoration-dotted decoration-1 underline-offset-4`}
      >
        {metricCellDisplayValue(cell)}
      </InspectableRef>
      {cell.subtitle ? (
        <span className="num text-xs text-muted" data-testid={`${testId}-subtitle`}>
          {cell.subtitle}
        </span>
      ) : metricCellHasDelta(cell) ? (
        <span className="text-xs text-muted" data-testid={`${testId}-delta`}>
          Δ pending
        </span>
      ) : null}
    </li>
  )
}
