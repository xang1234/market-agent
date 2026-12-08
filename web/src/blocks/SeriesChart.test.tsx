import assert from 'node:assert/strict'
import test from 'node:test'

import { JSDOM } from 'jsdom'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'

import { installDomGlobals } from '../test/testDom.ts'
import { SeriesChart } from './SeriesChart.tsx'
import type { Series } from './types.ts'

const SERIES: ReadonlyArray<Series> = [
  { name: 'AMD', unit: '%', points: [{ x: '2026-08-22', y: 0 }, { x: '2026-08-23', y: -4 }, { x: '2026-08-24', y: -12 }] },
  { name: 'NVDA', unit: '%', points: [{ x: '2026-08-22', y: 0 }, { x: '2026-08-23', y: 6 }, { x: '2026-08-24', y: 18.4 }] },
  { name: 'AVGO', unit: '%', points: [{ x: '2026-08-22', y: 0 }, { x: '2026-08-23', y: 2 }, { x: '2026-08-24', y: 3 }] },
]

test('every line keeps its stroke width when the plot stretches', () => {
  const html = renderToStaticMarkup(<SeriesChart testId="c" ariaLabel="chart" series={SERIES} />)
  const paths = html.match(/<path [^>]*>/g) ?? []
  assert.equal(paths.length, 3)
  for (const path of paths) assert.match(path, /vector-effect="non-scaling-stroke"/)
})

test('a return chart draws its 0 baseline, axis labels, and each series end value', () => {
  const html = renderToStaticMarkup(<SeriesChart testId="c" ariaLabel="chart" series={SERIES} />)
  assert.match(html, /data-testid="c-zero"/)
  assert.match(html, />10%</)
  assert.match(html, />2026-08-22</)
  assert.match(html, />2026-08-24</)
  assert.match(html, />\+18\.4%</)
  assert.match(html, />-12\.0%</)
})

async function withChart(run: (doc: Document) => Promise<void>) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restore = installDomGlobals(dom.window as unknown as Window)
  const root = createRoot(dom.window.document.getElementById('root')!)
  try {
    await act(async () => root.render(<SeriesChart testId="c" ariaLabel="chart" series={SERIES} />))
    await run(dom.window.document)
  } finally {
    await act(async () => root.unmount())
    restore()
    dom.window.close()
  }
}

test('hovering a point lists every series there, highest value first, with a dot on each line', async () => {
  await withChart(async (doc) => {
    const plot = doc.querySelector('[data-testid="c"] svg')!.parentElement!
    plot.getBoundingClientRect = () => ({ left: 0, width: 300, top: 0, height: 160, right: 300, bottom: 160, x: 0, y: 0, toJSON: () => ({}) })
    await act(async () => {
      plot.dispatchEvent(new doc.defaultView!.MouseEvent('pointermove', { bubbles: true, clientX: 299 }))
    })
    const rows = [...doc.querySelectorAll('[data-testid="c-hover-row"]')].map((row) => row.textContent)
    assert.deepEqual(rows, ['NVDA+18.4%', 'AVGO+3.0%', 'AMD-12.0%'])
    assert.equal(doc.querySelectorAll('[data-testid="c-crosshair"] .rounded-full.ring-2').length, 3)
  })
})

test('clicking a legend entry hides its line, and the last line shown cannot be hidden', async () => {
  await withChart(async (doc) => {
    const buttons = () => [...doc.querySelectorAll<HTMLButtonElement>('[data-testid="c-legend"] li button')]
    const lines = () => doc.querySelectorAll('svg path[fill="none"]').length
    assert.deepEqual([...doc.querySelectorAll('[data-testid="c-legend"] li')].map((li) => li.textContent), ['AMD(%)', 'NVDA(%)', 'AVGO(%)'])

    await act(async () => buttons()[1].click())
    assert.equal(lines(), 2)
    assert.equal(buttons()[1].getAttribute('aria-pressed'), 'false')
    assert.doesNotMatch(doc.body.textContent ?? '', /\+18\.4%/)

    await act(async () => buttons()[0].click())
    assert.equal(lines(), 1)
    assert.equal(buttons()[2].disabled, true)

    await act(async () => buttons()[1].click())
    assert.equal(lines(), 2)
  })
})

test('new series data shows every line again, so a hidden choice never outlives the data it was made on', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restore = installDomGlobals(dom.window as unknown as Window)
  const root = createRoot(dom.window.document.getElementById('root')!)
  const lines = () => dom.window.document.querySelectorAll('svg path[fill="none"]').length
  try {
    await act(async () => root.render(<SeriesChart testId="c" ariaLabel="chart" series={SERIES} />))
    await act(async () => dom.window.document.querySelector<HTMLButtonElement>('[data-testid="c-legend"] li button')!.click())
    assert.equal(lines(), 2)
    // Another range where only the hidden series came back.
    await act(async () => root.render(<SeriesChart testId="c" ariaLabel="chart" series={SERIES.slice(0, 1)} />))
    assert.equal(lines(), 1)
  } finally {
    await act(async () => root.unmount())
    restore()
    dom.window.close()
  }
})
