import assert from 'node:assert/strict'
import test from 'node:test'

import { JSDOM } from 'jsdom'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'

import { installDomGlobals } from '../test/testDom.ts'
import { EvidenceInspectorContext, type EvidenceInspectorContextValue } from '../evidence/evidenceInspectorContext.ts'
import { MetricsComparison } from './MetricsComparison.tsx'
import { boundMetricsComparisonFixture, metricsComparisonFixture } from './fixtures.ts'
import { validateBlock } from './BlockValidator.ts'
import type { MetricsComparisonBlock, SubjectRef } from './types.ts'

test('MetricsComparison renders formatted cell values, tones, and the primary-subject row', () => {
  const html = renderToStaticMarkup(<MetricsComparison block={metricsComparisonFixture} />)

  // Pre-formatted display values appear (the `format` string is what renders).
  assert.match(html, /\$385\.7B/)
  assert.match(html, /69\.8%/)
  assert.match(html, /34\.6×/)

  // Tone coloring is applied (positive + negative cells exist in the fixture).
  assert.match(html, /text-positive/)
  assert.match(html, /text-negative/)

  // The primary subject's row is flagged and tinted, its pinned cell included.
  assert.match(html, /data-primary="true"><th scope="row" class="[^"]*\bsticky\b[^"]*var\(--color-accent-soft\)/)
})

test('MetricsComparison wires present cells to their backing fact via InspectableRef', () => {
  const html = renderToStaticMarkup(<MetricsComparison block={metricsComparisonFixture} />)

  // A present cell exposes its fact for inspection; a gap cell does not.
  const firstCellRef = metricsComparisonFixture.cells?.[0]?.[0]
  assert.ok(firstCellRef)
  assert.match(html, /data-inspection-kind="fact"/)
  assert.match(html, new RegExp(`data-inspection-id="${firstCellRef.value_ref}"`))
})

test('MetricsComparison falls back to em-dashes when a block carries no cells', () => {
  const block: MetricsComparisonBlock = {
    id: 'mc-empty',
    kind: 'metrics_comparison',
    snapshot_id: '11111111-1111-4111-9111-111111111111',
    data_ref: { kind: 'metrics_comparison', id: 'mc-empty' },
    source_refs: [],
    as_of: '2024-09-30T00:00:00.000Z',
    subjects: [{ kind: 'issuer', id: '99999999-9999-4999-9999-999999999991' }],
    metrics: ['Revenue', 'P/E'],
  }

  const html = renderToStaticMarkup(<MetricsComparison block={block} />)
  assert.doesNotMatch(html, /data-primary="true"/)
  // Two metric columns, no cells -> two em-dash placeholders.
  assert.equal(html.split('—').length - 1, 2)
})

test('MetricsComparison renders a null cell as a gap em-dash alongside present cells', () => {
  const block: MetricsComparisonBlock = {
    id: 'mc-gap',
    kind: 'metrics_comparison',
    snapshot_id: '11111111-1111-4111-9111-111111111111',
    data_ref: { kind: 'metrics_comparison', id: 'mc-gap' },
    source_refs: [],
    as_of: '2024-09-30T00:00:00.000Z',
    subjects: [{ kind: 'issuer', id: '99999999-9999-4999-9999-999999999991' }],
    metrics: ['Revenue', 'P/E'],
    cells: [[{ value_ref: '22222222-2222-4222-9222-000000000001', format: '$385.7B' }, null]],
  }

  const html = renderToStaticMarkup(<MetricsComparison block={block} />)
  assert.match(html, /\$385\.7B/)
  // The null P/E cell renders one em-dash; the present revenue cell does not.
  assert.equal(html.split('—').length - 1, 1)
})

// --- A fact-bound block round-trips through the web contract ---

test('a fact-bound metrics_comparison block passes the web BlockValidator (AJV/schema)', () => {
  // The shape chat's fact blocks produce: data_ref.params.fact_bindings,
  // a null gap cell, tones, and primary_subject_ref.
  const result = validateBlock(boundMetricsComparisonFixture)
  assert.equal(result.valid, true, result.valid ? '' : JSON.stringify(result.errors, null, 2))
})

test('a fact-bound metrics_comparison block renders cells, a tone, a gap, and an inspect affordance', () => {
  const html = renderToStaticMarkup(<MetricsComparison block={boundMetricsComparisonFixture} />)

  assert.match(html, /\$391\.0B/)
  assert.match(html, /29\.1×/)
  // The toned P/E cell.
  assert.match(html, /text-positive/)
  // MSFT's missing P/E is the single gap.
  assert.equal(html.split('—').length - 1, 1)
  // Present cells link to their backing fact.
  assert.match(html, /data-inspection-id="55555555-5555-4555-9555-000000000001"/)
})

test('MetricsComparison labels rows with subject_labels, falling back to the reference', () => {
  const [first, second] = metricsComparisonFixture.subjects
  const labelled: MetricsComparisonBlock = {
    ...metricsComparisonFixture,
    subjects: [first, second],
    cells: metricsComparisonFixture.cells?.slice(0, 2),
    subject_labels: ['NVDA'],
  }
  const html = renderToStaticMarkup(<MetricsComparison block={labelled} />)

  assert.match(html, />NVDA</)
  // No label for the second row: the short reference is shown instead.
  assert.match(html, new RegExp(`>${second.kind}:${second.id.slice(0, 8)}<`))
})

test('clicking a cell opens its fact with the text the cell shows', async () => {
  const opened: Array<Parameters<EvidenceInspectorContextValue['openInspection']>[0]> = []
  const inspector: EvidenceInspectorContextValue = {
    openInspection(input) { opened.push(input) },
    openBlockInspection() {},
    closeInspection() {},
  }
  const block: MetricsComparisonBlock = {
    id: 'mc-click',
    kind: 'metrics_comparison',
    snapshot_id: '11111111-1111-4111-9111-111111111111',
    data_ref: { kind: 'metrics_comparison', id: 'mc-click' },
    source_refs: [],
    as_of: '2024-09-30T00:00:00.000Z',
    subjects: [{ kind: 'issuer', id: '99999999-9999-4999-9999-999999999991' }],
    metrics: ['P/E'],
    cells: [[{ value_ref: '22222222-2222-4222-9222-000000000002', format: '30.0×' }]],
  }
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(
        <EvidenceInspectorContext.Provider value={inspector}>
          <MetricsComparison block={block} />
        </EvidenceInspectorContext.Provider>,
      )
    })
    const cell = dom.window.document.querySelector<HTMLElement>('button[data-inspection-kind="fact"]')!
    await act(async () => cell.click())
    assert.deepEqual(opened, [{
      snapshotId: '11111111-1111-4111-9111-111111111111',
      ref: { kind: 'fact', id: '22222222-2222-4222-9222-000000000002' },
      shownAs: '30.0×',
    }])
    await act(async () => root.unmount())
  } finally {
    restoreGlobals()
  }
})

