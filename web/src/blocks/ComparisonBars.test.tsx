import assert from 'node:assert/strict'
import test from 'node:test'

import { JSDOM } from 'jsdom'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'

import { installDomGlobals } from '../test/testDom.ts'
import { EvidenceInspectorContext, type EvidenceInspectorContextValue } from '../evidence/evidenceInspectorContext.ts'
import { ComparisonBars } from './ComparisonBars.tsx'
import { barWidths } from './comparisonBars.ts'
import { comparisonBarsFixture } from './fixtures.ts'

const widths = (...values: number[]) => barWidths(values.map((value) => ({ value })))

test('bar widths scale to the largest magnitude in their group, keep a small value visible, and leave zero empty', () => {
  assert.deepEqual(widths(200, 100), [100, 50])
  assert.deepEqual(widths(-20, 10), [100, 50])
  assert.deepEqual(widths(1000, 1), [100, 4])
  assert.deepEqual(widths(5, 0), [100, 0])
  assert.deepEqual(widths(0, 0), [0, 0])
})

test('every bar figure is an inspectable control naming its sealed fact or series', () => {
  const html = renderToStaticMarkup(<ComparisonBars block={comparisonBarsFixture} />)
  for (const group of comparisonBarsFixture.groups) {
    for (const bar of group.bars) {
      const kind = bar.ref_kind ?? 'fact'
      assert.match(html, new RegExp(`data-inspection-kind="${kind}" data-inspection-id="${bar.value_ref}"[^>]*>${bar.format.replace('$', '\\$')}<`))
    }
  }
  assert.match(html, /AAPL 1\.57x MSFT/)
  assert.match(html, /FY2024/)
  assert.match(html, /aria-label="Legend"/)
})

test('clicking a bar figure opens the inspector on its ref with the text it shows', async () => {
  const opened: Array<Parameters<EvidenceInspectorContextValue['openInspection']>[0]> = []
  const inspector: EvidenceInspectorContextValue = {
    openInspection(input) { opened.push(input) },
    openBlockInspection() {},
    closeInspection() {},
  }
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(<EvidenceInspectorContext.Provider value={inspector}><ComparisonBars block={comparisonBarsFixture} /></EvidenceInspectorContext.Provider>)
    })
    await act(async () => dom.window.document.querySelector<HTMLElement>('button[data-inspection-kind="series"]')!.click())
    await act(async () => root.unmount())
  } finally {
    restoreGlobals()
  }
  const bar = comparisonBarsFixture.groups[1]!.bars[0]!
  assert.deepEqual(opened, [{ snapshotId: comparisonBarsFixture.snapshot_id, ref: { kind: 'series', id: bar.value_ref }, shownAs: bar.format }])
})
