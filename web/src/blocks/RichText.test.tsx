import assert from 'node:assert/strict'
import test from 'node:test'

import { JSDOM } from 'jsdom'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

import { EvidenceInspectorContext, type EvidenceInspectorContextValue } from '../evidence/evidenceInspectorContext.ts'
import type { EvidenceInspectionRef } from '../evidence/inspectionTypes.ts'
import { validateBlock } from './BlockValidator.ts'
import { RichText } from './RichText.tsx'
import type { RichTextBlock } from './types.ts'

function installDomGlobals(domWindow: Window): () => void {
  const globals = globalThis as unknown as {
    IS_REACT_ACT_ENVIRONMENT?: boolean
    document?: Document
    window?: Window
  }
  const hadActEnv = Object.prototype.hasOwnProperty.call(globals, 'IS_REACT_ACT_ENVIRONMENT')
  const hadDocument = Object.prototype.hasOwnProperty.call(globals, 'document')
  const hadWindow = Object.prototype.hasOwnProperty.call(globals, 'window')
  const previousActEnv = globals.IS_REACT_ACT_ENVIRONMENT
  const previousDocument = globals.document
  const previousWindow = globals.window

  globals.IS_REACT_ACT_ENVIRONMENT = true
  globals.document = domWindow.document
  globals.window = domWindow

  return () => {
    if (hadActEnv) globals.IS_REACT_ACT_ENVIRONMENT = previousActEnv
    else delete globals.IS_REACT_ACT_ENVIRONMENT
    if (hadDocument) globals.document = previousDocument
    else delete globals.document
    if (hadWindow) globals.window = previousWindow
    else delete globals.window
  }
}

const SNAPSHOT_ID = '11111111-1111-4111-8111-111111111111'

async function renderDocument(
  block: RichTextBlock,
  inspector: EvidenceInspectorContextValue | null = null,
): Promise<Document> {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(
        <EvidenceInspectorContext.Provider value={inspector}>
          <RichText block={block} />
        </EvidenceInspectorContext.Provider>,
      )
    })
    const snapshot = new JSDOM(dom.window.document.documentElement.outerHTML).window.document
    await act(async () => root.unmount())
    return snapshot
  } finally {
    restoreGlobals()
  }
}

function richTextBlock(id: string, segments: RichTextBlock['segments']): RichTextBlock {
  return {
    id,
    kind: 'rich_text',
    snapshot_id: SNAPSHOT_ID,
    data_ref: { kind: 'rich_text', id },
    source_refs: [],
    as_of: '2026-06-01T00:00:00.000Z',
    segments,
  }
}

function refAttrs(doc: Document): string[][] {
  return [...doc.querySelectorAll('[data-ref-id]')].map((el) => [
    el.getAttribute('data-testid') ?? '',
    el.getAttribute('data-ref-kind') ?? '',
    el.getAttribute('data-ref-id') ?? '',
    el.textContent ?? '',
  ])
}

const FACT_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const FACT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

const MARKDOWN_TABLE = '| M | FY25 |\n| --- | --- |\n| Rev | $12B |'

const block: RichTextBlock = {
  id: 'rich-text-md-1',
  kind: 'rich_text',
  snapshot_id: SNAPSHOT_ID,
  data_ref: { kind: 'rich_text', id: 'rich-text-md-1' },
  source_refs: [],
  as_of: '2026-06-01T00:00:00.000Z',
  segments: [{ type: 'text', text: MARKDOWN_TABLE }],
}

test('RichText renders markdown table for text segments', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(
        <RichText block={block} />,
      )
    })

    const html = dom.window.document.getElementById('root')!.innerHTML
    assert.match(html, /<table[\s>]/, 'should contain a <table> element')
    assert.match(html, /<td[^>]*>\$12B<\/td>/, 'should contain <td>$12B</td>')

    await act(async () => root.unmount())
  } finally {
    restoreGlobals()
  }
})

const interleavedBlock: RichTextBlock = {
  id: 'rich-text-inline-1',
  kind: 'rich_text',
  snapshot_id: SNAPSHOT_ID,
  data_ref: { kind: 'rich_text', id: 'rich-text-inline-1' },
  source_refs: [],
  as_of: '2026-06-01T00:00:00.000Z',
  segments: [
    { type: 'text', text: 'Revenue grew ' },
    { type: 'ref', ref_kind: 'fact', ref_id: '22222222-2222-4222-8222-222222222222' },
    { type: 'text', text: ' last quarter.' },
  ],
}

test('RichText keeps a ref in the same paragraph as the text around it', async () => {
  const doc = await renderDocument(interleavedBlock)
  const paragraphs = [...doc.querySelectorAll('p')]
  assert.deepEqual(paragraphs.map((p) => p.textContent), ['Revenue grew [fact:22222222] last quarter.'])
  assert.equal(paragraphs[0].querySelector('[data-ref-id]')?.getAttribute('data-ref-id'), '22222222-2222-4222-8222-222222222222')
})

const tonedBlock: RichTextBlock = {
  id: 'rich-text-tone-1',
  kind: 'rich_text',
  snapshot_id: SNAPSHOT_ID,
  data_ref: { kind: 'rich_text', id: 'rich-text-tone-1' },
  source_refs: [],
  as_of: '2026-06-01T00:00:00.000Z',
  segments: [
    { type: 'text', text: 'Data Center revenue grew ' },
    { type: 'text', text: '+127% YoY', tone: 'positive' },
    { type: 'text', text: ' last quarter' },
  ],
}

