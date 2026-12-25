import assert from 'node:assert/strict'
import test from 'node:test'

import { JSDOM } from 'jsdom'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

import { ScenarioModelerCard } from './ScenarioModelerCard.tsx'

function installDomGlobals(domWindow: Window): () => void {
  const globals = globalThis as unknown as {
    IS_REACT_ACT_ENVIRONMENT?: boolean
    document?: Document
    window?: Window
    navigator?: Navigator
  }
  const hadAct = Object.prototype.hasOwnProperty.call(globals, 'IS_REACT_ACT_ENVIRONMENT')
  const hadDoc = Object.prototype.hasOwnProperty.call(globals, 'document')
  const hadWin = Object.prototype.hasOwnProperty.call(globals, 'window')
  const prevAct = globals.IS_REACT_ACT_ENVIRONMENT
  const prevDoc = globals.document
  const prevWin = globals.window

  globals.IS_REACT_ACT_ENVIRONMENT = true
  globals.document = domWindow.document
  globals.window = domWindow

  return () => {
    if (hadAct) globals.IS_REACT_ACT_ENVIRONMENT = prevAct
    else delete globals.IS_REACT_ACT_ENVIRONMENT
    if (hadDoc) globals.document = prevDoc
    else delete globals.document
    if (hadWin) globals.window = prevWin
    else delete globals.window
  }
}

test('ScenarioModelerCard labels assumptions distinctly, applies presets, and exports TSV/CSV', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restore = installDomGlobals(dom.window as unknown as Window)

  const copied: string[] = []
  const origClipboard = Object.getOwnPropertyDescriptor(globalThis.navigator, 'clipboard')
  Object.defineProperty(globalThis.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text: string) => { copied.push(text) } },
  })

  const root = createRoot(dom.window.document.getElementById('root')!)
  try {
    await act(async () => {
      root.render(
        <ScenarioModelerCard
          subjectLabel="NVDA"
          initialBaseline={{
            currentPrice: 100,
            dilutedSharesMillions: 100,
            netCashMillions: 1000,
            baseRevenueMillions: 2000,
            baseFcfMillions: 400,
            ebitdaMarginPct: null,
            currency: 'USD',
          }}
          reportedFields={new Set(['currentPrice', 'baseRevenueMillions'])}
        />,
      )
    })

    const doc = dom.window.document
    const card = doc.querySelector('[data-testid="scenario-modeler-card"]')
    assert.ok(card, 'expected scenario modeler card')
    const text = card.textContent ?? ''
    assert.match(text, /User \/ Analyst Assumptions/)
    assert.match(text, /Risk\/Reward Skew/i)
    assert.match(text, /Implied 5Y IRR/i)
    assert.ok(doc.querySelector('[data-testid="scenario-skew-value"]')?.textContent)

    const baseGapBefore = doc.querySelector('[data-testid="scenario-gap-base"]')?.textContent
    const compounderBtn = doc.querySelector<HTMLButtonElement>('[data-testid="scenario-preset-compounder"]')
    assert.ok(compounderBtn)
    await act(async () => {
      compounderBtn.click()
    })
    const baseGapAfter = doc.querySelector('[data-testid="scenario-gap-base"]')?.textContent
    assert.notEqual(baseGapBefore, baseGapAfter, 'switching preset updates live conditional price gap')

    const exportBtn = doc.querySelector<HTMLButtonElement>('[data-testid="scenario-export-csv"]')
    assert.ok(exportBtn, 'expected Export CSV button')

    const copyBtn = [...doc.querySelectorAll('button')].find((b) => b.textContent?.includes('Copy TSV'))
    assert.ok(copyBtn, 'expected Copy TSV button')
    await act(async () => {
      copyBtn.click()
    })
    assert.equal(copied.length, 1)
    assert.match(copied[0]!, /User \/ Analyst Assumptions/)
    assert.match(copied[0]!, /\t/)
  } finally {
    await act(async () => root.unmount())
    if (origClipboard) Object.defineProperty(globalThis.navigator, 'clipboard', origClipboard)
    else delete (globalThis.navigator as { clipboard?: unknown }).clipboard
    dom.window.close()
    restore()
  }
})

test('ScenarioModelerCard prompts cleanly when baseline inputs are missing', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restore = installDomGlobals(dom.window as unknown as Window)
  const root = createRoot(dom.window.document.getElementById('root')!)
  try {
    await act(async () => {
      root.render(
        <ScenarioModelerCard
          subjectLabel="AMD"
          initialBaseline={{
            currentPrice: 150,
            dilutedSharesMillions: null,
            netCashMillions: null,
            baseRevenueMillions: null,
            baseFcfMillions: null,
            ebitdaMarginPct: null,
            currency: 'USD',
          }}
        />,
      )
    })
    const text = dom.window.document.querySelector('[data-testid="scenario-modeler-card"]')?.textContent ?? ''
    assert.match(text, /Enter baseline/i)
    assert.doesNotMatch(text, /NaN|Infinity/)
  } finally {
    await act(async () => root.unmount())
    dom.window.close()
    restore()
  }
})
