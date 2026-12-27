import assert from 'node:assert/strict'
import test from 'node:test'

import {
  DEFAULT_SCENARIO_PRESET,
  SCENARIO_PRESETS,
  buildScenarioExportRows,
  computeScenarioModel,
  extractScenarioBaseline,
  solveImpliedIrrBisection,
  type ScenarioBaselineInputs,
} from './scenarioModelMath.ts'
import type { NormalizedStatement } from './statements.ts'
import type { QuoteSnapshot } from './quote.ts'
import type { SplitHistory } from './splitHistory.ts'

const BASELINE: ScenarioBaselineInputs = {
  currentPrice: 100,
  dilutedSharesMillions: 100, // $10B market cap
  netCashMillions: 1_000,     // $1B net cash
  baseRevenueMillions: 2_000, // $2B revenue
  currency: 'USD',
}

test('solveImpliedIrrBisection converges to the exact 5-year annualized return', () => {
  // $100 -> $161.051 over 5 years = 10.00% IRR
  const irr10 = solveImpliedIrrBisection(100, 100 * 1.1 ** 5, 5)
  assert.ok(irr10 !== null)
  assert.ok(Math.abs(irr10 - 10) < 0.01, `expected ~10%, got ${irr10}`)

  // $100 -> $59.049 over 5 years = -10.00% IRR
  const irrNeg10 = solveImpliedIrrBisection(100, 100 * 0.9 ** 5, 5)
  assert.ok(irrNeg10 !== null)
  assert.ok(Math.abs(irrNeg10 - -10) < 0.01, `expected ~-10%, got ${irrNeg10}`)

  // Invalid inputs return null instead of NaN or Infinity
  assert.equal(solveImpliedIrrBisection(0, 120, 5), null)
  assert.equal(solveImpliedIrrBisection(100, 0, 5), null)
  assert.equal(solveImpliedIrrBisection(100, -50, 5), null)
  assert.equal(solveImpliedIrrBisection(100, 120, 0), null)
})

test('computeScenarioModel computes Year-5 revenue, FCF, PV, conditional price gap, IRR, and skew', () => {
  const assumptions = SCENARIO_PRESETS.base.cases
  const result = computeScenarioModel(BASELINE, assumptions)

  assert.equal(result.valid, true)
  if (!result.valid) return
  assert.deepEqual(result.missingInputs, [])
  assert.deepEqual(result.ordered.map((c) => c.key), ['bear', 'base', 'bull'])

  const base = result.cases.base
  // 2000 * 1.10^5 = 3221.02
  assert.ok(Math.abs(base.year5RevenueMillions - 3221.02) < 0.05)
  // 3221.02 * 0.20 = 644.20
  assert.ok(Math.abs(base.year5FcfMillions - 644.2) < 0.05)
  // 644.20 * 22 = 14172.49 EV, + 1000 net cash = 15172.49 equity / 100M shares = 151.72
  assert.ok(Math.abs(base.exitValuePerShare - 151.72) < 0.05)
  // PV at 10% over 5 years: 151.72 / 1.10^5 = 94.21
  assert.ok(Math.abs(base.pvValuePerShare - 94.21) < 0.05)
  // Conditional price gap (PV - P) / P = -5.79%
  assert.ok(base.conditionalPriceGapPct !== null && Math.abs(base.conditionalPriceGapPct - -5.79) < 0.1)
  // Implied 5-year IRR from 100 to 151.72 = 8.70%
  assert.ok(base.impliedIrrPct !== null && Math.abs(base.impliedIrrPct - 8.70) < 0.1)

  // Bull > Base > Bear ordering
  assert.ok(result.cases.bear.exitValuePerShare < base.exitValuePerShare)
  assert.ok(base.exitValuePerShare < result.cases.bull.exitValuePerShare)

  // Skew ratio matches (Bull - P) / (P - Bear) on PV basis
  const expectedSkew = (result.cases.bull.pvValuePerShare - 100) / (100 - result.cases.bear.pvValuePerShare)
  assert.ok(result.riskRewardSkew !== null)
  assert.ok(Math.abs(result.riskRewardSkew - expectedSkew) < 0.05)
})

