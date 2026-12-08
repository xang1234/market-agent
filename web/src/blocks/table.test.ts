import assert from 'node:assert/strict'
import test from 'node:test'
import { formatTableCell, isNumericColumn, parseFigure } from './table.ts'

test('formatTableCell prints strings verbatim', () => {
  assert.equal(formatTableCell('Q3 FY24'), 'Q3 FY24')
  assert.equal(formatTableCell(''), '')
})

test('formatTableCell prints finite numbers as their string form', () => {
  assert.equal(formatTableCell(42), '42')
  assert.equal(formatTableCell(-1.5), '-1.5')
  assert.equal(formatTableCell(0), '0')
})

test('formatTableCell renders non-finite numbers as em-dash', () => {
  assert.equal(formatTableCell(Number.NaN), '—')
  assert.equal(formatTableCell(Number.POSITIVE_INFINITY), '—')
  assert.equal(formatTableCell(Number.NEGATIVE_INFINITY), '—')
})

test('formatTableCell JSON-stringifies object cells so misshapen rows stay debuggable', () => {
  assert.equal(formatTableCell({ note: 'pending', amount: 12 }), '{"note":"pending","amount":12}')
})

test('parseFigure reads the figure a formatted cell shows', () => {
  assert.equal(parseFigure('$85.8B'), 85.8e9)
  assert.equal(parseFigure('$275.2B'), 275.2e9)
  assert.equal(parseFigure('$900M'), 900e6)
  assert.equal(parseFigure('+14.2%'), 14.2)
  assert.equal(parseFigure('-0.8%'), -0.8)
  assert.equal(parseFigure('−3.2%'), -3.2)
  assert.equal(parseFigure('40.1x'), 40.1)
  assert.equal(parseFigure('34.6×'), 34.6)
  assert.equal(parseFigure('1,234.5'), 1234.5)
  assert.equal(parseFigure('-$2.50'), -2.5)
  assert.equal(parseFigure('($1.2B)'), -1.2e9)
  assert.equal(parseFigure('15bps'), 15)
})

test('parseFigure leaves text, half-open parentheses and placeholders unread', () => {
  for (const text of ['Q3 FY24', 'n/a', '—', '', 'Revenue', '($1.2B', '12 months', '$', '1.2.3']) {
    assert.equal(parseFigure(text), null, text)
  }
})

test('a column of formatted figures is numeric, even with gaps; text or an all-gap column is not', () => {
  assert.equal(isNumericColumn(['$85.8B', '+14.2%', '-0.8%', '40.1x', '—', '-', 12]), true)
  assert.equal(isNumericColumn([123.45, 10]), true)
  assert.equal(isNumericColumn(['$85.8B', 'n/a']), false)
  assert.equal(isNumericColumn(['—', '-']), false)
  assert.equal(isNumericColumn([]), false)
  assert.equal(isNumericColumn([{ note: 'x' }, 1]), false)
})
