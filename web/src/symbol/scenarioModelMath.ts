// Pure math and preset definitions for the interactive Pod Scenario Modeler.
// All assumption inputs represent analyst judgment ("User / Analyst Assumptions")
// kept strictly separate from reported baseline facts (ADR 0005).

import type { TableRows } from '../blocks/tableCopy.ts'
import type { QuoteSnapshot } from './quote.ts'
import { findLineValue, type NormalizedStatement } from './statements.ts'

export type ScenarioCaseKey = 'bear' | 'base' | 'bull'
export type ExitMultipleKind = 'ev_fcf' | 'ev_ebitda'
export type ScenarioPresetId = 'conservative' | 'base' | 'compounder' | 'short_derate'

export const SCENARIO_HORIZON_YEARS = 5
export const ASSUMPTIONS_LABEL = 'User / Analyst Assumptions'

export type ScenarioBaselineField =
  | 'currentPrice'
  | 'dilutedSharesMillions'
  | 'netCashMillions'
  | 'baseRevenueMillions'
  | 'baseFcfMillions'

export type ScenarioBaselineInputs = {
  currentPrice: number | null
  dilutedSharesMillions: number | null
  netCashMillions: number | null
  baseRevenueMillions: number | null
  baseFcfMillions: number | null
  ebitdaMarginPct: number | null
  currency: string
}

export type ScenarioCaseAssumptions = {
  revenueCagrPct: number
  year5FcfMarginPct: number
  annualShareChangePct: number
  exitMultiple: number
  hurdleRatePct: number
}

export type ScenarioAssumptionsByCase = Record<ScenarioCaseKey, ScenarioCaseAssumptions>

export type ScenarioPreset = {
  id: ScenarioPresetId
  label: string
  cases: ScenarioAssumptionsByCase
}

export const DEFAULT_SCENARIO_PRESET: ScenarioPresetId = 'base'

export const SCENARIO_PRESETS: Readonly<Record<ScenarioPresetId, ScenarioPreset>> = {
  conservative: {
    id: 'conservative',
    label: 'Conservative',
    cases: {
      bear: { revenueCagrPct: 0, year5FcfMarginPct: 10, annualShareChangePct: 1.5, exitMultiple: 12, hurdleRatePct: 10 },
      base: { revenueCagrPct: 5, year5FcfMarginPct: 15, annualShareChangePct: 0.5, exitMultiple: 16, hurdleRatePct: 10 },
      bull: { revenueCagrPct: 10, year5FcfMarginPct: 20, annualShareChangePct: 0, exitMultiple: 20, hurdleRatePct: 10 },
    },
  },
  base: {
    id: 'base',
    label: 'Base',
    cases: {
      bear: { revenueCagrPct: 3, year5FcfMarginPct: 14, annualShareChangePct: 1.0, exitMultiple: 15, hurdleRatePct: 10 },
      base: { revenueCagrPct: 10, year5FcfMarginPct: 20, annualShareChangePct: 0, exitMultiple: 22, hurdleRatePct: 10 },
      bull: { revenueCagrPct: 18, year5FcfMarginPct: 26, annualShareChangePct: -1.0, exitMultiple: 28, hurdleRatePct: 10 },
    },
  },
  compounder: {
    id: 'compounder',
    label: 'Compounder',
    cases: {
      bear: { revenueCagrPct: 8, year5FcfMarginPct: 18, annualShareChangePct: 0, exitMultiple: 20, hurdleRatePct: 11 },
      base: { revenueCagrPct: 16, year5FcfMarginPct: 26, annualShareChangePct: -1.0, exitMultiple: 28, hurdleRatePct: 11 },
      bull: { revenueCagrPct: 25, year5FcfMarginPct: 34, annualShareChangePct: -2.0, exitMultiple: 35, hurdleRatePct: 11 },
    },
  },
  short_derate: {
    id: 'short_derate',
    label: 'Short / De-rate',
    cases: {
      bear: { revenueCagrPct: -5, year5FcfMarginPct: 8, annualShareChangePct: 2.0, exitMultiple: 10, hurdleRatePct: 10 },
      base: { revenueCagrPct: 2, year5FcfMarginPct: 12, annualShareChangePct: 1.0, exitMultiple: 14, hurdleRatePct: 10 },
      bull: { revenueCagrPct: 8, year5FcfMarginPct: 18, annualShareChangePct: 0, exitMultiple: 18, hurdleRatePct: 10 },
    },
  },
}

export const SCENARIO_CASE_ORDER: ReadonlyArray<{ key: ScenarioCaseKey; label: 'Bear' | 'Base' | 'Bull' }> = [
  { key: 'bear', label: 'Bear' },
  { key: 'base', label: 'Base' },
  { key: 'bull', label: 'Bull' },
]

