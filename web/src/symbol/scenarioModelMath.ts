// Pure math and preset definitions for the interactive Scenario Modeler.
// Every assumption, and every output computed from them, is the user's scenario,
// kept separate from the reported facts it starts from (ADR 0005).

import type { TableRows } from '../blocks/tableCopy.ts'
import type { QuoteSnapshot } from './quote.ts'
import type { SplitHistory } from './splitHistory.ts'
import { findLineValue, type NormalizedStatement } from './statements.ts'

export type ScenarioCaseKey = 'bear' | 'base' | 'bull'
export type ScenarioPresetId = 'conservative' | 'base' | 'compounder' | 'short_derate'

export const SCENARIO_HORIZON_YEARS = 5
export const ASSUMPTIONS_LABEL = 'Your Assumptions'

export type ScenarioBaselineField = 'currentPrice' | 'dilutedSharesMillions' | 'netCashMillions' | 'baseRevenueMillions'

export type ScenarioBaselineInputs = {
  currentPrice: number | null
  dilutedSharesMillions: number | null
  netCashMillions: number | null
  baseRevenueMillions: number | null
  currency: string
}

// Where a prefilled baseline value came from, shown beside it. A field with no
// source was not prefilled and is the user's to enter.
export type ScenarioBaselineSources = Partial<Record<ScenarioBaselineField, string>>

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
  impliedIrrPct: number | null
}

export type ScenarioModelResult =
  | {
      valid: true
      missingInputs: readonly []
      cases: Record<ScenarioCaseKey, ScenarioCaseResult>
      ordered: ReadonlyArray<ScenarioCaseResult>
      riskRewardSkew: number | null
    }
  | {
      valid: false
      missingInputs: ReadonlyArray<string>
      cases: null
      ordered: readonly []
      riskRewardSkew: null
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

export function computeScenarioModel(
  baseline: ScenarioBaselineInputs,
  assumptions: ScenarioAssumptionsByCase,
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
  // ponytail: no certified net cash reaches the web, so a blank never reads as zero debt.
  if (baseline.netCashMillions === null || !Number.isFinite(baseline.netCashMillions)) {
    missingInputs.push('Net cash')
  }
  if (
    baseline.baseRevenueMillions === null ||
    !Number.isFinite(baseline.baseRevenueMillions) ||
    baseline.baseRevenueMillions <= 0
  ) {
    missingInputs.push('Base revenue')
  }

  // EV/FCF prices only a positive year-5 FCF: a case with none, or no positive multiple, has no exit value.
  // A growth, share change or hurdle rate at -100% or below zeroes or flips its compounding factor.
  // The inputs' bounds stop neither a typed value.
  for (const { key, label } of SCENARIO_CASE_ORDER) {
    const a = assumptions[key]
    if (!(a.revenueCagrPct > -100)) missingInputs.push(`a revenue CAGR above -100% (${label})`)
    if (!(a.year5FcfMarginPct > 0)) missingInputs.push(`a positive Year-5 FCF margin (${label})`)
    if (!(a.exitMultiple > 0)) missingInputs.push(`a positive exit multiple (${label})`)
    if (!(a.annualShareChangePct > -100)) missingInputs.push(`an annual share change above -100% (${label})`)
    if (!(a.hurdleRatePct > -100)) missingInputs.push(`a hurdle rate above -100% (${label})`)
  }

  if (missingInputs.length > 0) {
    return {
      valid: false,
      missingInputs,
      cases: null,
      ordered: [],
      riskRewardSkew: null,
    }
  }

  const price = baseline.currentPrice!
  const shares0 = baseline.dilutedSharesMillions!
  const netCash = baseline.netCashMillions!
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

    const year5Ev = year5Fcf * a.exitMultiple
    // A buyback is paid for: the shares it retires cost today's price, out of year-5 equity. Dilution raises no cash.
    // ponytail: priced at today's price, not each year's; a per-year path is the upgrade if buyback-heavy cases matter.
    const buybackCost = Math.max(0, shares0 - year5Shares) * price
    const year5EquityValue = year5Ev + netCash - buybackCost
    const exitValuePerShare = year5EquityValue / year5Shares
    const pvValuePerShare = discountFactor > 0 ? exitValuePerShare / discountFactor : exitValuePerShare

    const conditionalPriceGapPct = roundTo(((pvValuePerShare - price) / price) * 100, 2)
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
      impliedIrrPct,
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
  }
}