test('clicking a metric sorts rows by its figures, highest then lowest first, gaps last, then back to the block order', async () => {
  const subject = (n: number): SubjectRef => ({ kind: 'issuer', id: `99999999-9999-4999-9999-99999999999${n}` })
  const cell = (format: string) => ({ value_ref: '22222222-2222-4222-9222-000000000001', format })
  const block: MetricsComparisonBlock = {
    id: 'mc-sort',
    kind: 'metrics_comparison',
    snapshot_id: '11111111-1111-4111-9111-111111111111',
    data_ref: { kind: 'metrics_comparison', id: 'mc-sort' },
    source_refs: [],
    as_of: '2024-09-30T00:00:00.000Z',
    subjects: [subject(1), subject(2), subject(3), subject(4), subject(5)],
    subject_labels: ['AAPL', 'MSFT', 'AMD', 'NVDA', 'INTC'],
    metrics: ['Revenue', 'Growth'],
    cells: [
      [cell('$275.2B'), cell('+9.8%')],
      [null, cell('-0.8%')],
      [cell('$900M'), cell('+14.2%')],
      [cell('$1.2T'), null],
      [cell('n/a'), cell('+2.0%')],
    ],
  }
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => root.render(<MetricsComparison block={block} />))
    const doc = dom.window.document
    const rows = () => [...doc.querySelectorAll('tbody tr th')].map((th) => th.textContent)
    const header = (name: string) => [...doc.querySelectorAll<HTMLButtonElement>('thead button')].find((b) => b.textContent === name)!
    const ariaSort = (name: string) => header(name).closest('th')!.getAttribute('aria-sort')

    await act(async () => header('Revenue').click())
    assert.deepEqual(rows(), ['NVDA', 'AAPL', 'AMD', 'MSFT', 'INTC'])
    assert.equal(ariaSort('Revenue'), 'descending')

    await act(async () => header('Revenue').click())
    assert.deepEqual(rows(), ['AMD', 'AAPL', 'NVDA', 'MSFT', 'INTC'])
    assert.equal(ariaSort('Revenue'), 'ascending')

    await act(async () => header('Revenue').click())
    assert.deepEqual(rows(), ['AAPL', 'MSFT', 'AMD', 'NVDA', 'INTC'])
    assert.equal(ariaSort('Revenue'), null)

    await act(async () => header('Growth').click())
    assert.deepEqual(rows(), ['AMD', 'AAPL', 'INTC', 'MSFT', 'NVDA'])
    await act(async () => root.unmount())
  } finally {
    restoreGlobals()
  }
})

