import { computeSparklineGeometry, SPARKLINE_DEFAULTS } from '../symbol/sparklineGeometry.ts'
import type { Series } from './types.ts'

export const SERIES_CHART_DEFAULTS = {
  width: 480,
  height: 160,
} as const

// One plotted point in chart-pixel space, for crosshair hover lookup.
export type SeriesChartPoint = {
  x: number
  y: number
  value: number
  xLabel: string | number | undefined
}

export type SeriesPath = {
  // Position in the input series, which picks the series colour.
  index: number
  name: string
  unit: string | undefined
  d: string
  // Closed area path (down to the floor) for a single-series gradient fill.
  areaPath: string
  // End-of-line anchor for the series label.
  end: { x: number; y: number }
  // Per-point pixel coordinates (same scale math as `d`).
  points: ReadonlyArray<SeriesChartPoint>
}

export type SeriesYTick = { value: number; y: number; label: string }
export type SeriesXTick = { x: number; label: string }
export type SeriesEndLabel = { index: number; y: number; name: string; valueLabel: string }

export type SeriesGeometry = {
  paths: ReadonlyArray<SeriesPath>
  yDomain: readonly [number, number]
  width: number
  height: number
  yTicks: ReadonlyArray<SeriesYTick>
  // Where 0 sits when the domain reaches it, so a return chart can draw its baseline.
  zeroY: number | null
  xTicks: ReadonlyArray<SeriesXTick>
  // Top to bottom, spaced so no two labels overlap.
  endLabels: ReadonlyArray<SeriesEndLabel>
}

// viewBox units, which match CSS pixels at the default 160px plot height; a taller viewBox spaces labels tighter.
const END_LABEL_GAP = 13

