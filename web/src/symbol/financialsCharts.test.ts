import assert from 'node:assert/strict'
import test from 'node:test'

import { formatPeriodLabel, revenueBarsFromStatements } from './financialsCharts.ts'
import type { GetStatementsResponse, NormalizedStatement } from './statements.ts'

// Calendar fiscal periods: FY ends Dec 31, Qn ends at the end of its third month.
const QUARTER_END: Record<string, string> = { Q1: '03-31', Q2: '06-30', Q3: '09-30', Q4: '12-31' }

function statement(period: string, revenue: number | null): NormalizedStatement {
  const [year, kind] = period.split('-')
  return {
    subject: { kind: 'issuer', id: 'i-1' },
    family: 'income',
    basis: 'as_reported',
    period_kind: kind === 'FY' ? 'fiscal_y' : 'fiscal_q',
    period_start: null,
    period_end: `${year}-${kind === 'FY' ? '12-31' : QUARTER_END[kind!]}`,
    fiscal_year: Number(year),
    fiscal_period: kind as NormalizedStatement['fiscal_period'],
    reporting_currency: 'USD',
    as_of: '2026-01-01T00:00:00.000Z',
    reported_at: null,
    source_id: 's',
    lines: revenue === null ? [] : [{ metric_key: 'revenue', value_num: revenue, scale: 1 } as never],
  }
}

function response(entries: Array<[string, number | null]>): GetStatementsResponse {
  return {
    query: { subject_ref: { kind: 'issuer', id: 'i-1' }, statement: 'income', periods: [], basis: 'as_reported' },
    results: entries.map(([period, rev]) => ({
      period,
      outcome: { outcome: 'available', data: statement(period, rev) },
    })),
  }
}

test('revenueBarsFromStatements orders oldest→newest and computes period-over-period deltas', () => {
  // fetched newest-first (recentFyPeriods order)
  const bars = revenueBarsFromStatements(response([
    ['2024-FY', 130.5],
    ['2023-FY', 60.9],
    ['2022-FY', 26.9],
  ]))
  assert.deepEqual(bars.map((b) => b.period), ['2022-FY', '2023-FY', '2024-FY'])
  assert.equal(bars[0].deltaPct, null) // oldest has no prior
  assert.ok(Math.abs((bars[1].deltaPct ?? 0) - (60.9 - 26.9) / 26.9) < 1e-9)
  assert.ok(Math.abs((bars[2].deltaPct ?? 0) - (130.5 - 60.9) / 60.9) < 1e-9)
})

test('revenueBarsFromStatements skips periods with no revenue line', () => {
  const bars = revenueBarsFromStatements(response([
    ['2024-FY', 130.5],
    ['2023-FY', null],
    ['2022-FY', 26.9],
  ]))
  assert.deepEqual(bars.map((b) => b.value), [26.9, 130.5])
  // FY2022 to FY2024 skips a year: no delta spans it.
  assert.equal(bars[1].deltaPct, null)
})

test('revenueBarsFromStatements shows a quarter-over-quarter delta only between adjacent quarters', () => {
  const bars = revenueBarsFromStatements(response([
    ['2026-Q3', 30],
    ['2026-Q1', 20],
    ['2025-Q4', 10],
  ]))
  assert.deepEqual(bars.map((b) => [b.period, b.deltaPct]), [['2025-Q4', null], ['2026-Q1', 1], ['2026-Q3', null]])
})

test('revenueBarsFromStatements keeps the delta across a 16-week quarter, as Costco files one', () => {
  const at = (period: string, end: string, revenue: number) =>
    ({ period, outcome: { outcome: 'available' as const, data: { ...statement(period, revenue), period_end: end } } })
  const costco = (results: ReturnType<typeof at>[]): GetStatementsResponse => ({ ...response([]), results })
  // Q3 (12 weeks) ends 2025-05-11, Q4 (16 weeks) 112 days later, Q1 (12 weeks) 84 days after that.
  const bars = revenueBarsFromStatements(costco([at('2026-Q1', '2025-11-23', 66), at('2025-Q4', '2025-08-31', 86), at('2025-Q3', '2025-05-11', 63)]))
  assert.deepEqual(bars.map((b) => [b.period, b.deltaPct !== null]), [['2025-Q3', false], ['2025-Q4', true], ['2026-Q1', true]])
  // Without Q4, Q3 to Q1 is 196 days: a quarter is missing, so no delta.
  const skipped = revenueBarsFromStatements(costco([at('2026-Q1', '2025-11-23', 66), at('2025-Q3', '2025-05-11', 63)]))
  assert.equal(skipped[1]!.deltaPct, null)
})

test('formatPeriodLabel renders compact FY/quarter labels', () => {
  assert.equal(formatPeriodLabel('2024-FY'), 'FY24')
  assert.equal(formatPeriodLabel('2024-Q3'), "Q3'24")
  assert.equal(formatPeriodLabel('weird'), 'weird')
})