// Prefills only what the app has as a fact: the quote's price, and revenue and
// diluted shares from one fiscal year's income statement. Net cash is left for
// the user, because no certified net cash reaches the web. Shares are restated
// to the quote's split basis, and left for the user whenever that cannot be
// done: the split history is loading, failed or a gap.
export function extractScenarioBaseline(input: {
  quote: Pick<QuoteSnapshot, 'latest_price' | 'currency' | 'as_of' | 'served_at'> | null
  income: Pick<NormalizedStatement, 'lines' | 'fiscal_year' | 'reporting_currency' | 'reported_at'> | null
  // Null while it loads or when it failed.
  splits: SplitHistory | null
}): { baseline: ScenarioBaselineInputs; sources: ScenarioBaselineSources } {
  const sources: ScenarioBaselineSources = {}
  const currency = input.quote?.currency ?? 'USD'
  const currentPrice = input.quote && Number.isFinite(input.quote.latest_price) ? input.quote.latest_price : null
  if (currentPrice !== null) sources.currentPrice = 'Quote'

  // Revenue in another currency than the price would mix units in the model.
  const income = input.income && input.income.reporting_currency === currency ? input.income : null
  const fyLabel = income ? `Reported FY${income.fiscal_year}` : ''

  const revenue = findLineValue(income, 'revenue')
  const baseRevenueMillions = revenue !== null && revenue > 0 ? revenue / 1e6 : null
  if (baseRevenueMillions !== null) sources.baseRevenueMillions = fyLabel

  const shares = findLineValue(income, 'weighted_average_diluted_shares')
  const factor = shares !== null && shares > 0 && income && input.quote ? splitFactorSinceFiling(income.reported_at, input.quote, input.splits) : null
  const dilutedSharesMillions = shares !== null && factor !== null ? (shares * factor.value) / 1e6 : null
  if (factor !== null) sources.dilutedSharesMillions = factor.applied ? `${fyLabel}, split-adjusted` : fyLabel

  return {
    baseline: { currentPrice, dilutedSharesMillions, netCashMillions: null, baseRevenueMillions, currency },
    sources,
  }
}

// A filing states its figures on the basis of every split executed by its
// filing date, so a share count moves by the splits after that date and on or
// before the quote's, each dated in the listing's time zone
// (services/financial-core/src/split-adjustment.ts). The period end is not the
// boundary: WMT's 3-for-1 of 2024-02-23 came after its fiscal year ended on
// 2024-01-31, and its 10-K, filed in March, already counts post-split shares.
// The price's basis is fixed by when it was fetched, at latest the day the
// quote was served, which can be after its date: Polygon's bar fallback serves
// a split-adjusted close and can date it to the session before (#983). So null
// when the history was checked before the quote was served, as a split by then
// may be absent from it, and null when a split executed after the quote's date
// and by the day it was served, as the price may be on either basis.
function splitFactorSinceFiling(
  reportedAt: string | null,
  quote: Pick<QuoteSnapshot, 'as_of' | 'served_at'>,
  history: SplitHistory | null,
): { value: number; applied: boolean } | null {
  if (reportedAt === null || history === null || history.status !== 'ok') return null
  const reference = listingDate(quote.as_of, history.timezone)
  // reported_at is the filing date at midnight UTC, not an instant to re-date.
  const filedOn = reportedAt.slice(0, 10)
  if (reference === null || filedOn > reference) return null
  const servedOn = listingDate(quote.served_at, history.timezone)
  const checkedOn = listingDate(history.checked_at, history.timezone)
  if (servedOn === null || checkedOn === null || checkedOn < reference || checkedOn < servedOn) return null
  if (history.splits.some((split) => split.execution_date > reference && split.execution_date <= servedOn)) return null
  let value = 1
  let applied = false
  for (const split of history.splits) {
    if (split.execution_date <= filedOn || split.execution_date > reference) continue
    const ratio = Number(split.split_to) / Number(split.split_from)
    if (!Number.isFinite(ratio) || ratio <= 0) return null
    value *= ratio
    applied = true
  }
  return { value, applied }
}

