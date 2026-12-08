import assert from 'node:assert/strict'
import test from 'node:test'
import { computeSeriesGeometry, computeSeriesYDomain, formatSeriesValue } from './seriesGeometry.ts'
import type { Series } from './types.ts'

const seriesA: Series = {
  name: 'A',
  unit: 'USD',
  points: [
    { x: '2024-01', y: 10 },
    { x: '2024-02', y: 12 },
    { x: '2024-03', y: 11 },
  ],
}
const seriesB: Series = {
  name: 'B',
  points: [
    { x: '2024-01', y: 4 },
    { x: '2024-02', y: 6 },
    { x: '2024-03', y: 8 },
  ],
}

test('computeSeriesYDomain spans every point across every series', () => {
  const domain = computeSeriesYDomain([seriesA, seriesB])
  assert.deepEqual(domain, [4, 12])
})

test('computeSeriesYDomain returns null when no series carry any points', () => {
  assert.equal(computeSeriesYDomain([]), null)
  assert.equal(computeSeriesYDomain([{ name: 'empty', points: [] }]), null)
})

test('computeSeriesGeometry produces one path per non-empty series with a shared y-domain', () => {
  const geom = computeSeriesGeometry([seriesA, seriesB])
  assert.ok(geom !== null)
  assert.deepEqual(geom.yDomain, [4, 12])
  assert.equal(geom.paths.length, 2)
  for (const path of geom.paths) {
    assert.ok(path.d.startsWith('M '), 'every path begins with a Move command')
    assert.ok(path.d.includes('L '), 'and continues with at least one Line command')
  }
  assert.equal(geom.paths[0].unit, 'USD')
  assert.equal(geom.paths[1].unit, undefined)
})

test('computeSeriesGeometry skips series with fewer than 2 points but keeps the rest', () => {
  const sparse: Series = { name: 'sparse', points: [{ x: 1, y: 1 }] }
  const geom = computeSeriesGeometry([seriesA, sparse])
  assert.ok(geom !== null)
  assert.equal(geom.paths.length, 1)
  assert.equal(geom.paths[0].name, 'A')
})

test('computeSeriesGeometry returns null if no series can produce a path', () => {
  const empty: Series = { name: 'empty', points: [] }
  const sparse: Series = { name: 'sparse', points: [{ x: 1, y: 1 }] }
  assert.equal(computeSeriesGeometry([empty, sparse]), null)
})

test('computeSeriesGeometry honors width/height overrides', () => {
  const geom = computeSeriesGeometry([seriesA], { width: 100, height: 50 })
  assert.ok(geom !== null)
  assert.equal(geom.width, 100)
  assert.equal(geom.height, 50)
})

test('each path carries an area fill closed to the floor and an end anchor at the right edge', () => {
  const geom = computeSeriesGeometry([seriesA], { width: 100, height: 50 })
  assert.ok(geom !== null)
  const path = geom!.paths[0]
  // Area path extends the line and closes back to a baseline (Z).
  assert.ok(path.areaPath.startsWith(path.d), 'area path begins with the line path')
  assert.ok(path.areaPath.trimEnd().endsWith('Z'), 'area path is a closed polygon')
  // End anchor sits at the right edge (last x = width - padX) and within bounds.
  assert.ok(path.end.x > 90 && path.end.x <= 100, `end.x near right edge, got ${path.end.x}`)
  assert.ok(path.end.y >= 0 && path.end.y <= 50, `end.y within height, got ${path.end.y}`)
})

test('computeSeriesGeometry exposes per-point pixel coordinates', () => {
  const geometry = computeSeriesGeometry(
    [{ name: 'A', points: [{ x: 'Q1', y: 0 }, { x: 'Q2', y: 10 }] }],
    { width: 100, height: 50 },
  )
  assert.ok(geometry !== null)
  const pts = geometry.paths[0].points
  assert.equal(pts.length, 2)
  assert.equal(pts[0].xLabel, 'Q1')
  assert.equal(pts[0].value, 0)
  assert.ok(pts[0].x < pts[1].x, 'x increases left to right')
  assert.ok(pts[0].y > pts[1].y, 'higher value sits higher on the chart (smaller y)')
})

