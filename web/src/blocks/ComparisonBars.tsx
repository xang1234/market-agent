import type { ReactElement } from 'react'
import { InspectableRef } from '../evidence/InspectableRef.tsx'
import { valueRefKind } from '../evidence/inspectableRefs.ts'
import type { ComparisonBarGroup, ComparisonBarsBlock } from './types.ts'
import { BADGE_TONE_CLASS, BAR_TONE_CLASS, barGroupLayout } from './comparisonBars.ts'

type ComparisonBarsProps = { block: ComparisonBarsBlock }

export function ComparisonBars({ block }: ComparisonBarsProps): ReactElement {
  const testId = `block-comparison-bars-${block.id}`
  return (
    <figure data-testid={testId} data-block-kind="comparison_bars" className="m-0 flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
      <figcaption className="flex flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold text-fg">{block.title}</span>
          {block.subtitle ? <span className="num text-xs text-muted">{block.subtitle}</span> : null}
        </div>
        {block.legend && block.legend.length > 0 ? (
          <ul aria-label="Legend" className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-xs text-muted" data-testid={`${testId}-legend`}>
            {block.legend.map((entry) => (
              <li key={entry.label} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={`size-2.5 rounded-sm ${BAR_TONE_CLASS[entry.tone]}`} />
                {entry.label}
              </li>
            ))}
          </ul>
        ) : null}
      </figcaption>
      {block.groups.map((group, index) => (
        <BarGroup key={`${block.id}-group-${index}`} snapshotId={block.snapshot_id} group={group} testId={`${testId}-group-${index}`} />
      ))}
    </figure>
  )
}

type BarGroupProps = { snapshotId: string; group: ComparisonBarGroup; testId: string }

function BarGroup({ snapshotId, group, testId }: BarGroupProps): ReactElement {
  const layout = barGroupLayout(group.bars)
  return (
    <section aria-label={group.label} data-testid={testId} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="m-0 text-sm font-semibold text-fg">
          {group.label}
          {group.scope ? <span className="ml-1.5 text-xs font-normal text-muted">{group.scope}</span> : null}
        </h4>
        {group.badge ? (
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${BADGE_TONE_CLASS[group.badge.tone]}`} data-testid={`${testId}-badge`}>
            {group.badge.text}
          </span>
        ) : null}
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {group.bars.map((bar, index) => {
          const segment = layout.segments[index]!
          const fillTone = segment.negative ? BAR_TONE_CLASS.negative : BAR_TONE_CLASS[bar.tone ?? 'neutral']
          return (
            <li
              key={`${bar.label}-${index}`}
              data-testid={`${testId}-bar-${index}`}
              className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 text-xs sm:grid-cols-[5.5rem_1fr_6.5rem]"
            >
              <span className="truncate font-medium text-fg" title={bar.label}>{bar.label}</span>
              <span aria-hidden="true" className="relative h-2 overflow-hidden rounded-full bg-surface-2">
                {layout.diverging ? (
                  <span data-testid={`${testId}-zero`} className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-line-strong" />
                ) : null}
                <span
                  className={`absolute inset-y-0 rounded-full ${fillTone}`}
                  style={{ left: `${segment.left}%`, width: `${segment.width}%` }}
                />
              </span>
              <InspectableRef
                snapshotId={snapshotId}
                inspectionRef={{ kind: valueRefKind(bar), id: bar.value_ref }}
                shownAs={bar.format}
                className="num text-right text-fg underline decoration-dotted underline-offset-2"
              >
                {bar.format}
              </InspectableRef>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