export type ScenarioCaseResult = {
  key: ScenarioCaseKey
  label: 'Bear' | 'Base' | 'Bull'
  year5RevenueMillions: number
  year5FcfMillions: number
  year5SharesMillions: number
  year5EvMillions: number
  year5EquityValueMillions: number
  exitValuePerShare: number
  pvValuePerShare: number
  conditionalPriceGapPct: number | null
  exitUpsidePct: number | null
  impliedIrrPct: number | null
  evToFcfNote: string | null
}

export type ScenarioModelResult =
  | {
      valid: true
      missingInputs: readonly []
      cases: Record<ScenarioCaseKey, ScenarioCaseResult>
      ordered: ReadonlyArray<ScenarioCaseResult>
      riskRewardSkew: number | null
      skewLabel: string
    }
  | {
      valid: false
      missingInputs: ReadonlyArray<string>
      cases: null
      ordered: readonly []
      riskRewardSkew: null
      skewLabel: string
    }

const MAX_ABS_VALUE = 1e12

function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0
  const clamped = Math.max(-MAX_ABS_VALUE, Math.min(MAX_ABS_VALUE, value))
  const factor = 10 ** decimals
  const rounded = Math.round(clamped * factor) / factor
  return Object.is(rounded, -0) ? 0 : rounded
}

// Solves currentPrice = terminalValuePerShare / (1 + r)^years via bounded bisection.
export function solveImpliedIrrBisection(
  currentPrice: number,
  terminalValuePerShare: number,
  years: number,
): number | null {
  if (
    !Number.isFinite(currentPrice) ||
    !Number.isFinite(terminalValuePerShare) ||
    !Number.isFinite(years) ||
    currentPrice <= 0 ||
    terminalValuePerShare <= 0 ||
    years <= 0
  ) {
    return null
  }
  const npv = (rate: number) => terminalValuePerShare / (1 + rate) ** years - currentPrice
  let low = -0.95
  let high = 10.0
  const npvLow = npv(low)
  const npvHigh = npv(high)
  if (!Number.isFinite(npvLow) || !Number.isFinite(npvHigh)) return null
  if (npvLow < 0 || npvHigh > 0) return null

  for (let i = 0; i < 80; i += 1) {
    const mid = (low + high) / 2
    const val = npv(mid)
    if (Math.abs(val) < 1e-10 || high - low < 1e-10) return roundTo(mid * 100, 2)
    if (val > 0) low = mid
    else high = mid
  }
  return roundTo(((low + high) / 2) * 100, 2)
}

function classifySkew(skew: number | null, hasPrice: boolean, bearBelowPrice: boolean): string {
  if (!hasPrice) return 'Enter current price'
  if (skew === null) return bearBelowPrice ? 'N/A' : 'No Bear downside'
  if (skew < 0) return 'Negative (Bull < P)'
  if (skew >= 3) return 'Favorable (≥3×)'
  if (skew >= 1.5) return 'Balanced'
  return 'Tight'
}

