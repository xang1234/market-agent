import assert from 'node:assert/strict'
import test from 'node:test'

import { downloadCsv, toCsv, toTsv } from './tableCopy.ts'

test('cells are tab-separated, quoted only when they hold a tab, quote, or line break', () => {
  assert.equal(
    toTsv([['plain', 'a,b', 'say "hi"', 'two\nlines', 'tab\there']]),
    'plain\ta,b\t"say ""hi"""\t"two\nlines"\t"tab\there"',
  )
  assert.equal(toTsv([['a'], ['b']]), 'a\r\nb')
})

test('only a plain number may start with a minus; anything a spreadsheet would run is neutralised', () => {
  assert.equal(
    toTsv([['=SUM(A1)', '+1', '@cmd', '-cmd', '-1+HYPERLINK("x")', '-0.05', '-12', '391035000000']]),
    "'=SUM(A1)\t'+1\t'@cmd\t'-cmd\t\"'-1+HYPERLINK(\"\"x\"\")\"\t-0.05\t-12\t391035000000",
  )
})

test('toCsv quotes commas, quotes, and line breaks and neutralises formula cells', () => {
  assert.equal(
    toCsv([
      ['Line item', 'FY24', 'Note'],
      ['Revenue, net', '391.0B', 'say "hi"'],
      ['Formula', '=SUM(A1)', '+1'],
      ['Negative', '-0.05', '-cmd'],
      ['Multiline', 'line1\nline2', 'ok'],
    ]),
    [
      'Line item,FY24,Note',
      '"Revenue, net",391.0B,"say ""hi"""',
      "Formula,'=SUM(A1),'+1",
      "Negative,-0.05,'-cmd",
      'Multiline,"line1\nline2",ok',
    ].join('\r\n'),
  )
})

test('downloadCsv keeps the object URL alive past the click, so the browser can start the download', async () => {
  const events: string[] = []
  const restore = { create: URL.createObjectURL, revoke: URL.revokeObjectURL, document: globalThis.document }
  URL.createObjectURL = () => 'blob:csv'
  URL.revokeObjectURL = (url: string) => { events.push(`revoke ${url}`) }
  globalThis.document = { createElement: () => ({ click: () => events.push('click') }) } as unknown as Document
  try {
    downloadCsv('acme.csv', [['Line item'], ['Revenue']])
    assert.deepEqual(events, ['click'], 'not revoked in the same task as the click')
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.deepEqual(events, ['click', 'revoke blob:csv'])
  } finally {
    URL.createObjectURL = restore.create
    URL.revokeObjectURL = restore.revoke
    globalThis.document = restore.document
  }
})
