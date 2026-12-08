import { memo, useEffect, useId, useMemo, useRef, useState, type PointerEvent, type ReactElement } from 'react'
import type { Series } from './types.ts'
import { computeSeriesGeometry, type SeriesGeometry } from './seriesGeometry.ts'

const SERIES_PALETTE: ReadonlyArray<{ stroke: string; bg: string; text: string }> = [
  { stroke: 'stroke-blue-500', bg: 'bg-blue-500', text: 'text-blue-500' },
  { stroke: 'stroke-emerald-500', bg: 'bg-emerald-500', text: 'text-emerald-500' },
  { stroke: 'stroke-amber-500', bg: 'bg-amber-500', text: 'text-amber-500' },
  { stroke: 'stroke-rose-500', bg: 'bg-rose-500', text: 'text-rose-500' },
  { stroke: 'stroke-violet-500', bg: 'bg-violet-500', text: 'text-violet-500' },
  { stroke: 'stroke-teal-500', bg: 'bg-teal-500', text: 'text-teal-500' },
]

const paletteAt = (index: number) => SERIES_PALETTE[index % SERIES_PALETTE.length]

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
  const geometry = useMemo(() => computeSeriesGeometry(series, { width, height }), [series, width, height])
  // useId() contains colons (":r0:") which break url(#…) gradient references.
  const gradientId = `series-fill-${useId().replace(/:/g, '')}`
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  // The wrapper's box, read once per hover rather than on every move.
  const rectRef = useRef<DOMRect | null>(null)
  useEffect(() => {
    const forget = () => { rectRef.current = null }
    window.addEventListener('resize', forget)
    return () => window.removeEventListener('resize', forget)
  }, [])
  if (geometry === null) return null

  // Crosshair index from pointer position: points are evenly spaced on x, so
  // the nearest index is a pure proportion of the wrapper width (works with
  // preserveAspectRatio="none" where SVG pixels stretch with the element).
  const maxPoints = Math.max(...geometry.paths.map((path) => path.points.length))

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (maxPoints < 2) return
    const rect = (rectRef.current ??= event.currentTarget.getBoundingClientRect())
    if (rect.width === 0) return
    const rel = (event.clientX - rect.left) / rect.width
    setHoverIndex(Math.max(0, Math.min(maxPoints - 1, Math.round(rel * (maxPoints - 1)))))
  }

  // Hovering re-renders only the crosshair: the plot, labels and legend are memoized on geometry.
  return (
    <div data-testid={testId} className="flex flex-col gap-2">
      <div
        className="relative"
        onPointerEnter={(event) => { rectRef.current = event.currentTarget.getBoundingClientRect() }}
        onPointerMove={onPointerMove}
        onPointerLeave={() => {
          rectRef.current = null
          setHoverIndex(null)
        }}
      >
        <SeriesPlot testId={testId} ariaLabel={ariaLabel} geometry={geometry} gradientId={gradientId} />
        {hoverIndex !== null ? (
          <SeriesCrosshair testId={testId} geometry={geometry} index={hoverIndex} />
        ) : null}
      </div>
      <SeriesLegend testId={testId} series={geometry.paths} />
    </div>
  )
}

const SeriesPlot = memo(function SeriesPlot({
  testId,
  ariaLabel,
  geometry,
  gradientId,
}: {
  testId: string
  ariaLabel: string
  geometry: SeriesGeometry
  gradientId: string
}): ReactElement {
  // A gradient area fill only reads cleanly under a single line; with multiple
  // overlapping series the translucent fills muddy each other, so the fill is
  // reserved for the single-series (price-style) case. currentColor lets one
  // text-color class drive both the stops and the line.
  const single = geometry.paths.length === 1
  const fillColorClass = single ? paletteAt(0).text : ''
  return (
    <>
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${geometry.width} ${geometry.height}`}
        className={`h-40 w-full ${fillColorClass}`}
        preserveAspectRatio="none"
      >
        {single ? (
          <>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity={0.22} />
                <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
              </linearGradient>
            </defs>
            <path d={geometry.paths[0].areaPath} fill={`url(#${gradientId})`} stroke="none" />
          </>
        ) : null}
        {geometry.paths.map((path, index) => (
          <path
            key={`${testId}-path-${index}`}
            d={path.d}
            fill="none"
            strokeWidth={1.5}
            className={paletteAt(index).stroke}
          />
        ))}
      </svg>
      <SeriesEndLabels testId={testId} geometry={geometry} />
    </>
  )
})

