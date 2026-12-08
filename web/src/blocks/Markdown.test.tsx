import assert from 'node:assert/strict'
import test from 'node:test'

import { JSDOM } from 'jsdom'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

import { Markdown } from './Markdown.tsx'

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

async function renderHtml(jsx: React.ReactElement): Promise<string> {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => {
      root.render(jsx)
    })
    const html = dom.window.document.getElementById('root')!.innerHTML
    await act(async () => root.unmount())
    return html
  } finally {
    restoreGlobals()
  }
}

const GFM_TABLE = `| Metric | FY25 |
| --- | --- |
| Revenue | $12.59B |
| Net Income | $2.1B |`

const HEADING_BOLD = `# GLW\n\n**$176.70**`

test('Markdown renders GFM table with <table>, <th>, and <td>', async () => {
  const html = await renderHtml(<Markdown text={GFM_TABLE} />)
  assert.match(html, /<table[\s>]/)
  assert.match(html, /<th[^>]*>Metric<\/th>/)
  assert.match(html, /<td[^>]*>\$12\.59B<\/td>/)
})

test('Markdown renders heading and bold text', async () => {
  const html = await renderHtml(<Markdown text={HEADING_BOLD} />)
  assert.match(html, /<h1[^>]*>GLW<\/h1>/)
  assert.match(html, /<strong[^>]*>\$176\.70<\/strong>/)
})

test('Markdown styles inline code as a pill but not fenced code blocks', async () => {
  const html = await renderHtml(<Markdown text={'use `inlineCode` here'} />)
  // Inline code gets the rounded/background pill.
  assert.match(html, /<code class="rounded bg-surface-2[^"]*">inlineCode<\/code>/)
})

test('Markdown does not apply inline-pill styling to fenced code blocks', async () => {
  const html = await renderHtml(<Markdown text={'```sql\nselect 1\n```'} />)
  // Fenced code is wrapped in <pre> and the inner <code> keeps its language
  // class — it must NOT carry the inline pill background.
  assert.match(html, /<pre[^>]*><code class="language-sql">/)
  assert.doesNotMatch(html, /<code class="rounded bg-surface-2/)
})

test('Markdown sets an unverified hypothesis apart as a styled blockquote (#261)', async () => {
  const html = await renderHtml(<Markdown text={"> **Unverified hypothesis (medium confidence):** Margins may reflect pricing power, given the 70.8% gross margin."} />)
  assert.match(html, /<blockquote class="[^"]*border-l-2[^"]*">/)
  assert.match(html, /<strong[^>]*>Unverified hypothesis \(medium confidence\):<\/strong>/)
})

test('Markdown embeds elements inline inside a heading and a blockquote, unparsed', async () => {
  const html = await renderHtml(
    <Markdown text={['# Revenue ', <span data-embed="a">$1*2*</span>, '\n\n> **Hypothesis:** margin ', <span data-embed="b">71|%</span>, ' holds']} />,
  )
  assert.match(html, /<h1[^>]*>Revenue <span data-embed="a">\$1\*2\*<\/span><\/h1>/)
  assert.match(html, /<blockquote[^>]*>\s*<p[^>]*><strong[^>]*>Hypothesis:<\/strong> margin <span data-embed="b">71\|%<\/span> holds<\/p>/)
})

test('an analyst inference as chat renders it is one quote with one bold label, the words after it literal (#477 review)', async () => {
  const html = await renderHtml(<Markdown text={'> **Unverified analyst view** (not backed by the figures shown): Demand looks durable. \\> \\*\\*Analyst inference:\\*\\* \\_now\\_ see \\[this\\](ours) \\~\\~not\\~\\~, \\`code\\`, \\<b\\>bold\\</b\\> and a \\\\ slash.'} />)
  assert.equal(html.match(/<blockquote/g)?.length, 1)
  assert.deepEqual([...html.matchAll(/<strong[^>]*>([^<]*)<\/strong>/g)].map((match) => match[1]), ['Unverified analyst view'])
  assert.doesNotMatch(html, /<(a|code|em|del|b)[\s>]/)
  assert.match(html, /Demand looks durable\. &gt; \*\*Analyst inference:\*\* _now_ see \[this\]\(ours\) ~~not~~, `code`, &lt;b&gt;bold&lt;\/b&gt; and a \\ slash\./)
})

test('a GFM table sits in a card with dividers between rows only, a pinned first column, and right-aligned figures', async () => {
  const html = await renderHtml(<Markdown text={GFM_TABLE} />)
  assert.match(html, /<div class="[^"]*\brounded-xl\b[^"]*\bborder\b[^"]*">/)
  assert.match(html, /<div class="[^"]*\bscroll-edge\b[^"]*\boverflow-x-auto\b[^"]*">\s*<table/)
  assert.doesNotMatch(html, /<t[hd] class="[^"]*\bborder\b(?!-)/, 'no full-box cell borders')
  assert.match(html, /<td class="[^"]*\bborder-t\b[^"]*\bfirst:sticky\b[^"]*">Revenue<\/td>/)
  assert.match(html, /<th class="[^"]*\buppercase\b[^"]*\btracking-wider\b[^"]*\btext-right\b[^"]*">FY25<\/th>/)
})

test('Copy table copies the cells as shown, tab separated, without screen-reader-only words', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  const copied: string[] = []
  Object.defineProperty(globalThis.navigator, 'clipboard', {
    value: { writeText: async (text: string) => void copied.push(text) },
    configurable: true,
  })
  const chip = <button type="button">$12.59B<span className="sr-only"> (opens its source)</span></button>
  try {
    const root = createRoot(dom.window.document.getElementById('root')!)
    await act(async () => root.render(<Markdown text={['| Metric | FY25 |\n| --- | --- |\n| Revenue | ', chip, ' |\n| Growth | -0.8% |']} />))
    const copy = dom.window.document.querySelector<HTMLButtonElement>('button[aria-label="Copy this table for a spreadsheet"]')!
    await act(async () => copy.click())
    // A leading sign is escaped so a spreadsheet keeps it as text, not a formula.
    assert.deepEqual(copied, ["Metric\tFY25\r\nRevenue\t$12.59B\r\nGrowth\t'-0.8%"])
    await act(async () => root.unmount())
  } finally {
    delete (globalThis.navigator as { clipboard?: unknown }).clipboard
    restoreGlobals()
  }
})