export function computeScenarioModel(
  baseline: ScenarioBaselineInputs,
  assumptions: ScenarioAssumptionsByCase,
  exitMultipleKind: ExitMultipleKind,
): ScenarioModelResult {
  const missingInputs: string[] = []
  if (baseline.currentPrice === null || !Number.isFinite(baseline.currentPrice) || baseline.currentPrice <= 0) {
    missingInputs.push('Current price')
  }
  if (
    baseline.dilutedSharesMillions === null ||
    !Number.isFinite(baseline.dilutedSharesMillions) ||
    baseline.dilutedSharesMillions <= 0
  ) {
    missingInputs.push('Diluted shares')
  }
  if (
    baseline.baseRevenueMillions === null ||
    !Number.isFinite(baseline.baseRevenueMillions) ||
    baseline.baseRevenueMillions <= 0
  ) {
    missingInputs.push('Base revenue')
  }

  if (missingInputs.length > 0) {
    return {
      valid: false,
      missingInputs,
      cases: null,
      ordered: [],
      riskRewardSkew: null,
      skewLabel: `Missing: ${missingInputs.join(', ')}`,
    }
  }

  const price = baseline.currentPrice!
  const shares0 = baseline.dilutedSharesMillions!
  const netCash = Number.isFinite(baseline.netCashMillions) ? (baseline.netCashMillions ?? 0) : 0
  const rev0 = baseline.baseRevenueMillions!

  const computed = {} as Record<ScenarioCaseKey, ScenarioCaseResult>
  const ordered: ScenarioCaseResult[] = []

  for (const { key, label } of SCENARIO_CASE_ORDER) {
    const a = assumptions[key]
    const growthFactor = (1 + a.revenueCagrPct / 100) ** SCENARIO_HORIZON_YEARS
    const shareFactor = (1 + a.annualShareChangePct / 100) ** SCENARIO_HORIZON_YEARS
    const discountFactor = (1 + a.hurdleRatePct / 100) ** SCENARIO_HORIZON_YEARS

    const year5Revenue = rev0 * growthFactor
    const year5Fcf = year5Revenue * (a.year5FcfMarginPct / 100)
    const year5Shares = Math.max(0.01, shares0 * shareFactor)

    let exitMetric = year5Fcf
    let evToFcfNote: string | null = null
    if (exitMultipleKind === 'ev_ebitda') {
      if (baseline.ebitdaMarginPct !== null && Number.isFinite(baseline.ebitdaMarginPct)) {
        exitMetric = year5Revenue * (baseline.ebitdaMarginPct / 100)
      } else {
        evToFcfNote = 'Uses Year-5 FCF margin proxy (no EBITDA margin baseline).'
      }
    }

    const year5Ev = exitMetric * a.exitMultiple
    const year5EquityValue = year5Ev + netCash
    const exitValuePerShare = year5EquityValue / year5Shares
    const pvValuePerShare = discountFactor > 0 ? exitValuePerShare / discountFactor : exitValuePerShare

    const conditionalPriceGapPct = roundTo(((pvValuePerShare - price) / price) * 100, 2)
    const exitUpsidePct = roundTo(((exitValuePerShare - price) / price) * 100, 2)
    const impliedIrrPct = solveImpliedIrrBisection(price, exitValuePerShare, SCENARIO_HORIZON_YEARS)

    const result: ScenarioCaseResult = {
      key,
      label,
      year5RevenueMillions: roundTo(year5Revenue, 2),
      year5FcfMillions: roundTo(year5Fcf, 2),
      year5SharesMillions: roundTo(year5Shares, 2),
      year5EvMillions: roundTo(year5Ev, 2),
      year5EquityValueMillions: roundTo(year5EquityValue, 2),
      exitValuePerShare: roundTo(exitValuePerShare, 2),
      pvValuePerShare: roundTo(pvValuePerShare, 2),
      conditionalPriceGapPct,
      exitUpsidePct,
      impliedIrrPct,
      evToFcfNote,
    }
    computed[key] = result
    ordered.push(result)
  }

  const bearPv = computed.bear.pvValuePerShare
  const bullPv = computed.bull.pvValuePerShare
  const downside = price - bearPv
  const riskRewardSkew = downside > 0 ? roundTo((bullPv - price) / downside, 2) : null

  return {
    valid: true,
    missingInputs: [],
    cases: computed,
    ordered,
    riskRewardSkew,
    skewLabel: classifySkew(riskRewardSkew, price > 0, downside > 0),
  }
}

export function extractScenarioBaseline(input: {
  quote: Pick<QuoteSnapshot, 'latest_price' | 'currency'> | null
  income?: Pick<NormalizedStatement, 'lines'> | null
  balance?: Pick<NormalizedStatement, 'lines'> | null
  cashflow?: Pick<NormalizedStatement, 'lines'> | null
}): { baseline: ScenarioBaselineInputs; reportedFields: Set<ScenarioBaselineField> } {
  const reportedFields = new Set<ScenarioBaselineField>()
  const currentPrice = input.quote && Number.isFinite(input.quote.latest_price) ? input.quote.latest_price : null
  if (currentPrice !== null) reportedFields.add('currentPrice')

  const revenue = findLineValue(input.income, 'revenue')
  const baseRevenueMillions = revenue !== null ? roundTo(revenue / 1e6, 2) : null
  if (baseRevenueMillions !== null) reportedFields.add('baseRevenueMillions')

  const netIncome = findLineValue(input.income, 'net_income')
  const epsDiluted = findLineValue(input.income, 'eps_diluted')
  const explicitShares =
    findLineValue(input.income, 'diluted_shares') ??
    findLineValue(input.income, 'weighted_avg_diluted_shares')
  let dilutedSharesMillions: number | null = null
  if (explicitShares !== null && explicitShares > 0) {
    dilutedSharesMillions = roundTo(explicitShares / 1e6, 2)
  } else if (netIncome !== null && epsDiluted !== null && epsDiluted > 0 && netIncome > 0) {
    dilutedSharesMillions = roundTo(netIncome / epsDiluted / 1e6, 2)
  }
  if (dilutedSharesMillions !== null) reportedFields.add('dilutedSharesMillions')

  const ocf = findLineValue(input.cashflow, 'operating_cash_flow')
  const capex = findLineValue(input.cashflow, 'capex')
  const baseFcfMillions = ocf !== null && capex !== null ? roundTo((ocf - Math.abs(capex)) / 1e6, 2) : null
  if (baseFcfMillions !== null) reportedFields.add('baseFcfMillions')

  const cash = findLineValue(input.balance, 'cash_and_equivalents')
  const shortInv =
    findLineValue(input.balance, 'short_term_investments') ??
    findLineValue(input.balance, 'marketable_securities_current') ??
    0
  const debtCurrent = findLineValue(input.balance, 'long_term_debt_current') ?? 0
  const debtNoncurrent = findLineValue(input.balance, 'long_term_debt_noncurrent') ?? 0
  const shortBorrowings = findLineValue(input.balance, 'short_term_borrowings') ?? 0
  const commercialPaper = findLineValue(input.balance, 'commercial_paper') ?? 0
  const hasAnyDebt =
    findLineValue(input.balance, 'long_term_debt_current') !== null ||
    findLineValue(input.balance, 'long_term_debt_noncurrent') !== null ||
    findLineValue(input.balance, 'short_term_borrowings') !== null ||
    findLineValue(input.balance, 'commercial_paper') !== null
  const netCashMillions =
    cash !== null || hasAnyDebt
      ? roundTo(((cash ?? 0) + shortInv - (debtCurrent + debtNoncurrent + shortBorrowings + commercialPaper)) / 1e6, 2)
      : null
  if (netCashMillions !== null) reportedFields.add('netCashMillions')

  return {
    baseline: {
      currentPrice,
      dilutedSharesMillions,
      netCashMillions,
      baseRevenueMillions,
      baseFcfMillions,
      ebitdaMarginPct: null,
      currency: input.quote?.currency ?? 'USD',
    },
    reportedFields,
  }
}