// Vertical rule + per-series value readout at the hovered point index,
// rendered as an HTML overlay (same reasoning as SeriesEndLabels: SVG text
// would stretch under preserveAspectRatio="none").
function SeriesCrosshair({
  testId,
  geometry,
  index,
}: {
  testId: string
  geometry: SeriesGeometry
  index: number
}): ReactElement | null {
  const anchor = geometry.paths.find((path) => path.points[index] !== undefined)?.points[index]
  if (anchor === undefined) return null
  const leftPct = (anchor.x / geometry.width) * 100
  return (
    <div data-testid={`${testId}-crosshair`} aria-hidden className="pointer-events-none absolute inset-0">
      <div
        className="absolute inset-y-0 border-l border-dashed border-line-strong"
        style={{ left: `${leftPct}%` }}
      />
      <div
        className={`absolute top-1 flex flex-col gap-0.5 rounded-md border border-line bg-surface/95 px-2 py-1 text-[10px] shadow-md ${leftPct > 60 ? '-translate-x-[calc(100%+6px)]' : 'translate-x-1.5'}`}
        style={{ left: `${leftPct}%` }}
      >
        <span className="num text-faint">{String(anchor.xLabel ?? '')}</span>
        {geometry.paths.map((path, seriesIndex) => {
          const point = path.points[index]
          if (point === undefined) return null
          return (
            <span
              key={`${testId}-hover-${seriesIndex}`}
              className={`num font-medium ${paletteAt(seriesIndex).text}`}
            >
              {path.name}: {formatHoverValue(point.value)}
              {path.unit !== undefined && path.unit.length > 0 ? path.unit : ''}
            </span>
          )
        })}
      </div>
    </div>
  )
}

function formatHoverValue(value: number): string {
  return Math.abs(value) >= 1000
    ? value.toLocaleString('en-US', { maximumFractionDigits: 0 })
    : value.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

// End-of-line labels rendered as an HTML overlay rather than SVG <text>: the
// chart uses preserveAspectRatio="none", which stretches inline text, so the
// labels are positioned by percentage over the (relative) chart instead.
function SeriesEndLabels({
  testId,
  geometry,
}: {
  testId: string
  geometry: SeriesGeometry
}): ReactElement {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {geometry.paths.map((path, index) => (
        <span
          key={`${testId}-end-${index}`}
          className={`absolute -translate-x-full -translate-y-1/2 rounded bg-surface/75 px-1 text-[10px] font-medium ${paletteAt(index).text}`}
          style={{
            left: `${(path.end.x / geometry.width) * 100}%`,
            top: `${(path.end.y / geometry.height) * 100}%`,
          }}
        >
          {path.name}
        </span>
      ))}
    </div>
  )
}

type SeriesLegendProps = {
  testId: string
  series: ReadonlyArray<{ name: string; unit: string | undefined }>
}

const SeriesLegend = memo(function SeriesLegend({ testId, series }: SeriesLegendProps): ReactElement | null {
  if (series.length === 0) return null
  return (
    <ul data-testid={`${testId}-legend`} className="flex flex-wrap gap-3 text-xs text-muted">
      {series.map((s, index) => (
        <li key={`${testId}-legend-${index}`} className="flex items-center gap-1">
          <span aria-hidden className={`inline-block h-2 w-3 rounded ${paletteAt(index).bg}`} />
          <span>{s.name}</span>
          {s.unit !== undefined && s.unit.length > 0 ? (
            <span className="text-faint">({s.unit})</span>
          ) : null}
        </li>
      ))}
    </ul>
  )
})