function listingDate(instant: string, timeZone: string): string | null {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instant))
  } catch (error) {
    // An unknown zone or an unparseable instant: the date cannot be told.
    if (error instanceof RangeError) return null
    throw error
  }
}

export function buildScenarioExportRows(input: {
  subjectLabel: string
  baseline: ScenarioBaselineInputs
  sources: ScenarioBaselineSources
  assumptions: ScenarioAssumptionsByCase
  result: ScenarioModelResult | null
}): TableRows {
  const { subjectLabel, baseline, sources, assumptions, result } = input
  const sourceOf = (field: ScenarioBaselineField) => sources[field] ?? 'User input'
  const fmtNum = (val: number | null, suffix = '') => (val === null ? '—' : `${val.toFixed(2)}${suffix}`)

  const rows: string[][] = [
    ['Your Scenario Model', subjectLabel, 'Multiple basis: EV/FCF', `Horizon: ${SCENARIO_HORIZON_YEARS}Y`],
    ['Baseline', 'Price', 'Diluted Shares (M)', `Net Cash (${baseline.currency} M)`, `Base Revenue (${baseline.currency} M)`],
    [
      baseline.currency,
      fmtNum(baseline.currentPrice),
      fmtNum(baseline.dilutedSharesMillions),
      fmtNum(baseline.netCashMillions),
      fmtNum(baseline.baseRevenueMillions),
    ],
    [
      'Source',
      sourceOf('currentPrice'),
      sourceOf('dilutedSharesMillions'),
      sourceOf('netCashMillions'),
      sourceOf('baseRevenueMillions'),
    ],
    [],
    [ASSUMPTIONS_LABEL, 'Bear', 'Base', 'Bull'],
    ['5Y Revenue CAGR (%)', ...SCENARIO_CASE_ORDER.map(({ key }) => assumptions[key].revenueCagrPct.toFixed(2))],
    ['Year-5 FCF Margin (%)', ...SCENARIO_CASE_ORDER.map(({ key }) => assumptions[key].year5FcfMarginPct.toFixed(2))],
    ['Annual Share Change (%)', ...SCENARIO_CASE_ORDER.map(({ key }) => assumptions[key].annualShareChangePct.toFixed(2))],
    ['Exit Multiple (EV/FCF)', ...SCENARIO_CASE_ORDER.map(({ key }) => assumptions[key].exitMultiple.toFixed(2))],
    ['Hurdle Rate (%)', ...SCENARIO_CASE_ORDER.map(({ key }) => assumptions[key].hurdleRatePct.toFixed(2))],
  ]

  if (result?.cases) {
    rows.push(
      [],
      ['Your Scenario Outputs', 'Bear', 'Base', 'Bull'],
      [`Year-5 Revenue (${baseline.currency} M)`, ...result.ordered.map((c) => c.year5RevenueMillions.toFixed(2))],
      [`Year-5 FCF (${baseline.currency} M)`, ...result.ordered.map((c) => c.year5FcfMillions.toFixed(2))],
      ['Year-5 Exit Value / Share', ...result.ordered.map((c) => c.exitValuePerShare.toFixed(2))],
      ['Implied Value / Share (PV)', ...result.ordered.map((c) => c.pvValuePerShare.toFixed(2))],
      ['Conditional Price Gap (V-P)/P (%)', ...result.ordered.map((c) => fmtNum(c.conditionalPriceGapPct))],
      ['Implied 5Y IRR (%)', ...result.ordered.map((c) => fmtNum(c.impliedIrrPct))],
      ['(Bull − P) / (P − Bear)', fmtNum(result.riskRewardSkew), '', ''],
    )
  }

  return rows
}
