import { memo, useCallback, useId, useMemo, useState, type PointerEvent, type ReactElement } from 'react'
import type { Series } from './types.ts'
import { computeSeriesGeometry, formatSeriesValue, type SeriesGeometry } from './seriesGeometry.ts'

const SERIES_PALETTE: ReadonlyArray<{ stroke: string; bg: string; text: string }> = [
  { stroke: 'stroke-chart-1', bg: 'bg-chart-1', text: 'text-chart-1' },
  { stroke: 'stroke-chart-2', bg: 'bg-chart-2', text: 'text-chart-2' },
  { stroke: 'stroke-chart-3', bg: 'bg-chart-3', text: 'text-chart-3' },
  { stroke: 'stroke-chart-4', bg: 'bg-chart-4', text: 'text-chart-4' },
  { stroke: 'stroke-chart-5', bg: 'bg-chart-5', text: 'text-chart-5' },
  { stroke: 'stroke-chart-6', bg: 'bg-chart-6', text: 'text-chart-6' },
]

const paletteAt = (index: number) => SERIES_PALETTE[index % SERIES_PALETTE.length]

const pct = (part: number, whole: number) => `${(part / whole) * 100}%`

type LegendItem = { index: number; name: string; unit: string | undefined }

const NONE_HIDDEN: ReadonlySet<number> = new Set()

const flipped = (set: ReadonlySet<number>, index: number): ReadonlySet<number> => {
  const next = new Set(set)
  if (!next.delete(index)) next.add(index)
  return next
}

type SeriesChartProps = {
  testId: string
  ariaLabel: string
  series: ReadonlyArray<Series>
  width?: number
  height?: number
}

export function SeriesChart({
  testId,
  ariaLabel,
  series,
  width,
  height,
}: SeriesChartProps): ReactElement | null {
  const [toggles, setToggles] = useState(() => ({ series, hidden: NONE_HIDDEN }))
  // New data, such as another range, starts with every series shown.
  const hidden = toggles.series === series ? toggles.hidden : NONE_HIDDEN
  const toggle = useCallback(
    (index: number) => setToggles((prev) => ({ series, hidden: flipped(prev.series === series ? prev.hidden : NONE_HIDDEN, index) })),
    [series],
  )
  const geometry = useMemo(() => computeSeriesGeometry(series, { width, height, hidden }), [series, width, height, hidden])
  // A series needs two points to draw, the same cut computeSparklineGeometry makes.
  const legend = useMemo(
    () => series.flatMap((s, index) => (s.points.length >= 2 ? [{ index, name: s.name, unit: s.unit }] : [])),
    [series],
  )
  // useId() contains colons (":r0:") which break url(#…) gradient references.
  const gradientId = `series-fill-${useId().replace(/:/g, '')}`
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  if (geometry === null) return null

  // Hovering re-renders only the crosshair: the plot, axes and legend are memoized.
  return (
    <div data-testid={testId} className="flex flex-col gap-2">
      <SeriesLegend testId={testId} items={legend} hidden={hidden} onToggle={toggle} />
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] grid-rows-[10rem_auto] gap-x-2">
        <SeriesPlot testId={testId} ariaLabel={ariaLabel} geometry={geometry} gradientId={gradientId} onHover={setHoverIndex} />
        {hoverIndex !== null ? (
          <SeriesCrosshair testId={testId} geometry={geometry} index={hoverIndex} />
        ) : null}
      </div>
    </div>
  )
}

// Labels stacked in one grid cell, each nudged to its own height: the column
// grows to the widest label, which absolutely positioned labels cannot do.
function PinnedLabels({ className, children }: { className: string; children: ReactElement[] }): ReactElement {
  return <div aria-hidden className={`pointer-events-none grid grid-rows-1 text-[10px] ${className}`}>{children}</div>
}

const PINNED_LABEL_CLASS = 'relative col-start-1 row-start-1 self-start -translate-y-1/2 whitespace-nowrap'

