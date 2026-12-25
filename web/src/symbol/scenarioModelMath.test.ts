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

const BASELINE: ScenarioBaselineInputs = {
  currentPrice: 100,
  dilutedSharesMillions: 100, // $10B market cap
  netCashMillions: 1_000,     // $1B net cash
  baseRevenueMillions: 2_000, // $2B revenue
  baseFcfMillions: 400,       // $400M FCF
  ebitdaMarginPct: 28,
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
  const result = computeScenarioModel(BASELINE, assumptions, 'ev_fcf')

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

test('computeScenarioModel handles missing baseline, zero bear downside, and negative skew cleanly', () => {
  const missing = computeScenarioModel(
    { ...BASELINE, baseRevenueMillions: null, dilutedSharesMillions: null },
    SCENARIO_PRESETS[DEFAULT_SCENARIO_PRESET].cases,
    'ev_fcf',
  )
  assert.equal(missing.valid, false)
  assert.deepEqual(missing.missingInputs, ['Diluted shares', 'Base revenue'])
  assert.equal(missing.riskRewardSkew, null)

  // High bear case above current price: P - Bear <= 0 -> null skew (no divide-by-zero / Infinity)
  const cheap = computeScenarioModel(
    { ...BASELINE, currentPrice: 20 },
    SCENARIO_PRESETS.compounder.cases,
    'ev_fcf',
  )
  assert.equal(cheap.valid, true)
  assert.equal(cheap.riskRewardSkew, null)
  assert.equal(cheap.skewLabel, 'No Bear downside')

  // Very expensive current price above bull PV: negative skew reported honestly
  const expensive = computeScenarioModel(
    { ...BASELINE, currentPrice: 500 },
    SCENARIO_PRESETS.short_derate.cases,
    'ev_fcf',
  )
  assert.equal(expensive.valid, true)
  assert.ok(expensive.riskRewardSkew !== null && expensive.riskRewardSkew < 0)
  assert.match(expensive.skewLabel, /Negative/)
})

test('computeScenarioModel uses EV/EBITDA margin when selected and labels proxy fallback', () => {
  const withEbitda = computeScenarioModel(BASELINE, SCENARIO_PRESETS.base.cases, 'ev_ebitda')
  const withFcf = computeScenarioModel(BASELINE, SCENARIO_PRESETS.base.cases, 'ev_fcf')
  assert.equal(withEbitda.valid, true)
  assert.equal(withFcf.valid, true)
  if (!withEbitda.valid || !withFcf.valid) return
  assert.equal(withEbitda.cases.base.evToFcfNote, null)
  assert.ok(withEbitda.cases.base.year5EvMillions > withFcf.cases.base.year5EvMillions)

  const withoutEbitda = computeScenarioModel({ ...BASELINE, ebitdaMarginPct: null }, SCENARIO_PRESETS.base.cases, 'ev_ebitda')
  assert.equal(withoutEbitda.valid, true)
  if (!withoutEbitda.valid) return
  assert.match(withoutEbitda.cases.base.evToFcfNote ?? '', /FCF margin proxy/i)
})

test('extractScenarioBaseline reads reported price, revenue, FCF, net cash, and derived shares', () => {
  const quote: Pick<QuoteSnapshot, 'latest_price' | 'currency'> = { latest_price: 150, currency: 'USD' }
  const income: Pick<NormalizedStatement, 'lines'> = {
    lines: [
      { metric_key: 'revenue', value_num: 100, unit: 'currency', scale: 1_000_000_000, coverage_level: 'full' },
      { metric_key: 'net_income', value_num: 20, unit: 'currency', scale: 1_000_000_000, coverage_level: 'full' },
      { metric_key: 'eps_diluted', value_num: 10, unit: 'per_share', scale: 1, coverage_level: 'full' },
    ],
  }
  const balance: Pick<NormalizedStatement, 'lines'> = {
    lines: [
      { metric_key: 'cash_and_equivalents', value_num: 30, unit: 'currency', scale: 1_000_000_000, coverage_level: 'full' },
      { metric_key: 'short_term_investments', value_num: 10, unit: 'currency', scale: 1_000_000_000, coverage_level: 'full' },
      { metric_key: 'long_term_debt_noncurrent', value_num: 15, unit: 'currency', scale: 1_000_000_000, coverage_level: 'full' },
    ],
  }
  const cashflow: Pick<NormalizedStatement, 'lines'> = {
    lines: [
      { metric_key: 'operating_cash_flow', value_num: 28, unit: 'currency', scale: 1_000_000_000, coverage_level: 'full' },
      { metric_key: 'capex', value_num: -4, unit: 'currency', scale: 1_000_000_000, coverage_level: 'full' },
    ],
  }

  const { baseline, reportedFields } = extractScenarioBaseline({ quote, income, balance, cashflow })
  assert.equal(baseline.currentPrice, 150)
  assert.equal(baseline.baseRevenueMillions, 100_000)
  assert.equal(baseline.baseFcfMillions, 24_000)
  assert.equal(baseline.netCashMillions, 25_000)
  assert.equal(baseline.dilutedSharesMillions, 2_000)
  assert.deepEqual(
    [...reportedFields].sort(),
    ['baseFcfMillions', 'baseRevenueMillions', 'currentPrice', 'dilutedSharesMillions', 'netCashMillions'],
  )
})

test('buildScenarioExportRows separates Reported Baseline from User / Analyst Assumptions', () => {
  const assumptions = SCENARIO_PRESETS.base.cases
  const result = computeScenarioModel(BASELINE, assumptions, 'ev_fcf')
  const rows = buildScenarioExportRows({
    subjectLabel: 'NVDA',
    baseline: BASELINE,
    assumptions,
    exitMultipleKind: 'ev_fcf',
    result,
  })
  const flat = rows.map((r) => r.join(' | ')).join('\n')
  assert.match(flat, /User \/ Analyst Assumptions/)
  assert.match(flat, /Reported Baseline/)
  assert.match(flat, /Risk\/Reward Skew/)
  assert.match(flat, /Implied 5Y IRR/)
  assert.match(flat, /Bear.*Base.*Bull/)
})