export function computeSeriesYDomain(series: ReadonlyArray<Series>): readonly [number, number] | null {
  let lo = Number.POSITIVE_INFINITY
  let hi = Number.NEGATIVE_INFINITY
  for (const s of series) {
    for (const point of s.points) {
      if (point.y < lo) lo = point.y
      if (point.y > hi) hi = point.y
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null
  return [lo, hi]
}

// Builds one SVG path per series, sharing a y-domain so multiple series
// fit on the same plot. Re-uses sparklineGeometry's path math (flat-series
// + baseline edge cases stay covered by its existing tests). Hidden series
// (by input index) leave the plot and the y-domain.
export function computeSeriesGeometry(
  series: ReadonlyArray<Series>,
  options: { width?: number; height?: number; hidden?: ReadonlySet<number> } = {},
): SeriesGeometry | null {
  const width = options.width ?? SERIES_CHART_DEFAULTS.width
  const height = options.height ?? SERIES_CHART_DEFAULTS.height
  const shown = series.flatMap((s, index) => (options.hidden?.has(index) ? [] : [{ s, index }]))
  const yDomain = computeSeriesYDomain(shown.map(({ s }) => s))
  if (yDomain === null) return null

  const paths: SeriesPath[] = []
  for (const { s, index } of shown) {
    const values = s.points.map((p) => p.y)
    const geom = computeSparklineGeometry({ values, domain: yDomain, width, height })
    if (geom === null) continue
    // Pixel coordinates come straight from the shared projection that built
    // the path, annotated with the data values for hover readouts.
    const points = s.points.map((point, i) => ({
      x: geom.points[i].x,
      y: geom.points[i].y,
      value: point.y,
      xLabel: point.label ?? point.x,
    }))
    paths.push({ index, name: s.name, unit: s.unit, d: geom.path, areaPath: geom.areaPath, end: geom.end, points })
  }
  if (paths.length === 0) return null

  const [lo, hi] = yDomain
  // The same projection computeSparklineGeometry applies, flat-series guard included.
  const { padY } = SPARKLINE_DEFAULTS
  const projectY = (value: number) => (hi === lo ? height / 2 : padY + (1 - (value - lo) / (hi - lo)) * (height - padY * 2))
  const units = new Set(paths.map((path) => path.unit))
  const unit = units.size === 1 ? paths[0].unit : undefined
  const zeroY = lo <= 0 && hi >= 0 ? projectY(0) : null

  const tickSet = niceTicks(lo, hi)
  const yTicks = tickSet.ticks.map((value) => ({
    value,
    y: projectY(value),
    label: withUnit(formatTickNumber(value, tickSet.decimals, tickSet.compactDecimals), unit),
  }))

  const longest = paths.reduce((a, b) => (b.points.length > a.points.length ? b : a)).points
  const xTicks = [...new Set([0, Math.floor((longest.length - 1) / 2), longest.length - 1])].map((i) => ({
    x: longest[i].x,
    label: String(longest[i].xLabel ?? ''),
  }))

  const ends = paths
    .map((path) => ({
      index: path.index,
      y: path.end.y,
      name: path.name,
      valueLabel: formatSeriesValue(path.points[path.points.length - 1].value, path.unit, zeroY !== null),
    }))
    .sort((a, b) => a.y - b.y)
  const spread = spreadLabels(ends.map((label) => label.y), END_LABEL_GAP / 2, height - END_LABEL_GAP / 2, END_LABEL_GAP)
  const endLabels = ends.map((label, i) => ({ ...label, y: spread[i] }))

  return { paths, yDomain, width, height, yTicks, zeroY, xTicks, endLabels }
}

const COMPACT_TIERS = [
  { threshold: 1e12, power: 12, suffix: 'T' },
  { threshold: 1e9, power: 9, suffix: 'B' },
  { threshold: 1e6, power: 6, suffix: 'M' },
] as const

// The readout for one value: a return (a % series whose domain reaches 0) carries its sign.
// Keep exact digits below 1M so high-priced symbols (Dow, Nikkei, BRK.A) and volume counts
// never lose precision; compact only from 1M up (revenues, market caps).
export function formatSeriesValue(value: number, unit: string | undefined, signed: boolean): string {
  if (unit === '%') {
    const clean = Math.abs(value) < 0.05 ? 0 : value
    const text =
      formatCompact(clean, { maximumFractionDigits: 2 }) ??
      clean.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    return `${signed && clean > 0 ? '+' : ''}${text}%`
  }
  if (unit === 'USD' || unit === '$') {
    const clean = Math.abs(value) < 0.005 ? 0 : value
    const text =
      formatCompact(clean, { maximumFractionDigits: 2 }) ??
      clean.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    return withUnit(text, unit)
  }
  const clean = Math.abs(value) < 0.005 ? 0 : value
  const text =
    formatCompact(clean, { maximumFractionDigits: 2 }) ??
    clean.toLocaleString('en-US', { maximumFractionDigits: Math.abs(clean) >= 1000 ? 0 : 2 })
  return unit ? `${text} ${unit}` : text
}

function formatCompact(value: number, digits: Intl.NumberFormatOptions): string | null {
  const abs = Math.abs(value)
  for (const tier of COMPACT_TIERS) {
    if (abs >= tier.threshold) {
      return `${(value / tier.threshold).toLocaleString('en-US', digits)}${tier.suffix}`
    }
  }
  return null
}

function formatTickNumber(value: number, decimals: number, compactDecimals: (power: number) => number): string {
  const abs = Math.abs(value)
  for (const tier of COMPACT_TIERS) {
    if (abs >= tier.threshold) {
      const cd = compactDecimals(tier.power)
      if (cd <= 3) {
        return `${(value / tier.threshold).toLocaleString('en-US', {
          minimumFractionDigits: cd,
          maximumFractionDigits: cd,
        })}${tier.suffix}`
      }
      break
    }
  }
  return value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

function withUnit(text: string, unit: string | undefined): string {
  if (unit === '%') return `${text}%`
  if (unit === 'USD' || unit === '$') return text.startsWith('-') ? `-$${text.slice(1)}` : `$${text}`
  return text
}

type NiceTickSet = {
  ticks: ReadonlyArray<number>
  decimals: number
  // Fraction digits needed to distinguish adjacent ticks after dividing by 10^power.
  compactDecimals: (power: number) => number
}

// Round-number ticks inside [lo, hi]: the largest 1/2/2.5/5 step that still
// gives three. That is three or four ticks for most domains and five at most.
function niceTicks(lo: number, hi: number): NiceTickSet {
  if (hi === lo) {
    return {
      ticks: [lo === 0 ? 0 : lo],
      decimals: 2,
      compactDecimals: () => 2,
    }
  }
  const exponent = Math.floor(Math.log10(hi - lo))
  for (const e of [exponent, exponent - 1]) {
    for (const mantissa of [5, 2.5, 2, 1]) {
      const step = mantissa * 10 ** e
      const first = Math.ceil(lo / step - 1e-9)
      const count = Math.floor(hi / step + 1e-9) - first + 1
      if (count < 3) continue
      const half = mantissa === 2.5 ? 1 : 0
      const decimals = Math.max(0, -e + half)
      const ticks = Array.from({ length: count }, (_, k) => {
        const rounded = Number(((first + k) * step).toFixed(decimals))
        return rounded === 0 ? 0 : rounded
      })
      return {
        ticks,
        decimals,
        compactDecimals: (power: number) => Math.max(0, power - e + half),
      }
    }
  }
  return { ticks: [], decimals: 0, compactDecimals: () => 0 }
}

// Pushes sorted positions apart to at least `gap`, kept inside [min, max]:
// down from the top, then back up from the bottom when the last one spills.
function spreadLabels(sorted: ReadonlyArray<number>, min: number, max: number, gap: number): number[] {
  const ys = sorted.map((y) => Math.min(max, Math.max(min, y)))
  for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + gap)
  for (let i = ys.length - 1; i >= 0; i--) {
    const limit = i === ys.length - 1 ? max : ys[i + 1] - gap
    if (ys[i] > limit) ys[i] = limit
  }
  return ys
}