export function buildScenarioExportRows(input: {
  subjectLabel: string
  baseline: ScenarioBaselineInputs
  assumptions: ScenarioAssumptionsByCase
  exitMultipleKind: ExitMultipleKind
  result: ScenarioModelResult
}): TableRows {
  const { subjectLabel, baseline, assumptions, exitMultipleKind, result } = input
  const multipleLabel = exitMultipleKind === 'ev_fcf' ? 'EV/FCF' : 'EV/EBITDA'
  const fmtNum = (val: number | null, suffix = '') => (val === null ? '—' : `${val.toFixed(2)}${suffix}`)

  const rows: string[][] = [
    ['Pod Scenario Model', subjectLabel, `Multiple basis: ${multipleLabel}`, `Horizon: ${SCENARIO_HORIZON_YEARS}Y`],
    ['Reported Baseline', 'Price', 'Diluted Shares (M)', 'Net Cash / Debt ($M)', 'Base Revenue ($M)'],
    [
      baseline.currency,
      fmtNum(baseline.currentPrice),
      fmtNum(baseline.dilutedSharesMillions),
      fmtNum(baseline.netCashMillions),
      fmtNum(baseline.baseRevenueMillions),
    ],
    [],
    [ASSUMPTIONS_LABEL, 'Bear', 'Base', 'Bull'],
    ['5Y Revenue CAGR (%)', ...SCENARIO_CASE_ORDER.map(({ key }) => assumptions[key].revenueCagrPct.toFixed(2))],
    ['Year-5 FCF Margin (%)', ...SCENARIO_CASE_ORDER.map(({ key }) => assumptions[key].year5FcfMarginPct.toFixed(2))],
    ['Annual Share Change (%)', ...SCENARIO_CASE_ORDER.map(({ key }) => assumptions[key].annualShareChangePct.toFixed(2))],
    [`Exit Multiple (${multipleLabel})`, ...SCENARIO_CASE_ORDER.map(({ key }) => assumptions[key].exitMultiple.toFixed(2))],
    ['Hurdle Rate (%)', ...SCENARIO_CASE_ORDER.map(({ key }) => assumptions[key].hurdleRatePct.toFixed(2))],
  ]

  if (result.cases) {
    rows.push(
      [],
      ['Scenario Outputs', 'Bear', 'Base', 'Bull'],
      ['Year-5 Revenue ($M)', ...result.ordered.map((c) => c.year5RevenueMillions.toFixed(2))],
      ['Year-5 FCF ($M)', ...result.ordered.map((c) => c.year5FcfMillions.toFixed(2))],
      ['Year-5 Exit Value / Share', ...result.ordered.map((c) => c.exitValuePerShare.toFixed(2))],
      ['Implied Value / Share (PV)', ...result.ordered.map((c) => c.pvValuePerShare.toFixed(2))],
      ['Conditional Price Gap (V-P)/P (%)', ...result.ordered.map((c) => fmtNum(c.conditionalPriceGapPct))],
      ['Implied 5Y IRR (%)', ...result.ordered.map((c) => fmtNum(c.impliedIrrPct))],
      ['Bull/Bear Risk/Reward Skew', result.riskRewardSkew === null ? 'N/A' : result.riskRewardSkew.toFixed(2), result.skewLabel, ''],
    )
  }

  return rows
}