test('computeScenarioModel charges a modeled buyback its cash, so retiring shares is not free', () => {
  const flat = { revenueCagrPct: 0, year5FcfMarginPct: 20, exitMultiple: 10, hurdleRatePct: 10 }
  const run = (annualShareChangePct: number) => {
    const result = computeScenarioModel(BASELINE, { bear: { ...flat, annualShareChangePct }, base: { ...flat, annualShareChangePct }, bull: { ...flat, annualShareChangePct } })
    assert.equal(result.valid, true)
    return result.valid ? result.cases.base : null
  }
  // 2000 * 20% * 10x = 4000 EV + 1000 net cash = 5000 equity; at -2% a year, 100M shares fall to 90.39M.
  const bought = run(-2)!
  const retired = 100 - 100 * 0.98 ** 5
  // The retired shares cost today's $100 each: 5000 - 960.8 = 4039.2 equity over 90.39M shares = 44.69.
  assert.ok(Math.abs(bought.year5EquityValueMillions - (5000 - retired * 100)) < 0.05, `${bought.year5EquityValueMillions}`)
  assert.ok(Math.abs(bought.exitValuePerShare - (5000 - retired * 100) / (100 - retired)) < 0.05, `${bought.exitValuePerShare}`)
  // Dilution raises no cash: equity stays 5000 over more shares.
  assert.ok(Math.abs(run(2)!.year5EquityValueMillions - 5000) < 0.05)
})

test('computeScenarioModel handles missing baseline, zero bear downside, and negative skew cleanly', () => {
  const missing = computeScenarioModel(
    { ...BASELINE, baseRevenueMillions: null, dilutedSharesMillions: null },
    SCENARIO_PRESETS[DEFAULT_SCENARIO_PRESET].cases
  )
  assert.equal(missing.valid, false)
  assert.deepEqual(missing.missingInputs, ['Diluted shares', 'Base revenue'])
  assert.equal(missing.riskRewardSkew, null)

  // A blank net cash is missing, never zero debt.
  const noNetCash = computeScenarioModel({ ...BASELINE, netCashMillions: null }, SCENARIO_PRESETS.base.cases)
  assert.equal(noNetCash.valid, false)
  assert.deepEqual(noNetCash.missingInputs, ['Net cash'])

  // High bear case above current price: P - Bear <= 0 -> null skew (no divide-by-zero / Infinity)
  const cheap = computeScenarioModel(
    { ...BASELINE, currentPrice: 20 },
    SCENARIO_PRESETS.compounder.cases
  )
  assert.equal(cheap.valid, true)
  assert.equal(cheap.riskRewardSkew, null)

  // Very expensive current price above bull PV: negative skew reported honestly
  const expensive = computeScenarioModel(
    { ...BASELINE, currentPrice: 500 },
    SCENARIO_PRESETS.short_derate.cases
  )
  assert.equal(expensive.valid, true)
  assert.ok(expensive.riskRewardSkew !== null && expensive.riskRewardSkew < 0)
})

const INCOME: Pick<NormalizedStatement, 'lines' | 'fiscal_year' | 'reporting_currency' | 'reported_at'> = {
  fiscal_year: 2027,
  reporting_currency: 'USD',
  reported_at: '2027-02-24T00:00:00.000Z',
  lines: [
    { metric_key: 'revenue', value_num: 100, unit: 'currency', scale: 1_000_000_000, coverage_level: 'full' },
    { metric_key: 'net_income', value_num: 20, unit: 'currency', scale: 1_000_000_000, coverage_level: 'full' },
    { metric_key: 'eps_diluted', value_num: 10, unit: 'per_share', scale: 1, coverage_level: 'full' },
    { metric_key: 'weighted_average_diluted_shares', value_num: 2_500, unit: 'shares', scale: 1_000_000, coverage_level: 'full' },
  ],
}