test('per-point coordinates handle a flat series via the mid-line guard', () => {
  const geometry = computeSeriesGeometry(
    [{ name: 'Flat', points: [{ x: 1, y: 5 }, { x: 2, y: 5 }] }],
    { width: 100, height: 50 },
  )
  assert.ok(geometry !== null)
  const pts = geometry.paths[0].points
  assert.equal(pts[0].y, pts[1].y)
  assert.ok(pts[0].y > 0 && pts[0].y < 50, 'flat series centered, not on the floor')
})

const returns = (name: string, ys: ReadonlyArray<number>): Series => ({
  name,
  unit: '%',
  points: ys.map((y, i) => ({ x: `2026-08-${String(20 + i).padStart(2, '0')}`, y })),
})

test('y ticks are three to five round values inside the domain, labelled in the shared unit', () => {
  const geometry = computeSeriesGeometry([returns('NVDA', [0, 6, 18.4]), returns('AMD', [0, -4, -12])])
  assert.ok(geometry !== null)
  assert.deepEqual(geometry.yTicks.map((tick) => tick.value), [-10, 0, 10])
  assert.deepEqual(geometry.yTicks.map((tick) => tick.label), ['-10%', '0%', '10%'])
  for (const tick of geometry.yTicks) assert.ok(tick.y > 0 && tick.y < geometry.height)
  assert.ok(geometry.yTicks[0].y > geometry.yTicks[2].y, 'a higher value sits higher on the chart')

  for (const [lo, hi] of [[4, 12], [0.1, 14.9], [412.1, 419.8], [85.8e9, 119.6e9], [-0.03, 0.07]]) {
    const ticks = computeSeriesGeometry([{ name: 'S', points: [{ x: 1, y: lo }, { x: 2, y: hi }] }])!.yTicks
    assert.ok(ticks.length >= 3 && ticks.length <= 5, `${lo}..${hi} gave ${ticks.length} ticks`)
    for (const tick of ticks) assert.ok(tick.value >= lo && tick.value <= hi, `${tick.value} inside ${lo}..${hi}`)
  }
})

test('large tick values print compactly without collapsing narrow ranges into duplicate labels', () => {
  const revenue = computeSeriesGeometry([{ name: 'AAPL', unit: 'USD', points: [{ x: 1, y: 85.8e9 }, { x: 2, y: 119.6e9 }] }])!
  assert.deepEqual(revenue.yTicks.map((tick) => tick.label), ['$90B', '$100B', '$110B'])

  const narrowBillions = computeSeriesGeometry([{ name: 'REV', unit: 'USD', points: [{ x: 1, y: 85.8e9 }, { x: 2, y: 86.2e9 }] }])!
  assert.deepEqual(narrowBillions.yTicks.map((tick) => tick.label), ['$85.8B', '$86.0B', '$86.2B'])

  for (const [lo, hi] of [[40010, 40180], [712350, 712520], [10_000_000, 10_000_170], [1.0e9, 2.0e9]]) {
    const labels = computeSeriesGeometry([{ name: 'IDX', unit: 'USD', points: [{ x: 1, y: lo }, { x: 2, y: hi }] }])!.yTicks.map((tick) => tick.label)
    assert.equal(new Set(labels).size, labels.length, `${lo}..${hi} produced duplicate ticks: ${labels.join(', ')}`)
  }
})