test('RichText styles toned text segments (inline colored deltas)', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(
        <RichText block={tonedBlock} />,
      )
    })

    const html = dom.window.document.getElementById('root')!.innerHTML
    assert.match(html, /data-tone="positive"/, 'toned run carries data-tone')
    assert.match(html, /text-positive/, 'toned run is colored via text-positive')
    assert.match(html, /\+127% YoY/, 'toned text content present')

    await act(async () => root.unmount())
  } finally {
    restoreGlobals()
  }
})

const neutralMarkdownBlock: RichTextBlock = {
  id: 'rich-text-neutral-md-1',
  kind: 'rich_text',
  snapshot_id: SNAPSHOT_ID,
  data_ref: { kind: 'rich_text', id: 'rich-text-neutral-md-1' },
  source_refs: [],
  as_of: '2026-06-01T00:00:00.000Z',
  segments: [{ type: 'text', text: MARKDOWN_TABLE, tone: 'neutral' }],
}

test('neutral tone keeps the single-segment Markdown fast-path', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(
        <RichText block={neutralMarkdownBlock} />,
      )
    })

    const html = dom.window.document.getElementById('root')!.innerHTML
    assert.match(html, /<table[\s>]/, 'neutral tone must not break Markdown table rendering')

    await act(async () => root.unmount())
  } finally {
    restoreGlobals()
  }
})