test('extractScenarioBaseline prefills only sourced figures, each labelled with its fiscal year', () => {
  const quote: Pick<QuoteSnapshot, 'latest_price' | 'currency' | 'as_of' | 'served_at'> = { latest_price: 150, currency: 'USD', as_of: '2027-06-01T19:00:00.000Z', served_at: '2027-06-01T19:05:00.000Z' }
  const splits: SplitHistory = { status: 'ok', listing_id: 'l-1', timezone: 'America/New_York', checked_at: '2027-06-01T12:00:00.000Z', splits: [] }
  const { baseline, sources } = extractScenarioBaseline({ quote, income: INCOME, splits })
  assert.deepEqual(baseline, {
    currentPrice: 150,
    baseRevenueMillions: 100_000,
    dilutedSharesMillions: 2_500, // the reported line, not net income / EPS
    netCashMillions: null, // no certified net cash reaches the web
    currency: 'USD',
  })
  assert.deepEqual(sources, {
    currentPrice: 'Quote',
    baseRevenueMillions: 'Reported FY2027',
    dilutedSharesMillions: 'Reported FY2027',
  })

  // Revenue in another currency than the price is not prefilled.
  const eur = extractScenarioBaseline({ quote, income: { ...INCOME, reporting_currency: 'EUR' }, splits })
  assert.equal(eur.baseline.baseRevenueMillions, null)
  assert.deepEqual(eur.sources, { currentPrice: 'Quote' })
})

test('extractScenarioBaseline restates diluted shares by the splits after the filing and by the quote, and leaves them unset when it cannot (#975)', () => {
  const quote: Pick<QuoteSnapshot, 'latest_price' | 'currency' | 'as_of' | 'served_at'> = { latest_price: 180, currency: 'USD', as_of: '2026-12-24T21:00:00.000Z', served_at: '2026-12-24T22:00:00.000Z' }
  const history = (splits: ReadonlyArray<[string, string, string]>, checked_at = '2026-12-24T23:00:00.000Z'): SplitHistory => ({
    status: 'ok',
    listing_id: 'l-1',
    timezone: 'America/New_York',
    checked_at,
    splits: splits.map(([execution_date, split_from, split_to]) => ({ execution_date, split_from, split_to, provider_ref: null })),
  })
  // NVDA: FY2024 (ended 2024-01-28), 10-K filed 2024-02-21, 10-for-1 executed 2024-06-10.
  const nvda: typeof INCOME = { ...INCOME, fiscal_year: 2024, reported_at: '2024-02-21T00:00:00.000Z', lines: [{ metric_key: 'weighted_average_diluted_shares', value_num: 2_494, unit: 'shares', scale: 1_000_000, coverage_level: 'full' as const }] }
  const shares = (income: typeof nvda, splits: SplitHistory | null, at = quote) => {
    const { baseline, sources } = extractScenarioBaseline({ quote: at, income, splits })
    return [baseline.dilutedSharesMillions, sources.dilutedSharesMillions ?? null]
  }
  const nvdaSplits = history([['2021-07-20', '1', '4'], ['2024-06-10', '1', '10']])
  assert.deepEqual(shares(nvda, nvdaSplits), [24_940, 'Reported FY2024, split-adjusted'], 'only the split after the filing applies')

  // WMT: FY2024 ended 2024-01-31, 3-for-1 executed 2024-02-23, 10-K filed 2024-03-15 on the post-split basis.
  const wmt = { ...nvda, reported_at: '2024-03-15T00:00:00.000Z', lines: [{ ...nvda.lines[0]!, value_num: 8_077 }] }
  assert.deepEqual(shares(wmt, history([['2024-02-23', '1', '3']])), [8_077, 'Reported FY2024'], 'a split before the filing is already in its count')

  // A split announced for after the quote's date has not moved today's price.
  assert.deepEqual(shares(nvda, history([['2024-06-10', '1', '10'], ['2027-01-15', '1', '2']])), [24_940, 'Reported FY2024, split-adjusted'])
  // A split executed after the quote's date but by the day it was served: Polygon's bar fallback
  // serves a post-split close fetched on the ex-date and can date it to the prior session (#983),
  // so the price's split basis cannot be told.
  const exDate = { ...quote, as_of: '2024-06-07T20:00:00.000Z', served_at: '2024-06-10T14:00:00.000Z' }
  assert.deepEqual(shares(nvda, history([['2024-06-10', '1', '10']], '2024-06-10T13:00:00.000Z'), exDate), [null, null])
  // #983: the ex-date's refresh failed, so the history is the one checked 06-07, the day the quote is dated.
  // Listed ahead or not, the split may be in a price served on the ex-date.
  assert.deepEqual(shares(nvda, history([['2024-06-10', '1', '10']], '2024-06-07T22:00:00.000Z'), exDate), [null, null], 'split listed ahead')
  assert.deepEqual(shares(nvda, history([], '2024-06-07T22:00:00.000Z'), exDate), [null, null], 'split not yet listed')
  // A price served before the split is on the pre-split basis, however late the history was checked.
  const beforeSplit = { ...exDate, served_at: '2024-06-07T21:00:00.000Z' }
  assert.deepEqual(shares(nvda, history([['2024-06-10', '1', '10']], '2024-06-10T13:00:00.000Z'), beforeSplit), [2_494, 'Reported FY2024'])
  // The quote's day is the listing's: 2026-12-25 01:00 UTC is still 2026-12-24 in New York, and the history was checked that day.
  assert.deepEqual(shares(nvda, history([['2024-06-10', '1', '10']], '2026-12-24T15:00:00.000Z'), { ...quote, as_of: '2026-12-25T01:00:00.000Z', served_at: '2026-12-25T01:00:00.000Z' }), [24_940, 'Reported FY2024, split-adjusted'])

  // Unset, never read as "no splits": loading or failed, a gap, a history checked before the quote's date, no filing date, a bad ratio.
  for (const [splits, income, why] of [
    [null, nvda, 'loading or failed'],
    [{ status: 'gap', reason_code: 'split_history_missing' }, nvda, 'no history stored'],
    [{ status: 'gap', reason_code: 'split_listing_unresolved' }, nvda, 'no one common-stock listing'],
    [history([['2024-06-10', '1', '10']], '2026-12-23T23:00:00.000Z'), nvda, 'checked the day before the quote'],
    [nvdaSplits, { ...nvda, reported_at: null }, 'no filing date'],
    [history([['2024-06-10', '0', '10']]), nvda, 'a ratio that is not positive'],
  ] as const) assert.deepEqual(shares(income, splits), [null, null], why)
  assert.deepEqual(shares(nvda, nvdaSplits, null as never), [null, null], 'no quote, no date to restate to')
})