test('MetricsComparison exports current sorted rows as TSV via Copy TSV and provides Export CSV', async () => {
  const subject = (n: number): SubjectRef => ({ kind: 'issuer', id: `99999999-9999-4999-9999-99999999999${n}` })
  const cell = (format: string) => ({ value_ref: '22222222-2222-4222-9222-000000000001', format })
  const block: MetricsComparisonBlock = {
    id: 'mc-export',
    kind: 'metrics_comparison',
    title: 'Peer comps',
    snapshot_id: '11111111-1111-4111-9111-111111111111',
    data_ref: { kind: 'metrics_comparison', id: 'mc-export' },
    source_refs: [],
    as_of: '2024-09-30T00:00:00.000Z',
    subjects: [subject(1), subject(2)],
    subject_labels: ['AAPL', 'NVDA'],
    metrics: ['Revenue', 'P/E'],
    cells: [
      [cell('$385.7B'), cell('30.0×')],
      [cell('$130.5B'), null],
    ],
  }
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  const originalClipboard = navigator.clipboard
  let copiedText = ''
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async (text: string) => {
        copiedText = text
      },
    },
  })
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => root.render(<MetricsComparison block={block} />))
    const doc = dom.window.document
    const copyButton = doc.querySelector<HTMLButtonElement>('[aria-label="Copy Peer comps for a spreadsheet"]')
    const csvButton = doc.querySelector<HTMLButtonElement>('[data-testid="metrics-comparison-export-csv"]')
    assert.ok(copyButton)
    assert.ok(csvButton)
    assert.equal(copyButton.textContent?.trim(), 'Copy TSV')
    assert.equal(csvButton.textContent?.trim(), 'Export CSV')

    await act(async () => {
      copyButton.click()
      await Promise.resolve()
    })
    assert.equal(
      copiedText,
      [
        'Subject\tRevenue\tP/E',
        'AAPL\t$385.7B\t30.0×',
        'NVDA\t$130.5B\t—',
        'As of 2024-09-30T00:00:00.000Z\tSnapshot 11111111-1111-4111-9111-111111111111',
      ].join('\r\n'),
    )
    await act(async () => root.unmount())
  } finally {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard,
    })
    restoreGlobals()
  }
})
