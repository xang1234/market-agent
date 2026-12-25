import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'

import { CopyButton } from '../blocks/CopyButton.tsx'
import { downloadCsv, toTsv } from '../blocks/tableCopy.ts'
import { Card } from './Card.tsx'
import { formatCurrency2 } from './format.ts'
import {
  ASSUMPTIONS_LABEL,
  DEFAULT_SCENARIO_PRESET,
  SCENARIO_CASE_ORDER,
  SCENARIO_PRESETS,
  buildScenarioExportRows,
  computeScenarioModel,
  type ExitMultipleKind,
  type ScenarioAssumptionsByCase,
  type ScenarioBaselineField,
  type ScenarioBaselineInputs,
  type ScenarioCaseAssumptions,
  type ScenarioCaseKey,
  type ScenarioPresetId,
} from './scenarioModelMath.ts'
import { SegmentedToggle } from './SegmentedToggle.tsx'
import { INSET_SURFACE_CLASS } from './surfaceStyles.ts'

type ScenarioModelerCardProps = {
  subjectLabel: string
  initialBaseline: ScenarioBaselineInputs
  reportedFields?: ReadonlySet<ScenarioBaselineField>
}

const EXIT_MULTIPLE_OPTIONS: ReadonlyArray<{ value: ExitMultipleKind; label: string }> = [
  { value: 'ev_fcf', label: 'EV/FCF' },
  { value: 'ev_ebitda', label: 'EV/EBITDA' },
]

const PRESET_LIST = Object.values(SCENARIO_PRESETS)

const ASSUMPTION_ROWS: ReadonlyArray<{
  key: keyof ScenarioCaseAssumptions
  label: string
  step: number
  min: number
  max: number
  suffix: string
}> = [
  { key: 'revenueCagrPct', label: '5Y Revenue CAGR', step: 0.5, min: -40, max: 80, suffix: '%' },
  { key: 'year5FcfMarginPct', label: 'Year-5 FCF Margin', step: 0.5, min: -30, max: 75, suffix: '%' },
  { key: 'annualShareChangePct', label: 'Annual Share Change (+dil / -bb)', step: 0.25, min: -10, max: 15, suffix: '%' },
  { key: 'exitMultiple', label: 'Exit Multiple', step: 0.5, min: 1, max: 100, suffix: '×' },
  { key: 'hurdleRatePct', label: 'Hurdle Rate', step: 0.5, min: 1, max: 40, suffix: '%' },
]

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function clonePreset(id: ScenarioPresetId): ScenarioAssumptionsByCase {
  const src = SCENARIO_PRESETS[id].cases
  return {
    bear: { ...src.bear },
    base: { ...src.base },
    bull: { ...src.bull },
  }
}

function csvFilename(subjectLabel: string): string {
  const slug = subjectLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'symbol'
  return `${slug}-pod-scenario-model.csv`
}