test('a cited answer keeps its Markdown: bold, a bullet list, and both fact chips in order', async () => {
  const doc = await renderDocument(richTextBlock('rt-answer', [
    { type: 'text', text: '**Takeaway:** demand held up.\n\n- Revenue: ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '$12.6B' },
    { type: 'text', text: '\n- Gross margin: ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_B, format: '71.2%' },
    { type: 'text', text: '\n' },
  ]))
  assert.deepEqual([...doc.querySelectorAll('strong')].map((el) => el.textContent), ['Takeaway:'])
  assert.deepEqual([...doc.querySelectorAll('li')].map((el) => el.textContent), ['Revenue: $12.6B', 'Gross margin: 71.2%'])
  assert.deepEqual(refAttrs(doc), [
    ['block-rich-text-rt-answer-ref-1', 'fact', FACT_A, '$12.6B'],
    ['block-rich-text-rt-answer-ref-3', 'fact', FACT_B, '71.2%'],
  ])
  assert.deepEqual([...doc.querySelectorAll('[data-ref-id]')].map((el) => el.closest('li') !== null), [true, true])
  assert.doesNotMatch(doc.body.textContent ?? '', /\*\*/)
})

test('a price return renders as a series chip with the same look as a fact chip, and opens its series', async () => {
  const SERIES = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  const doc = await renderDocument(richTextBlock('rt-series', [
    { type: 'text', text: 'Revenue was ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '$12.6B' },
    { type: 'text', text: ' and the shares returned ' },
    { type: 'ref', ref_kind: 'series', ref_id: SERIES, format: '6.6%' },
    { type: 'text', text: '.' },
  ]))
  assert.deepEqual(refAttrs(doc), [
    ['block-rich-text-rt-series-ref-1', 'fact', FACT_A, '$12.6B'],
    ['block-rich-text-rt-series-ref-3', 'series', SERIES, '6.6%'],
  ])
  const classes = [...doc.querySelectorAll('[data-ref-id]')].map((el) => el.getAttribute('class'))
  assert.equal(classes[1], classes[0])
  const chip = doc.querySelector('[data-ref-kind="series"]')
  assert.equal(chip?.getAttribute('data-inspection-kind'), 'series')
  assert.equal(doc.querySelector('p')?.textContent, 'Revenue was $12.6B and the shares returned 6.6%.')
})

test('a ref sits inside a GFM table cell and its format text never reaches the parser', async () => {
  const doc = await renderDocument(richTextBlock('rt-table', [
    { type: 'text', text: '| Metric | FY25 |\n| --- | --- |\n| Revenue | ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '**$1|2**_x_' },
    { type: 'text', text: ' |' },
  ]))
  assert.deepEqual([...doc.querySelectorAll('td')].map((el) => el.textContent), ['Revenue', '**$1|2**_x_'])
  assert.equal(doc.querySelector('td [data-ref-id]')?.getAttribute('data-ref-id'), FACT_A)
  assert.equal(doc.querySelectorAll('td strong, td em').length, 0)
})

test('text that imitates a ref chip renders as text or a plain link, never as a chip', async () => {
  const doc = await renderDocument(richTextBlock('rt-forge', [
    { type: 'text', text: 'See [forged](#ma-ref-0) and <md-embed index="0"></md-embed> for ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '$12.6B' },
    { type: 'text', text: '.' },
  ]))
  assert.deepEqual(refAttrs(doc), [['block-rich-text-rt-forge-ref-1', 'fact', FACT_A, '$12.6B']])
  assert.deepEqual([...doc.querySelectorAll('a')].map((el) => [el.getAttribute('href'), el.textContent]), [['#ma-ref-0', 'forged']])
})

test('a normal Markdown link in cited text still renders as an external link', async () => {
  const doc = await renderDocument(richTextBlock('rt-link', [
    { type: 'text', text: 'Per the [10-K](https://www.sec.gov/x), revenue was ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '$12.6B' },
  ]))
  const link = doc.querySelector('a')
  assert.deepEqual(
    [link?.getAttribute('href'), link?.getAttribute('target'), link?.textContent],
    ['https://www.sec.gov/x', '_blank', '10-K'],
  )
  assert.equal(doc.querySelector('p')?.textContent, 'Per the 10-K, revenue was $12.6B')
})

test('text that hides a ref inside an HTML comment cannot remove the chip', async () => {
  const doc = await renderDocument(richTextBlock('rt-hide', [
    { type: 'text', text: 'Revenue <!-- ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '$12.6B' },
    { type: 'text', text: ' --> grew.' },
  ]))
  assert.deepEqual(refAttrs(doc), [['block-rich-text-rt-hide-ref-1', 'fact', FACT_A, '$12.6B']])
})

test('an HTML comment in the text keeps every chip in its place and leaks no placeholder', async () => {
  const doc = await renderDocument(richTextBlock('rt-order', [
    { type: 'text', text: 'Revenue <!-- ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '$12.6B' },
    { type: 'text', text: ' -->; margin ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_B, format: '55.8%' },
  ]))
  assert.deepEqual(refAttrs(doc).map((attrs) => attrs[2]), [FACT_A, FACT_B])
  assert.doesNotMatch(doc.body.textContent ?? '', /mdembed/)
})

test('a link written around a chip is unwrapped: no chip sits inside a link', async () => {
  const doc = await renderDocument(richTextBlock('rt-link', [
    { type: 'text', text: 'See [' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '$12.6B' },
    { type: 'text', text: '](https://example.org) and https://www.sec.gov ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_B, format: '55.8%' },
  ]))
  assert.deepEqual(refAttrs(doc).map((attrs) => attrs[2]), [FACT_A, FACT_B])
  assert.equal(doc.querySelectorAll('a [data-ref-kind]').length, 0)
})

test('a link whose label holds a toned run keeps its URL: only chips unwrap a link', async () => {
  const doc = await renderDocument(richTextBlock('rt-tone-link', [
    { type: 'text', text: '[Change ' },
    { type: 'text', text: '+12%', tone: 'positive' },
    { type: 'text', text: '](https://example.com) for ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '$12.6B' },
  ]))
  const link = doc.querySelector('a')
  assert.deepEqual([link?.getAttribute('href'), link?.textContent], ['https://example.com', 'Change +12%'])
  assert.equal(doc.querySelectorAll('a [data-ref-kind]').length, 0)
})

test('a chip the text swallows into a link URL renders the block in order, text unparsed', async () => {
  const doc = await renderDocument(richTextBlock('rt-url', [
    { type: 'text', text: '**Revenue** [x](https://example.org/' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '$12.6B' },
    { type: 'text', text: ') then ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_B, format: '55.8%' },
  ]))
  assert.deepEqual(refAttrs(doc).map((attrs) => attrs[2]), [FACT_A, FACT_B])
  assert.equal(doc.querySelector('p')?.textContent, '**Revenue** [x](https://example.org/$12.6B) then 55.8%')
})

test('a toned run inside cited Markdown keeps its tone and is not parsed as Markdown', async () => {
  const doc = await renderDocument(richTextBlock('rt-tone', [
    { type: 'text', text: '**Data Center** grew ' },
    { type: 'text', text: '+127% *YoY*', tone: 'positive' },
    { type: 'text', text: ' to ' },
    { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '$30.8B' },
  ]))
  const toned = doc.querySelector('[data-tone]')
  assert.deepEqual(
    [toned?.getAttribute('data-tone'), toned?.getAttribute('class'), toned?.textContent],
    ['positive', 'font-medium text-positive', '+127% *YoY*'],
  )
  assert.equal(doc.querySelector('p')?.textContent, 'Data Center grew +127% *YoY* to $30.8B')
})

test('a chip inside Markdown opens the evidence inspector for its ref', async () => {
  const opened: Array<{ snapshotId: string; ref: EvidenceInspectionRef }> = []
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
      root.render(
        <EvidenceInspectorContext.Provider value={inspector}>
          <RichText block={richTextBlock('rt-click', [
            { type: 'text', text: '**Revenue:** ' },
            { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '$12.6B' },
          ])} />
        </EvidenceInspectorContext.Provider>,
      )
    })
    const chip = dom.window.document.querySelector('[data-testid="block-rich-text-rt-click-ref-1"]') as HTMLElement
    assert.equal(chip.tagName, 'BUTTON')
    await act(async () => chip.click())
    assert.deepEqual(opened, [{ snapshotId: SNAPSHOT_ID, ref: { kind: 'fact', id: FACT_A }, shownAs: '$12.6B' }])
    await act(async () => root.unmount())
  } finally {
    restoreGlobals()
  }
})

test('a fact chip hands the inspector its text, a claim chip leaves it the server title', async () => {
  const opened: Array<{ ref: EvidenceInspectionRef; shownAs?: string }> = []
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
      root.render(
        <EvidenceInspectorContext.Provider value={inspector}>
          <RichText block={richTextBlock('rt-kinds', [
            { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '30.0×' },
            { type: 'ref', ref_kind: 'claim', ref_id: FACT_B, format: 'margins expand' },
          ])} />
        </EvidenceInspectorContext.Provider>,
      )
    })
    for (const chip of dom.window.document.querySelectorAll<HTMLElement>('button[data-ref-kind]')) {
      await act(async () => chip.click())
    }
    assert.deepEqual(opened.map(({ ref, shownAs }) => [ref.kind, shownAs]), [['fact', '30.0×'], ['claim', undefined]])
    await act(async () => root.unmount())
  } finally {
    restoreGlobals()
  }
})

const RESULT = '91111111-1111-4111-9111-111111111111'

const commentaryBlock: RichTextBlock = {
  ...richTextBlock('commentary-m1', [
    { type: 'text', text: "AAPL's revenue was " },
    { type: 'ref', ref_kind: 'result', ref_id: RESULT, format: 'USD 391,035,000,000.00', period: 'FY2023' },
    { type: 'text', text: ' in FY2023.' },
  ]),
  analyst_commentary: true,
}

test('analyst commentary is labelled as such, and a result in it opens the verified calculation it cites', async () => {
  const opened: string[] = []
  const inspector: EvidenceInspectorContextValue = {
    openInspection() {},
    openBlockInspection() {},
    openFinancialResult(resultId) {
      opened.push(resultId)
    },
    closeInspection() {},
  }
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(
        <EvidenceInspectorContext.Provider value={inspector}>
          <RichText block={commentaryBlock} />
        </EvidenceInspectorContext.Provider>,
      )
    })
    const doc = dom.window.document
    assert.deepEqual([...doc.querySelectorAll('p')].map((p) => [p.hasAttribute('data-analyst-commentary'), p.textContent]), [
      [true, 'Analyst commentary'],
      [false, "AAPL's revenue was USD 391,035,000,000.00 in FY2023."],
    ])
    const chip = doc.querySelector<HTMLButtonElement>(`[data-inspect-result="${RESULT}"]`)!
    assert.equal(chip.getAttribute('aria-label'), 'Inspect the verified calculation for USD 391,035,000,000.00, FY2023')
    await act(async () => chip.click())
    assert.deepEqual(opened, [RESULT])
    await act(async () => root.unmount())
  } finally {
    restoreGlobals()
  }
  const plain = await renderDocument(interleavedBlock)
  assert.equal(plain.querySelector('[data-analyst-commentary]'), null)
})

test('a result in commentary hands the inspector the value and period it shows', async () => {
  const opened: unknown[] = []
  const inspector: EvidenceInspectorContextValue = {
    openInspection() {},
    openBlockInspection() {},
    openFinancialResult(resultId, shown) { opened.push([resultId, shown]) },
    closeInspection() {},
  }
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(
        <EvidenceInspectorContext.Provider value={inspector}>
          <RichText block={richTextBlock('rt-result', [
            { type: 'text', text: 'Revenue reached ' },
            { type: 'ref', ref_kind: 'result', ref_id: FACT_A, format: '$54.2B', period: 'Q4 FY2026' },
          ])} />
        </EvidenceInspectorContext.Provider>,
      )
    })
    await act(async () => (dom.window.document.querySelector(`[data-inspect-result="${FACT_A}"]`) as HTMLElement).click())
    assert.deepEqual(opened, [[FACT_A, { subject: null, measure: null, period: 'Q4 FY2026', value: '$54.2B' }]])
    await act(async () => root.unmount())
  } finally {
    restoreGlobals()
  }
})