const SeriesPlot = memo(function SeriesPlot({
  testId,
  ariaLabel,
  geometry,
  gradientId,
  onHover,
}: {
  testId: string
  ariaLabel: string
  geometry: SeriesGeometry
  gradientId: string
  onHover: (index: number | null) => void
}): ReactElement {
  // Crosshair index from pointer position: points are evenly spaced on x, so
  // the nearest index is a pure proportion of the plot width (works with
  // preserveAspectRatio="none" where SVG pixels stretch with the element).
  const maxPoints = Math.max(...geometry.paths.map((path) => path.points.length))
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (maxPoints < 2) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width === 0) return
    const rel = (event.clientX - rect.left) / rect.width
    onHover(Math.max(0, Math.min(maxPoints - 1, Math.round(rel * (maxPoints - 1)))))
  }

  // A gradient area fill only reads cleanly under a single line; with multiple
  // overlapping series the translucent fills muddy each other, so the fill is
  // reserved for the single-series (price-style) case. currentColor lets one
  // text-color class drive both the stops and the line.
  const single = geometry.paths.length === 1
  const fillColorClass = single ? paletteAt(geometry.paths[0].index).text : ''
  // The baseline replaces the gridline at 0.
  const gridTicks = geometry.yTicks.filter((tick) => !(geometry.zeroY !== null && tick.value === 0))
  return (
    <>
      <PinnedLabels className="col-start-1 row-start-1 justify-items-end text-faint">
        {geometry.yTicks.map((tick) => (
          <span key={`${testId}-y-${tick.value}`} className={`${PINNED_LABEL_CLASS} num`} style={{ top: pct(tick.y, geometry.height) }}>
            {tick.label}
          </span>
        ))}
      </PinnedLabels>
      <div className="relative col-start-2 row-start-1" onPointerMove={onPointerMove} onPointerLeave={() => onHover(null)}>
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${geometry.width} ${geometry.height}`}
          className={`h-40 w-full ${fillColorClass}`}
          preserveAspectRatio="none"
        >
          {gridTicks.map((tick) => (
            <line
              key={`${testId}-grid-${tick.value}`}
              x1={0}
              x2={geometry.width}
              y1={tick.y}
              y2={tick.y}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              className="stroke-line"
            />
          ))}
          {geometry.zeroY !== null ? (
            <line
              data-testid={`${testId}-zero`}
              x1={0}
              x2={geometry.width}
              y1={geometry.zeroY}
              y2={geometry.zeroY}
              strokeWidth={1}
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
              className="stroke-faint"
            />
          ) : null}
          {single ? (
            <>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="currentColor" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
                </linearGradient>
              </defs>
              <path d={geometry.paths[0].areaPath} fill={`url(#${gradientId})`} stroke="none" vectorEffect="non-scaling-stroke" />
            </>
          ) : null}
          {geometry.paths.map((path) => (
            <path
              key={`${testId}-path-${path.index}`}
              d={path.d}
              fill="none"
              strokeWidth={1.75}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className={paletteAt(path.index).stroke}
            />
          ))}
        </svg>
      </div>
      <PinnedLabels className="col-start-3 row-start-1">
        {geometry.endLabels.map((label) => (
          <span
            key={`${testId}-end-${label.index}`}
            className={`${PINNED_LABEL_CLASS} flex items-baseline gap-1 font-medium`}
            style={{ top: pct(label.y, geometry.height) }}
          >
            <span className={paletteAt(label.index).text}>{label.name}</span>
            <span className="num text-fg-soft">{label.valueLabel}</span>
          </span>
        ))}
      </PinnedLabels>
      <div aria-hidden className="pointer-events-none relative col-start-2 row-start-2 h-5 text-[10px] text-faint">
        {geometry.xTicks.map((tick, i) => (
          <span
            key={`${testId}-x-${i}`}
            className={`num absolute top-1 whitespace-nowrap ${i === 0 ? '' : i === geometry.xTicks.length - 1 ? '-translate-x-full' : '-translate-x-1/2'}`}
            style={{ left: pct(tick.x, geometry.width) }}
          >
            {tick.label}
          </span>
        ))}
      </div>
    </>
  )
})

