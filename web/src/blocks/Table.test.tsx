import assert from 'node:assert/strict'
import test from 'node:test'

import { renderToStaticMarkup } from 'react-dom/server'

import { Table } from './Table.tsx'
import type { TableBlock } from './types.ts'

const TABLE_BLOCK: TableBlock = {
  id: 'table-1',
  kind: 'table',
  snapshot_id: '11111111-1111-4111-8111-111111111111',
  data_ref: { kind: 'fixture', id: 'table-1' },
  source_refs: [],
  as_of: '2026-05-05T12:00:00.000Z',
  columns: ['Metric', 'FY 2026'],
  rows: [
    ['Revenue', 123.45],
  ],
}

test('Table renders body cells with the shared numeric class', () => {
  const html = renderToStaticMarkup(<Table block={TABLE_BLOCK} />)

  assert.match(html, /class="[^"]*\bnum\b[^"]*"[^>]*>123\.45<\/td>/)
  assert.doesNotMatch(html, /tabular-nums/)
})

test('a column of numbers and its header align right; a text column stays left', () => {
  const html = renderToStaticMarkup(<Table block={{ ...TABLE_BLOCK, rows: [['Revenue', 123.45], ['Net income', 10]] }} />)

  assert.match(html, /<th scope="col" class="[^"]*\btext-right\b[^"]*">FY 2026<\/th>/)
  assert.match(html, /<td class="[^"]*\btext-right\b[^"]*">123\.45<\/td>/)
  assert.doesNotMatch(html, /<th scope="col" class="[^"]*\btext-right\b[^"]*">Metric<\/th>/)
  assert.doesNotMatch(html, /<td class="[^"]*\btext-right\b[^"]*">Revenue<\/td>/)
})

test('a column that mixes numbers with text stays left', () => {
  const html = renderToStaticMarkup(<Table block={{ ...TABLE_BLOCK, rows: [['Revenue', 123.45], ['Net income', 'n/a']] }} />)

  assert.doesNotMatch(html, /text-right/)
})

test('a column of formatted financial figures aligns right with its header', () => {
  const html = renderToStaticMarkup(<Table block={{
    ...TABLE_BLOCK,
    columns: ['Company', 'Revenue', 'Growth', 'P/E'],
    rows: [['NVDA', '$85.8B', '+14.2%', '40.1x'], ['AMD', '$25.8B', '-0.8%', '—']],
  }} />)

  for (const header of ['Revenue', 'Growth', 'P/E']) {
    assert.match(html, new RegExp(`<th scope="col" class="[^"]*\\btext-right\\b[^"]*">${header}</th>`))
  }
  assert.match(html, /<td class="[^"]*\btext-right\b[^"]*">\$85\.8B<\/td>/)
  assert.match(html, /<td class="[^"]*\btext-right\b[^"]*">—<\/td>/)
  assert.doesNotMatch(html, /<td class="[^"]*\btext-right\b[^"]*">NVDA<\/td>/)
})

test('the first column stays pinned while the rest scroll', () => {
  const html = renderToStaticMarkup(<Table block={TABLE_BLOCK} />)

  assert.match(html, /<th scope="col" class="[^"]*\bsticky\b[^"]*">Metric<\/th>/)
  assert.match(html, /<td class="[^"]*\bsticky\b[^"]*">Revenue<\/td>/)
  assert.doesNotMatch(html, /<td class="[^"]*\bsticky\b[^"]*">123\.45<\/td>/)
})