// The MU commentary as its text and its parts, the parts in the order the
// answer wrote them: a ranking first, then the takeaways and a note.
const MU_TEXT: RichTextBlock['segments'] = [
  { type: 'text', text: 'By revenue, highest first: MU ' },
  { type: 'ref', ref_kind: 'result', ref_id: RESULT, format: '$133.2B', period: 'FY2026' },
  { type: 'text', text: '.\n\n> **Analyst inference on MU** (from the revenue ranking): It leads on revenue.' },
]
const partsBlock: RichTextBlock = {
  ...richTextBlock('commentary-mu', MU_TEXT),
  analyst_commentary: true,
  commentary: [
    { kind: 'figures', segments: [MU_TEXT[0]!, MU_TEXT[1]!, { type: 'text', text: '.' }] },
    { kind: 'inference', subject: 'MU', basis: 'the revenue ranking', text: 'It leads on *revenue*.' },
    { kind: 'unverified', subject: 'WDC', text: 'Its margin comes from below the operating line.' },
    { kind: 'inference', subject: null, basis: null, text: 'Scale wins.' },
    { kind: 'pending' },
    { kind: 'note', text: 'More sources matched than are shown here.' },
  ],
}

test('commentary with parts reads as one card: badged takeaways first, plain words, then its figures and notes', async () => {
  const opened: string[] = []
  const inspector: EvidenceInspectorContextValue = {
    openInspection() {},
    openBlockInspection() {},
    openFinancialResult(resultId) { opened.push(resultId) },
    closeInspection() {},
  }
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(
        <EvidenceInspectorContext.Provider value={inspector}>
          <RichText block={partsBlock} />
        </EvidenceInspectorContext.Provider>,
      )
    })
    const doc = dom.window.document
    const card = doc.querySelector('[data-testid="block-rich-text-commentary-mu"]')!
    assert.equal(card.querySelector('h3')!.textContent, 'Analysis')
    assert.equal(doc.body.textContent!.includes('Analyst commentary'), false)
    assert.deepEqual([...card.querySelectorAll('[data-commentary-part]')].map((item) => {
      const badge = item.querySelector('span[title]')!
      return [item.getAttribute('data-commentary-part'), badge.textContent, badge.getAttribute('title'), item.textContent]
    }), [
      ['inference', 'Inference', 'Checked against the figures shown', 'InferenceMUIt leads on *revenue*.Based on the revenue ranking.'],
      ['unverified', 'Unverified', 'Not backed by the figures shown', 'UnverifiedWDCIts margin comes from below the operating line.'],
      ['inference', 'Inference', 'Checked against the figures shown', 'InferenceScale wins.'],
      ['pending', 'Checking', 'Being checked against the figures shown', 'CheckingAn analyst inference is being checked against the figures it rests on.'],
    ])
    assert.equal(card.querySelector('[data-commentary-part] .font-semibold')!.textContent, 'MU')
    const figures = [...card.querySelectorAll('h4')].find((heading) => heading.textContent === 'Supporting figures')!
    assert.equal(card.querySelector('ul')!.compareDocumentPosition(figures) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING, dom.window.Node.DOCUMENT_POSITION_FOLLOWING, 'the takeaways lead')
    assert.deepEqual([...figures.parentElement!.querySelectorAll('li')].map((item) => item.textContent), ['By revenue, highest first: MU $133.2B.'])
    assert.equal(card.lastElementChild!.textContent, 'More sources matched than are shown here.')
    assert.equal(card.querySelectorAll('blockquote, em, i, [class*="italic"]').length, 0, 'nothing is italic or quoted')
    await act(async () => card.querySelector<HTMLButtonElement>(`[data-inspect-result="${RESULT}"]`)!.click())
    assert.deepEqual(opened, [RESULT])
    await act(async () => root.unmount())
  } finally {
    restoreGlobals()
  }
})