// Vertical rule, a dot on each line, and a readout of every series at the
// hovered point, highest first. HTML rather than SVG: preserveAspectRatio="none"
// would stretch text and turn the dots into ellipses.
function SeriesCrosshair({
  testId,
  geometry,
  index,
}: {
  testId: string
  geometry: SeriesGeometry
  index: number
}): ReactElement | null {
  const active = geometry.paths.flatMap((path) => {
    const point = path.points[index]
    return point === undefined ? [] : [{ path, point }]
  })
  if (active.length === 0) return null
  const anchor = active[0].point
  const leftPct = (anchor.x / geometry.width) * 100
  const rows = [...active].sort((a, b) => b.point.value - a.point.value)
  return (
    <div
      data-testid={`${testId}-crosshair`}
      aria-hidden
      className="pointer-events-none relative col-start-2 row-start-1"
    >
      <div className="absolute inset-y-0 border-l border-dashed border-line-strong" style={{ left: `${leftPct}%` }} />
      {active.map(({ path, point }) => (
        <span
          key={`${testId}-dot-${path.index}`}
          className={`absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface ${paletteAt(path.index).bg}`}
          style={{ left: pct(point.x, geometry.width), top: pct(point.y, geometry.height) }}
        />
      ))}
      <div
        className={`absolute top-1 flex flex-col gap-0.5 rounded-md border border-line bg-surface/95 px-2 py-1 text-[10px] shadow-md ${leftPct > 60 ? '-translate-x-[calc(100%+6px)]' : 'translate-x-1.5'}`}
        style={{ left: `${leftPct}%` }}
      >
        <span className="num text-faint">{String(anchor.xLabel ?? '')}</span>
        {rows.map(({ path, point }) => (
          <span
            key={`${testId}-hover-${path.index}`}
            data-testid={`${testId}-hover-row`}
            className="flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-1">
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${paletteAt(path.index).bg}`} />
              <span className="font-medium text-fg-soft">{path.name}</span>
            </span>
            <span className={`num font-medium ${paletteAt(path.index).text}`}>
              {formatSeriesValue(point.value, path.unit, geometry.zeroY !== null)}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

type SeriesLegendProps = {
  testId: string
  items: ReadonlyArray<LegendItem>
  hidden: ReadonlySet<number>
  onToggle: (index: number) => void
}

// Click a series to hide it and rescale the rest; the last one shown stays.
const SeriesLegend = memo(function SeriesLegend({ testId, items, hidden, onToggle }: SeriesLegendProps): ReactElement | null {
  if (items.length === 0) return null
  const shownCount = items.length - hidden.size
  return (
    <ul data-testid={`${testId}-legend`} className="flex flex-wrap items-center gap-x-1 gap-y-1 text-xs">
      {items.map((item) => {
        const shown = !hidden.has(item.index)
        return (
          <li key={`${testId}-legend-${item.index}`}>
            <button
              type="button"
              aria-pressed={shown}
              disabled={shown && shownCount === 1}
              onClick={() => onToggle(item.index)}
              className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 hover:bg-surface-hover disabled:cursor-default disabled:hover:bg-transparent ${shown ? '' : 'opacity-50'}`}
            >
              <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${paletteAt(item.index).bg}`} />
              <span className={`font-medium ${shown ? 'text-fg-soft' : 'text-muted line-through'}`}>{item.name}</span>
              {item.unit !== undefined && item.unit.length > 0 ? (
                <span className="text-faint">({item.unit})</span>
              ) : null}
            </button>
          </li>
        )
      })}
    </ul>
  )
})
