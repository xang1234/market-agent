import '../pages/installDomBeforeReact.ts'

import assert from 'node:assert/strict'
import test from 'node:test'

import { act } from 'react'
import { createRoot } from 'react-dom/client'

import { ScenarioModelerCard } from './ScenarioModelerCard.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const BASELINE = {
  currentPrice: 100,
  dilutedSharesMillions: 100,
  netCashMillions: null,
  baseRevenueMillions: 2000,
  currency: 'USD',
}
const SOURCES = { currentPrice: 'Quote', dilutedSharesMillions: 'Reported FY2027', baseRevenueMillions: 'Reported FY2027' }

async function renderCard(sources: Record<string, string> = SOURCES, baseline = BASELINE) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(<ScenarioModelerCard subjectLabel="NVDA" initialBaseline={baseline} sources={sources} />)
  })
  const doc = document
  const card = () => doc.querySelector('[data-testid="scenario-modeler-card"]')!
  const byTestId = <T extends Element = HTMLElement>(id: string) => doc.querySelector<T & HTMLElement>(`[data-testid="${id}"]`)
  return {
    doc,
    text: () => card().textContent ?? '',
    byTestId,
    sourceOf: (inputId: string) => doc.getElementById(inputId)?.closest('label')?.querySelector('span > span:last-child')?.textContent,
    click: (id: string) => act(async () => byTestId(id)!.click()),
    type: (inputId: string, value: string) =>
      act(async () => {
        const input = doc.getElementById(inputId) as HTMLInputElement
        Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(input, value)
        input.dispatchEvent(new window.Event('input', { bubbles: true }))
      }),
    cleanup: async () => {
      await act(async () => root.unmount())
      container.remove()
    },
  }
}

test('ScenarioModelerCard shows no value until the user enters or confirms assumptions', async () => {
  const view = await renderCard()
  try {
    assert.equal(view.byTestId('scenario-outputs'), null)
    assert.match(view.text(), /No value is shown until these assumptions are yours/)
    assert.doesNotMatch(view.text(), /Value \/ Share|IRR|vs spot|EBITDA/)

    await view.click('scenario-confirm')
    // Net cash has no certified source, so it blocks the scenario until the user types one.
    assert.match(view.text(), /Enter Net cash above/)
    assert.equal(view.byTestId('scenario-outputs'), null)

    await view.type('scenario-baseline-netcash', '1000')
    const outputs = view.byTestId('scenario-outputs')
    assert.ok(outputs)
    assert.match(outputs.textContent ?? '', /Your scenario · not a forecast or price target/)
    // Base preset: 2000 × 1.1^5 × 20% × 22 + 1000 = 15,172 / 100 shares = 151.72, PV at 10% = 94.21.
    assert.equal(view.byTestId('scenario-pv-base')?.textContent, '$94.21')
    assert.equal(view.byTestId('scenario-gap-base')?.textContent, '-5.8%')
    assert.equal(view.doc.querySelector('.text-positive, .text-negative'), null)
  } finally {
    await view.cleanup()
  }
})

test('ScenarioModelerCard labels each baseline value with its source, and net cash as not certified', async () => {
  const view = await renderCard()
  try {
    assert.equal(view.sourceOf('scenario-baseline-price'), 'Quote')
    assert.equal(view.sourceOf('scenario-baseline-shares'), 'Reported FY2027')
    assert.equal(view.sourceOf('scenario-baseline-revenue'), 'Reported FY2027')
    assert.equal(view.sourceOf('scenario-baseline-netcash'), 'Not certified · enter yours')
    assert.equal((view.doc.getElementById('scenario-baseline-netcash') as HTMLInputElement).value, '')

    await view.type('scenario-baseline-netcash', '-500')
    await view.type('scenario-baseline-revenue', '2500')
    assert.equal(view.sourceOf('scenario-baseline-netcash'), 'Your input')
    assert.equal(view.sourceOf('scenario-baseline-revenue'), 'Your input')
  } finally {
    await view.cleanup()
  }
})

test('ScenarioModelerCard names the listing currency on every amount in millions, and a cleared value as missing', async () => {
  const view = await renderCard(SOURCES, { ...BASELINE, currency: 'EUR' })
  const labelOf = (inputId: string) => view.doc.getElementById(inputId)?.closest('label')?.textContent ?? ''
  try {
    assert.match(labelOf('scenario-baseline-netcash'), /Net Cash \(EUR M, debt negative\)/)
    assert.match(labelOf('scenario-baseline-revenue'), /Base Revenue \(EUR M\)/)

    await view.type('scenario-baseline-netcash', '1000')
    await view.click('scenario-confirm')
    assert.match(view.byTestId('scenario-outputs')?.textContent ?? '', /Year-5 Revenue \(EUR M\).*Year-5 FCF \(EUR M\)/)
    assert.doesNotMatch(view.text(), /\$M/)

    // A value the user clears is missing again, not theirs.
    await view.type('scenario-baseline-netcash', '')
    await view.type('scenario-baseline-revenue', '')
    assert.equal(view.sourceOf('scenario-baseline-netcash'), 'Not certified · enter yours')
    assert.equal(view.sourceOf('scenario-baseline-revenue'), 'Enter yours')
  } finally {
    await view.cleanup()
  }
})

test('ScenarioModelerCard computes after a preset pick and exports only the user-labelled scenario', async () => {
  const copied: string[] = []
  const origClipboard = Object.getOwnPropertyDescriptor(globalThis.navigator, 'clipboard')
  Object.defineProperty(globalThis.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text: string) => { copied.push(text) } },
  })
  const view = await renderCard()
  const copy = () => act(async () => view.doc.querySelector<HTMLButtonElement>('button[aria-label^="Copy your scenario model"]')!.click())
  try {
    await copy()
    assert.doesNotMatch(copied[0]!, /Outputs/)

    await view.type('scenario-baseline-netcash', '1000')
    await view.click('scenario-preset-compounder')
    assert.ok(view.byTestId('scenario-outputs'), 'picking a preset is the user choosing assumptions')
    const compounderPv = view.byTestId('scenario-pv-base')?.textContent
    await view.click('scenario-preset-base')
    assert.notEqual(view.byTestId('scenario-pv-base')?.textContent, compounderPv)

    await copy()
    assert.match(copied[1]!, /Your Assumptions/)
    assert.match(copied[1]!, /Your Scenario Outputs/)
    assert.match(copied[1]!, /Source\tQuote\tReported FY2027\tYour input\tReported FY2027/)
  } finally {
    await view.cleanup()
    if (origClipboard) Object.defineProperty(globalThis.navigator, 'clipboard', origClipboard)
    else delete (globalThis.navigator as { clipboard?: unknown }).clipboard
  }
})