test('commentary that quotes only filings lists its quotes under "Quoted sources", with no "Supporting figures" heading', async () => {
  const fromFilings = await renderDocument({
    ...partsBlock,
    commentary: [{ kind: 'figures', segments: [{ type: 'text', text: 'MU sells memory ' }, { type: 'ref', ref_kind: 'claim', ref_id: 'claim-1' }] }],
  })
  assert.deepEqual([...fromFilings.querySelectorAll('h4')].map((el) => el.textContent), ['Quoted sources'])
})

test('commentary with only figures shows them alone, and one saved before parts renders its Markdown as before', async () => {
  const figuresOnly = await renderDocument({ ...partsBlock, commentary: [partsBlock.commentary![0]!] })
  assert.deepEqual([...figuresOnly.querySelectorAll('h3, h4, [data-commentary-part]')].map((el) => el.textContent), ['Analysis', 'Supporting figures'])

  const saved = await renderDocument({ ...partsBlock, commentary: undefined })
  assert.equal(saved.querySelector('[data-analyst-commentary]')!.textContent, 'Analyst commentary')
  assert.equal(saved.querySelector('blockquote')!.textContent!.trim(), 'Analyst inference on MU (from the revenue ranking): It leads on revenue.')
  assert.equal(saved.querySelector('h3'), null)
})

const CLAIM_A = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const CLAIM_B = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const CLAIM_C = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const claimRef = (id: string, format: string) => ({ type: 'ref', ref_kind: 'claim', ref_id: id, format }) as const
const CITATION = 'button[data-ref-kind="claim"], button[data-ref-kind="source"]'

async function renderWithInspector(block: RichTextBlock, run: (doc: Document) => Promise<void>): Promise<EvidenceInspectionRef[]> {
  const opened: EvidenceInspectionRef[] = []
  const inspector: EvidenceInspectorContextValue = {
    openInspection(input) { opened.push(input.ref) },
    openBlockInspection() {},
    closeInspection() {},
  }
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(
        <EvidenceInspectorContext.Provider value={inspector}>
          <RichText block={block} />
        </EvidenceInspectorContext.Provider>,
      )
    })
    await run(dom.window.document)
    for (const chip of dom.window.document.querySelectorAll<HTMLElement>(CITATION)) {
      await act(async () => chip.click())
    }
    await act(async () => root.unmount())
  } finally {
    restoreGlobals()
  }
  return opened
}

const citations = (scope: Element) => [...scope.querySelectorAll(CITATION)].map((chip) => chip.querySelector('[aria-hidden]')!.textContent)