test('the zero baseline sits exactly where a 0 value is plotted, and only when the domain reaches 0', () => {
  const geometry = computeSeriesGeometry([returns('NVDA', [0, 6, 18.4]), returns('AMD', [0, -4, -12])])
  assert.ok(geometry !== null)
  assert.equal(geometry.zeroY, geometry.paths[0].points[0].y)

  const price = computeSeriesGeometry([{ name: 'Close', points: [{ x: 1, y: 412 }, { x: 2, y: 419 }] }])
  assert.equal(price?.zeroY, null)
})

test('x ticks label the first, middle and last points', () => {
  const geometry = computeSeriesGeometry([returns('NVDA', [0, 1, 2, 3, 4])])
  assert.ok(geometry !== null)
  assert.deepEqual(geometry.xTicks.map((tick) => tick.label), ['2026-08-20', '2026-08-22', '2026-08-24'])
  assert.deepEqual(geometry.xTicks.map((tick) => tick.x), [0, 2, 4].map((i) => geometry.paths[0].points[i].x))
})

test('end labels of seven series ending together never overlap and stay on the plot', () => {
  const ends = [18.4, 18.1, 17.9, 18.3, 18.0, 17.8, 18.2]
  const geometry = computeSeriesGeometry(ends.map((end, i) => returns(`S${i}`, [0, -20, end])))
  assert.ok(geometry !== null)
  const ys = geometry.endLabels.map((label) => label.y)
  assert.equal(ys.length, 7)
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] >= 13 - 1e-9, `labels ${i - 1} and ${i} are ${ys[i] - ys[i - 1]} apart`)
  assert.ok(ys[0] >= 0 && ys[ys.length - 1] <= geometry.height)
  // Top to bottom follows the ending values, highest first.
  assert.deepEqual(geometry.endLabels.map((label) => label.name), ['S0', 'S3', 'S6', 'S1', 'S4', 'S2', 'S5'])
  assert.equal(geometry.endLabels[0].valueLabel, '+18.4%')
})

test('end labels near the floor are pushed up rather than off the plot', () => {
  const geometry = computeSeriesGeometry([returns('A', [10, -20]), returns('B', [10, -19.9]), returns('C', [10, -19.8])])
  assert.ok(geometry !== null)
  const ys = geometry.endLabels.map((label) => label.y)
  assert.ok(ys[ys.length - 1] <= geometry.height - 6.5)
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] >= 13 - 1e-9)
})

test('a hidden series leaves the plot and the y-domain, and the rest keep their colour index', () => {
  const geometry = computeSeriesGeometry([returns('NVDA', [0, 80]), returns('AMD', [0, 5])], { hidden: new Set([0]) })
  assert.ok(geometry !== null)
  assert.deepEqual(geometry.paths.map((path) => [path.index, path.name]), [[1, 'AMD']])
  assert.deepEqual(geometry.yDomain, [0, 5])
})

test('formatSeriesValue signs returns, keeps full precision below 1M, and suppresses signed zero', () => {
  assert.equal(formatSeriesValue(18.44, '%', true), '+18.4%')
  assert.equal(formatSeriesValue(-3, '%', true), '-3.0%')
  assert.equal(formatSeriesValue(-0.01, '%', true), '0.0%')
  assert.equal(formatSeriesValue(0.01, '%', true), '0.0%')
  assert.equal(formatSeriesValue(70.8, '%', false), '70.8%')
  assert.equal(formatSeriesValue(412.5, 'USD', false), '$412.50')
  assert.equal(formatSeriesValue(-2.5, 'USD', false), '-$2.50')
  assert.equal(formatSeriesValue(-0.001, 'USD', false), '$0.00')
  assert.equal(formatSeriesValue(44123.4, 'USD', false), '$44,123.40')
  assert.equal(formatSeriesValue(712415.5, 'USD', false), '$712,415.50')
  assert.equal(formatSeriesValue(85.84e9, 'USD', false), '$85.84B')
  assert.equal(formatSeriesValue(44123.4, undefined, false), '44,123')
  assert.equal(formatSeriesValue(1234.6, undefined, false), '1,235')
})