test('buildScenarioExportRows labels each baseline source and the scenario as the user\'s', () => {
  const assumptions = SCENARIO_PRESETS.base.cases
  const result = computeScenarioModel(BASELINE, assumptions)
  const sources = { currentPrice: 'Quote', netCashMillions: 'Your input' }
  const rows = buildScenarioExportRows({ subjectLabel: 'NVDA', baseline: BASELINE, sources, assumptions, result })
  const flat = rows.map((r) => r.join(' | ')).join('\n')
  assert.match(flat, /Source \| Quote \| User input \| Your input \| User input/)
  assert.match(flat, /Your Assumptions/)
  assert.match(flat, /Your Scenario Outputs/)
  assert.doesNotMatch(flat, /Reported|EBITDA/)

  const eur = buildScenarioExportRows({ subjectLabel: 'SAP', baseline: { ...BASELINE, currency: 'EUR' }, sources, assumptions, result }).map((r) => r.join(' | ')).join('\n')
  assert.match(eur, /Net Cash \(EUR M\) \| Base Revenue \(EUR M\)/)
  assert.match(eur, /Year-5 Revenue \(EUR M\)[\s\S]*Year-5 FCF \(EUR M\)/)
  assert.doesNotMatch(eur, /\$M/)

  const unconfirmed = buildScenarioExportRows({ subjectLabel: 'NVDA', baseline: BASELINE, sources, assumptions, result: null })
  assert.doesNotMatch(unconfirmed.map((r) => r.join(' | ')).join('\n'), /Outputs|Value \/ Share/)
})

test('computeScenarioModel declines a case with no positive year-5 FCF, since an EV/FCF multiple prices none', () => {
  const base = SCENARIO_PRESETS.base.cases
  const burning = computeScenarioModel(BASELINE, { ...base, bear: { ...base.bear, year5FcfMarginPct: -10 } })
  assert.equal(burning.valid, false)
  assert.equal(burning.cases, null)
  assert.deepEqual(burning.missingInputs, ['a positive Year-5 FCF margin (Bear)'])

  const noMultiple = computeScenarioModel(BASELINE, { ...base, bull: { ...base.bull, exitMultiple: 0 } })
  assert.deepEqual(noMultiple.missingInputs, ['a positive exit multiple (Bull)'])

  const flipped = computeScenarioModel(BASELINE, { ...base, base: { ...base.base, annualShareChangePct: -100, hurdleRatePct: -120 } })
  assert.deepEqual(flipped.missingInputs, ['an annual share change above -100% (Base)', 'a hurdle rate above -100% (Base)'])
})