test('a theme cites its claims by number, each quote a hover and a click away, and a quote it does not cite is listed apart from the figures', async () => {
  const themed: RichTextBlock = {
    ...richTextBlock('commentary-themes', []),
    analyst_commentary: true,
    commentary: [
      { kind: 'figures', segments: [{ type: 'text', text: "MU's revenue was " }, { type: 'ref', ref_kind: 'fact', ref_id: FACT_A, format: '$133.2B' }, { type: 'text', text: '.' }] },
      { kind: 'inference', subject: null, basis: null, text: 'Customer concentration: a few buyers carry its revenue.', cites: [claimRef(CLAIM_A, 'Our top customers make up much of our revenue.'), claimRef(CLAIM_B, 'We depend on hyperscale customers.')] },
      { kind: 'figures', segments: [claimRef(CLAIM_C, 'Debt obligations could adversely affect our financial condition.')] },
    ],
  }
  const opened = await renderWithInspector(themed, async (doc) => {
    const card = doc.querySelector('[data-testid="block-rich-text-commentary-themes"]')!
    const theme = card.querySelector('[data-commentary-part="inference"]')!
    assert.equal(theme.querySelector('p')!.firstChild!.nextSibling!.textContent, 'Customer concentration: a few buyers carry its revenue.')
    assert.deepEqual(citations(theme), ['[1]', '[2]'])
    assert.deepEqual([...theme.querySelectorAll('span[title]')].slice(1).map((span) => span.getAttribute('title')), [
      'Our top customers make up much of our revenue.',
      'We depend on hyperscale customers.',
    ], 'a cited quote shows on hover')
    assert.deepEqual([...card.querySelectorAll('h3, h4')].map((heading) => heading.textContent), ['Analysis', 'Supporting figures', 'Quoted sources'])
    const quoted = [...card.querySelectorAll('h4')].find((heading) => heading.textContent === 'Quoted sources')!.parentElement!
    assert.equal(quoted.querySelector('[data-claim-quote]')!.textContent, '“Debt obligations could adversely affect our financial condition.”')
    assert.deepEqual(citations(quoted), ['[3]'])
    assert.equal(card.textContent!.includes('According to'), false)
  })
  assert.deepEqual(opened, [{ kind: 'claim', id: CLAIM_A }, { kind: 'claim', id: CLAIM_B }, { kind: 'claim', id: CLAIM_C }], 'each citation opens its claim')
})

test('a claim in Markdown text reads as its quote and a numbered citation, and a claim quoted twice keeps its number', async () => {
  const opened = await renderWithInspector(richTextBlock('rt-quotes', [
    claimRef(CLAIM_A, 'Demand is strong.'),
    { type: 'text', text: '\n\nNVDA: ' },
    claimRef(CLAIM_B, 'Supply is tight.'),
    { type: 'text', text: '\n\n' },
    claimRef(CLAIM_A, 'Demand is strong.'),
  ]), async (doc) => {
    assert.deepEqual([...doc.querySelectorAll('p')].map((paragraph) => paragraph.textContent), [
      '“Demand is strong.”[1]Source 1',
      'NVDA: “Supply is tight.”[2]Source 2',
      '“Demand is strong.”[1]Source 1',
    ])
  })
  assert.deepEqual(opened.map((ref) => ref.id), [CLAIM_A, CLAIM_B, CLAIM_A])
})

test('an inline claim citation is a numbered superscript with no quote, its source on hover, and opens its claim', async () => {
  const label = 'NVDA, quarter ended 2025-06-28: Export controls led to $800 million in charges.'
  const block = richTextBlock('rt-inline', [
    { type: 'text', text: 'Export controls cost it about $800 million in charges' },
    { type: 'ref', ref_kind: 'claim', ref_id: CLAIM_A, source_label: label },
    { type: 'text', text: '.' },
  ])
  assert.deepEqual(validateBlock(block), { valid: true, block }, 'a claim ref needs no format')
  const opened = await renderWithInspector(block, async (doc) => {
    assert.equal(doc.querySelector('[data-claim-quote]'), null)
    assert.deepEqual(citations(doc.body), ['[1]'])
    assert.equal(doc.querySelector('p')!.textContent, `Export controls cost it about $800 million in charges[1]Source 1: ${label}.`)
    assert.equal(doc.querySelector(CITATION)!.closest('span[title]')!.getAttribute('title'), label)
  })
  assert.deepEqual(opened, [{ kind: 'claim', id: CLAIM_A }])
})

test('a theme of industry peers cites the source that names their industry, and the citation opens it', async () => {
  const SOURCE = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
  const peers = { type: 'ref', ref_kind: 'source', ref_id: SOURCE, format: "Industry peer: AMD shares NVDA's industry (Semiconductors)\nIndustry peer: INTC shares NVDA's industry (Semiconductors)", source_label: 'NVDA industry source' } as const
  const block: RichTextBlock = {
    ...richTextBlock('commentary-peers', []),
    analyst_commentary: true,
    commentary: [{ kind: 'inference', subject: null, basis: null, text: 'Industry peers: AMD and INTC share its industry.', cites: [claimRef(CLAIM_A, 'We compete with AMD.'), peers] }],
  }
  assert.deepEqual(validateBlock(block), { valid: true, block }, 'a source ref is a block the schema accepts')
  const opened = await renderWithInspector(block, async (doc) => {
    const theme = doc.querySelector('[data-commentary-part="inference"]')!
    assert.deepEqual(citations(theme), ['[1]', '[2]'])
    assert.equal(theme.querySelector('button[data-ref-kind="source"] .sr-only')!.textContent, `Source 2: ${peers.format}`)
  })
  assert.deepEqual(opened, [{ kind: 'claim', id: CLAIM_A }, { kind: 'source', id: SOURCE }])
})

