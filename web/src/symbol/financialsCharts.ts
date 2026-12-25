// Pure shaping for the Financials revenue-trend bars: extract revenue per
// period from the statements response, order oldest→newest (the response comes
// newest-first), and compute the period-over-period delta only against the
// period just before, by end date: no delta spans a gap.

import { findLineValue, type GetStatementsResponse } from './statements.ts'

export type RevenueBar = {
  period: string
  value: number
  // Fractional change vs the bar before it when that bar is the period just before; else null.
  deltaPct: number | null
}

const DAY_MS = 86_400_000
// The most days between the end dates of two adjacent periods: a 53-week year, or a 17-week quarter
// with slack (125 days, as QUARTER_DAYS in services/financial-core/src/periods.ts). A skipped period
// puts them at least two 12-week quarters (168 days) or two years apart.
const ADJACENT_END_DAYS: Readonly<Record<string, number>> = { fiscal_q: 125, fiscal_y: 380 }

export function revenueBarsFromStatements(response: GetStatementsResponse): RevenueBar[] {
  const ascending = [...response.results].reverse()
  const bars: RevenueBar[] = []
  let prev: { value: number; kind: string; end: number } | null = null
  for (const entry of ascending) {
    if (entry.outcome.outcome !== 'available') continue
    const { data } = entry.outcome
    const revenue = findLineValue(data, 'revenue')
    if (revenue === null) continue
    const end = Date.parse(data.period_end)
    const adjacent = prev !== null && prev.kind === data.period_kind && (end - prev.end) / DAY_MS <= (ADJACENT_END_DAYS[data.period_kind] ?? 0)
    bars.push({
      period: entry.period,
      value: revenue,
      deltaPct: adjacent && prev!.value !== 0 ? (revenue - prev!.value) / prev!.value : null,
    })
    prev = { value: revenue, kind: data.period_kind, end }
  }
  return bars
}

// '2024-FY' → 'FY24'; '2024-Q3' → "Q3'24"; anything else passes through.
export function formatPeriodLabel(period: string): string {
  const match = period.match(/^(\d{4})-(FY|Q[1-4])$/)
  if (!match) return period
  const [, year, kind] = match
  const yy = year.slice(2)
  return kind === 'FY' ? `FY${yy}` : `${kind}'${yy}`
}