function formatSignedPct(value: number | null): string {
  if (value === null) return '—'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(1)}%`
}

function pctToneClass(value: number | null): string {
  if (value === null || value === 0) return 'text-muted'
  return value > 0 ? 'text-positive' : 'text-negative'
}

export function ScenarioModelerCard({
  subjectLabel,
  initialBaseline,
  reportedFields = new Set<ScenarioBaselineField>(),
}: ScenarioModelerCardProps) {
  const [overrides, setOverrides] = useState<Partial<Record<ScenarioBaselineField, number | null>>>({})
  const [activePreset, setActivePreset] = useState<ScenarioPresetId | null>(DEFAULT_SCENARIO_PRESET)
  const [assumptions, setAssumptions] = useState<ScenarioAssumptionsByCase>(() => clonePreset(DEFAULT_SCENARIO_PRESET))
  const [exitMultipleKind, setExitMultipleKind] = useState<ExitMultipleKind>('ev_fcf')

  const baseline: ScenarioBaselineInputs = useMemo(
    () => ({
      ...initialBaseline,
      currentPrice: 'currentPrice' in overrides ? (overrides.currentPrice ?? null) : initialBaseline.currentPrice,
      dilutedSharesMillions:
        'dilutedSharesMillions' in overrides ? (overrides.dilutedSharesMillions ?? null) : initialBaseline.dilutedSharesMillions,
      netCashMillions: 'netCashMillions' in overrides ? (overrides.netCashMillions ?? null) : initialBaseline.netCashMillions,
      baseRevenueMillions:
        'baseRevenueMillions' in overrides ? (overrides.baseRevenueMillions ?? null) : initialBaseline.baseRevenueMillions,
      baseFcfMillions: 'baseFcfMillions' in overrides ? (overrides.baseFcfMillions ?? null) : initialBaseline.baseFcfMillions,
    }),
    [initialBaseline, overrides],
  )

  const result = useMemo(
    () => computeScenarioModel(baseline, assumptions, exitMultipleKind),
    [baseline, assumptions, exitMultipleKind],
  )

  const exportRows = () =>
    buildScenarioExportRows({ subjectLabel, baseline, assumptions, exitMultipleKind, result })

  function applyPreset(presetId: ScenarioPresetId) {
    setActivePreset(presetId)
    setAssumptions(clonePreset(presetId))
  }

  function updateBaseline(field: ScenarioBaselineField, raw: string) {
    setOverrides((prev) => ({ ...prev, [field]: parseOptionalNumber(raw) }))
  }

  function updateAssumption(caseKey: ScenarioCaseKey, field: keyof ScenarioCaseAssumptions, raw: string) {
    const parsed = parseOptionalNumber(raw)
    if (parsed === null) return
    setActivePreset(null)
    setAssumptions((prev) => ({
      ...prev,
      [caseKey]: { ...prev[caseKey], [field]: parsed },
    }))
  }

  const fieldSource = (field: ScenarioBaselineField): 'Reported' | 'Override' | 'Input' => {
    if (field in overrides) return 'Override'
    return reportedFields.has(field) ? 'Reported' : 'Input'
  }

  const impliedMarketCapMillions =
    baseline.currentPrice !== null && baseline.dilutedSharesMillions !== null
      ? baseline.currentPrice * baseline.dilutedSharesMillions
      : null

  return (
    <Card
      testId="scenario-modeler-card"
      headingId="scenario-modeler-heading"
      heading="Pod Scenario Modeler · 5Y Sensitivity"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedToggle
            options={EXIT_MULTIPLE_OPTIONS}
            value={exitMultipleKind}
            onChange={setExitMultipleKind}
            ariaLabel="Exit multiple basis"
            testIdPrefix="scenario-multiple"
          />
          <CopyButton
            label="Copy TSV"
            what="pod scenario model"
            purpose="for a spreadsheet"
            text={() => toTsv(exportRows())}
          />
          <button
            type="button"
            data-testid="scenario-export-csv"
            onClick={() => downloadCsv(csvFilename(subjectLabel), exportRows())}
            aria-label="Export pod scenario model as CSV"
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted hover:bg-surface-hover hover:text-fg"
          >
            <Download aria-hidden="true" className="h-3 w-3" strokeWidth={1.8} />
            Export CSV
          </button>
        </div>
      }
    >
      {/* Band 1: Reported Baseline Facts (editable overrides) */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Reported Baseline Facts
          </span>
          {impliedMarketCapMillions !== null && (
            <span className="num text-[11px] text-faint">
              Implied Market Cap: {(impliedMarketCapMillions / 1000).toFixed(2)}B {baseline.currency}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 @lg:grid-cols-5">
          <BaselineInput
            id="scenario-baseline-price"
            label={`Price (${baseline.currency})`}
            source={fieldSource('currentPrice')}
            value={baseline.currentPrice}
            step={0.01}
            onChange={(raw) => updateBaseline('currentPrice', raw)}
          />
          <BaselineInput
            id="scenario-baseline-shares"
            label="Diluted Shares (M)"
            source={fieldSource('dilutedSharesMillions')}
            value={baseline.dilutedSharesMillions}
            step={1}
            onChange={(raw) => updateBaseline('dilutedSharesMillions', raw)}
          />
          <BaselineInput
            id="scenario-baseline-netcash"
            label="Net Cash / Debt ($M)"
            source={fieldSource('netCashMillions')}
            value={baseline.netCashMillions}
            step={10}
            onChange={(raw) => updateBaseline('netCashMillions', raw)}
          />
          <BaselineInput
            id="scenario-baseline-revenue"
            label="Base Revenue ($M)"
            source={fieldSource('baseRevenueMillions')}
            value={baseline.baseRevenueMillions}
            step={10}
            onChange={(raw) => updateBaseline('baseRevenueMillions', raw)}
          />
          <BaselineInput
            id="scenario-baseline-fcf"
            label="Base FCF ($M, ref)"
            source={fieldSource('baseFcfMillions')}
            value={baseline.baseFcfMillions}
            step={10}
            onChange={(raw) => updateBaseline('baseFcfMillions', raw)}
          />
        </div>
      </div>

      {/* Band 2: Explicitly labelled User / Analyst Assumptions */}
      <div className={`flex flex-col gap-3 ${INSET_SURFACE_CLASS} p-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded bg-accent-soft px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-accent-ink">
              {ASSUMPTIONS_LABEL}
            </span>
            <span className="text-[11px] text-faint">Interactive · Not reported facts</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {PRESET_LIST.map((preset) => {
              const active = activePreset === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`scenario-preset-${preset.id}`}
                  onClick={() => applyPreset(preset.id)}
                  className={
                    active
                      ? 'rounded border border-accent-border bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-ink'
                      : 'rounded border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-muted hover:text-fg'
                  }
                >
                  {preset.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[460px] text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="py-1.5 pr-3 text-left font-medium">Assumption</th>
                {SCENARIO_CASE_ORDER.map(({ key, label }) => (
                  <th key={key} className="px-2 py-1.5 text-right font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ASSUMPTION_ROWS.map((row) => (
                <tr key={row.key} className="border-b border-line/60 last:border-b-0">
                  <td className="py-1.5 pr-3 text-fg-soft">{row.label}</td>
                  {SCENARIO_CASE_ORDER.map(({ key }) => (
                    <td key={key} className="px-2 py-1 text-right">
                      <div className="inline-flex items-center gap-1">
                        <input
                          type="number"
                          aria-label={`${row.label} ${key}`}
                          data-testid={`scenario-input-${key}-${row.key}`}
                          value={assumptions[key][row.key]}
                          step={row.step}
                          min={row.min}
                          max={row.max}
                          onChange={(event) => updateAssumption(key, row.key, event.currentTarget.value)}
                          className="num w-20 rounded border border-line bg-surface px-1.5 py-0.5 text-right text-xs text-fg outline-none focus:border-accent"
                        />
                        <span className="w-3 text-left text-[10px] text-faint">{row.suffix}</span>
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Band 3: Live 3-Case Outputs + Risk/Reward Skew */}
      {!result.valid ? (
        <p className="text-xs text-muted">
          Enter baseline inputs ({result.missingInputs.join(', ')}) above to compute live Bear / Base / Bull sensitivity, implied 5Y IRR, and Risk/Reward Skew.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-2 @sm:grid-cols-3">
            <div className={`${INSET_SURFACE_CLASS} flex flex-col gap-0.5 p-2.5`}>
              <span className="text-[10.5px] font-medium uppercase tracking-wide text-muted">
                Risk/Reward Skew
              </span>
              <span data-testid="scenario-skew-value" className="num text-base font-semibold text-fg">
                {result.riskRewardSkew === null ? 'N/A' : `${result.riskRewardSkew.toFixed(2)}×`}
              </span>
              <span className="text-[11px] text-faint">{result.skewLabel} · (Bull − P) / (P − Bear)</span>
            </div>
            <div className={`${INSET_SURFACE_CLASS} flex flex-col gap-0.5 p-2.5`}>
              <span className="text-[10.5px] font-medium uppercase tracking-wide text-muted">
                Base Implied Value (PV)
              </span>
              <span className="num text-base font-semibold text-fg">
                {formatCurrency2(result.cases.base.pvValuePerShare, baseline.currency)}
              </span>
              <span className={`num text-[11px] ${pctToneClass(result.cases.base.conditionalPriceGapPct)}`}>
                {formatSignedPct(result.cases.base.conditionalPriceGapPct)} vs spot
              </span>
            </div>
            <div className={`${INSET_SURFACE_CLASS} flex flex-col gap-0.5 p-2.5`}>
              <span className="text-[10.5px] font-medium uppercase tracking-wide text-muted">
                Base Implied 5Y IRR
              </span>
              <span className="num text-base font-semibold text-fg">
                {result.cases.base.impliedIrrPct === null ? '—' : `${result.cases.base.impliedIrrPct.toFixed(2)}%`}
              </span>
              <span className="text-[11px] text-faint">Bisection · hurdle {assumptions.base.hurdleRatePct.toFixed(1)}%</span>
            </div>
          </div>

          <div className="-mx-2 overflow-x-auto px-2">
            <table className="w-full min-w-[460px] text-xs">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-1.5 pr-3 text-left font-medium">Metric</th>
                  {result.ordered.map((c) => (
                    <th key={c.key} className="px-2 py-1.5 text-right font-medium">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-line/60">
                  <td className="py-1.5 pr-3 text-fg-soft">Year-5 Revenue ($M)</td>
                  {result.ordered.map((c) => (
                    <td key={c.key} className="num px-2 py-1.5 text-right text-fg">
                      {c.year5RevenueMillions.toLocaleString('en-US', { maximumFractionDigits: 1 })}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-line/60">
                  <td className="py-1.5 pr-3 text-fg-soft">Year-5 FCF ($M)</td>
                  {result.ordered.map((c) => (
                    <td key={c.key} className="num px-2 py-1.5 text-right text-fg">
                      {c.year5FcfMillions.toLocaleString('en-US', { maximumFractionDigits: 1 })}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-line/60">
                  <td className="py-1.5 pr-3 text-fg-soft">Year-5 Exit Value / Share</td>
                  {result.ordered.map((c) => (
                    <td key={c.key} className="num px-2 py-1.5 text-right text-fg">
                      {formatCurrency2(c.exitValuePerShare, baseline.currency)}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-line/60">
                  <td className="py-1.5 pr-3 text-fg-soft">Implied Value / Share (PV)</td>
                  {result.ordered.map((c) => (
                    <td key={c.key} className="num px-2 py-1.5 text-right font-medium text-fg">
                      {formatCurrency2(c.pvValuePerShare, baseline.currency)}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-line/60">
                  <td className="py-1.5 pr-3 text-fg-soft">Conditional Price Gap (V − P) / P</td>
                  {result.ordered.map((c) => (
                    <td
                      key={c.key}
                      data-testid={`scenario-gap-${c.key}`}
                      className={`num px-2 py-1.5 text-right font-medium ${pctToneClass(c.conditionalPriceGapPct)}`}
                    >
                      {formatSignedPct(c.conditionalPriceGapPct)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 pr-3 text-fg-soft">Implied 5Y IRR</td>
                  {result.ordered.map((c) => (
                    <td key={c.key} className="num px-2 py-1.5 text-right font-medium text-fg">
                      {c.impliedIrrPct === null ? '—' : `${c.impliedIrrPct.toFixed(2)}%`}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-faint">
            Terminal exit-multiple model (EV₅ + baseline net cash); outputs depend on {ASSUMPTIONS_LABEL.toLowerCase()} and do not double-count interim FCF buybacks.
            {result.cases.base.evToFcfNote ? ` ${result.cases.base.evToFcfNote}` : ''}
          </p>
        </div>
      )}
    </Card>
  )
}

function BaselineInput({
  id,
  label,
  source,
  value,
  step,
  onChange,
}: {
  id: string
  label: string
  source: 'Reported' | 'Override' | 'Input'
  value: number | null
  step: number
  onChange: (raw: string) => void
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1">
      <span className="flex items-center justify-between gap-1 text-[10.5px] text-muted">
        <span className="truncate">{label}</span>
        <span className={source === 'Reported' ? 'text-positive' : 'text-faint'}>{source}</span>
      </span>
      <input
        id={id}
        type="number"
        step={step}
        value={value ?? ''}
        placeholder="—"
        onChange={(event) => onChange(event.currentTarget.value)}
        className="num rounded border border-line bg-surface px-2 py-1 text-xs text-fg outline-none focus:border-accent"
      />
    </label>
  )
}