test('a quote resting on several sources shows once with a citation for each, and a citation\'s hover names its source', async () => {
  const INDUSTRY = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
  const MARKET_CAP = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  const line = "Industry peer: AMD shares NVDA's industry (Semiconductors)"
  const source = (id: string, source_label: string) => ({ type: 'ref', ref_kind: 'source', ref_id: id, format: line, source_label }) as const
  const block: RichTextBlock = {
    ...richTextBlock('commentary-peer-sources', []),
    analyst_commentary: true,
    commentary: [
      { kind: 'inference', subject: null, basis: null, text: 'Industry peers: AMD shares its industry.', cites: [source(INDUSTRY, 'Industry source')] },
      { kind: 'figures', segments: [source(INDUSTRY, 'Industry source'), source(MARKET_CAP, 'AMD market cap source')] },
    ],
  }
  await renderWithInspector(block, async (doc) => {
    const theme = doc.querySelector('[data-commentary-part="inference"]')!
    assert.equal(theme.querySelector('span[title]:not([class])')!.getAttribute('title'), `Industry source\n${line}`)
    const quoted = [...doc.querySelectorAll('h4')].find((heading) => heading.textContent === 'Quoted sources')!.parentElement!
    assert.deepEqual([...quoted.querySelectorAll('[data-claim-quote]')].map((quote) => quote.textContent), [`“${line}”`])
    assert.deepEqual(citations(quoted), ['[1]', '[2]'])
  })
})

// Figures checked prose links (#800): each opens the source it was checked against.
const REVENUE_SOURCE = { ref_kind: 'result', ref_id: RESULT, format: '$62.1B', period: 'Q4 FY2026' } as const
const YEAR_AGO_SOURCE = { ref_kind: 'result', ref_id: FACT_B, format: '$39.3B', period: 'Q4 FY2025' } as const
const GROWTH = {
  type: 'figure',
  text: '58%',
  sources: [YEAR_AGO_SOURCE, REVENUE_SOURCE],
  derivation: 'growth',
  operands: [{ add: [0], subtract: [], over: null }, { add: [1], subtract: [], over: null }],
} as const

type Opened = Array<[string, unknown]>
function recordingInspector(opened: Opened): EvidenceInspectorContextValue {
  return {
    openInspection(input) { opened.push(['evidence', input]) },
    openBlockInspection() {},
    openFinancialResult(resultId, shown) { opened.push(['result', [resultId, shown]]) },
    openFigure(input) { opened.push(['figure', input]) },
    closeInspection() {},
  }
}

// Renders the block, clicks each selector in turn, and returns the text it showed.
async function clickThrough(block: RichTextBlock, inspector: EvidenceInspectorContextValue, selectors: ReadonlyArray<string>): Promise<string> {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(
        <EvidenceInspectorContext.Provider value={inspector}>
          <RichText block={block} />
        </EvidenceInspectorContext.Provider>,
      )
    })
    for (const selector of selectors) {
      const control = dom.window.document.querySelector<HTMLElement>(selector)
      assert.ok(control, `nothing matches ${selector}`)
      await act(async () => control.click())
    }
    const text = dom.window.document.getElementById('root')!.textContent ?? ''
    await act(async () => root.unmount())
    return text
  } finally {
    restoreGlobals()
  }
}

test('a near figure the words already hedge gets no second "≈" (#819)', async () => {
  const near = { type: 'figure', text: '$62B', sources: [REVENUE_SOURCE], near: true } as const
  for (const [hedge, shown] of [['about ', 'about $62B'], ['~', '~$62B'], ['≈', '≈$62B'], ['', '≈$62B']] as const) {
    const block = richTextBlock('rt-hedged', [{ type: 'text', text: `Revenue was ${hedge}` }, near, { type: 'text', text: '.' }])
    assert.equal((await renderDocument(block)).getElementById('root')!.textContent, `Revenue was ${shown}.`, JSON.stringify(hedge))
  }
})

test('a linked figure reads as the answer wrote it and opens the inspector on its source', async () => {
  const opened: Opened = []
  const block = richTextBlock('rt-figures', [
    { type: 'text', text: 'Revenue was ' },
    { type: 'figure', text: '$62.2B', sources: [REVENUE_SOURCE], near: true },
    { type: 'text', text: ', data center ' },
    { type: 'figure', text: '$51.2B', sources: [{ ref_kind: 'claim', ref_id: FACT_A, format: 'Data center revenue was $51.2 billion.', numeral: 1 }] },
    { type: 'text', text: '.' },
  ])
  assert.deepEqual(validateBlock(block).valid, true)
  const text = await clickThrough(block, recordingInspector(opened), [`[data-inspect-result="${RESULT}"]`, `[data-inspection-kind="claim"][data-inspection-id="${FACT_A}"]`])
  assert.equal(text, 'Revenue was ≈$62.2B, data center $51.2B.', 'a near figure shows "≈" (#816)')
  assert.deepEqual(opened, [
    ['result', [RESULT, { subject: null, measure: null, period: 'Q4 FY2026', value: '≈$62.2B' }]],
    ['evidence', { snapshotId: SNAPSHOT_ID, ref: { kind: 'claim', id: FACT_A }, shownAs: '$51.2B' }],
  ])
})

test('a derived figure opens a page of its derivation and sources, and is plain text with no inspector', async () => {
  const opened: Opened = []
  const block = richTextBlock('rt-derived', [{ type: 'text', text: 'Revenue grew ' }, GROWTH, { type: 'text', text: '.' }])
  assert.equal(await clickThrough(block, recordingInspector(opened), ['[data-inspect-figure]']), 'Revenue grew 58%.')
  assert.deepEqual(opened, [['figure', { snapshotId: SNAPSHOT_ID, figure: GROWTH }]])
  const plain = await renderDocument(block)
  assert.equal(plain.querySelector('button'), null)
  assert.equal(plain.getElementById('root')!.textContent, 'Revenue grew 58%.')
  const near = { ...GROWTH, text: '59%', near: true } as const
  const nearOpened: Opened = []
  assert.equal(await clickThrough(richTextBlock('rt-derived-near', [{ type: 'text', text: 'Revenue grew ' }, near, { type: 'text', text: '.' }]), recordingInspector(nearOpened), ['[data-inspect-figure]']), 'Revenue grew ≈59%.')
  assert.deepEqual(nearOpened, [['figure', { snapshotId: SNAPSHOT_ID, figure: near }]], 'the page gets the figure with its near mark')
  assert.equal((await renderDocument(richTextBlock('rt-derived-near', [near]))).getElementById('root')!.textContent, '≈59%', 'with no inspector too')
})

test('a struck figure renders deleted, its reason read after it and linked to the data it names', async () => {
  const opened: Opened = []
  const block = richTextBlock('rt-struck', [
    { type: 'text', text: 'Revenue was ' },
    { type: 'struck', text: '$72.1B', reason: 'the sources give $62.1B', sources: [REVENUE_SOURCE] },
    { type: 'text', text: ', and margins ' },
    { type: 'struck', text: 'doubled', reason: 'the filing says they rose 4 points' },
    { type: 'text', text: '.' },
  ])
  const text = await clickThrough(block, recordingInspector(opened), [`[data-inspect-result="${RESULT}"]`])
  assert.equal(text, 'Revenue was struck: $72.1B (the sources give $62.1B), and margins struck: doubled (the filing says they rose 4 points).')
  assert.deepEqual(opened, [['result', [RESULT, { subject: null, measure: null, period: 'Q4 FY2026', value: '$62.1B' }]]], 'the inspector shows the value its source gives, not the sentence (#813)')
  const doc = await renderDocument(block)
  assert.deepEqual([...doc.querySelectorAll('del')].map((del) => [del.textContent, del.querySelector('.sr-only')?.textContent]), [
    ['struck: $72.1B', 'struck: '],
    ['struck: doubled', 'struck: '],
  ])
  assert.equal(doc.querySelector('[aria-hidden="true"]'), null, 'nothing a struck figure says is hidden from screen readers')
})

// Devin on #813: a struck figure with several sources opened them as the inputs of a
// calculation, though a struck segment has none. Each is now its own citation.
test('a struck figure cites each of several sources plainly, never as a calculation', async () => {
  const opened: Opened = []
  const block = richTextBlock('rt-struck-cited', [
    { type: 'struck', text: '68%', reason: 'the sources give 58%', sources: [YEAR_AGO_SOURCE, REVENUE_SOURCE] },
  ])
  const text = await clickThrough(block, recordingInspector(opened), [`[data-inspect-result="${FACT_B}"]`, `[data-inspect-result="${RESULT}"]`])
  assert.equal(text, 'struck: 68% (the sources give 58% [1] [2])')
  assert.deepEqual(opened, [
    ['result', [FACT_B, { subject: null, measure: null, period: 'Q4 FY2025', value: '$39.3B' }]],
    ['result', [RESULT, { subject: null, measure: null, period: 'Q4 FY2026', value: '$62.1B' }]],
  ])
  const doc = await renderDocument(block, recordingInspector([]))
  assert.equal(doc.querySelector('[data-inspect-figure]'), null)
  assert.deepEqual([...doc.querySelectorAll('[data-inspect-result]')].map((button) => button.getAttribute('aria-label')), [
    'Inspect the verified calculation for $39.3B, Q4 FY2025',
    'Inspect the verified calculation for $62.1B, Q4 FY2026',
  ])
  const claim = { ref_kind: 'claim', ref_id: FACT_A, format: 'Revenue rose 58% from a year ago.', numeral: 1 } as const
  const cited = await renderDocument(richTextBlock('rt-struck-claim', [{ type: 'struck', text: '68%', reason: 'the sources give 58%', sources: [REVENUE_SOURCE, claim] }]), recordingInspector([]))
  assert.equal(cited.querySelector('[data-inspection-kind="claim"]')!.getAttribute('aria-label'), 'Source 2: Revenue rose 58% from a year ago.', 'a citation number is named by what it opens')
  const reported = await renderDocument(richTextBlock('rt-two-sources', [{ type: 'figure', text: '$62.1B', sources: [REVENUE_SOURCE, claim] }]), recordingInspector([]))
  assert.equal(reported.querySelector('[data-inspect-figure]')!.getAttribute('aria-label'), 'Inspect the sources of $62.1B', 'a figure with no derivation is not called computed')
})
