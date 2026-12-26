import { useMemo, useState, type ReactNode } from 'react'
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
  type ScenarioAssumptionsByCase,
  type ScenarioBaselineField,
  type ScenarioBaselineInputs,
  type ScenarioBaselineSources,
  type ScenarioCaseAssumptions,
  type ScenarioCaseKey,
  type ScenarioCaseResult,
  type ScenarioPresetId,
} from './scenarioModelMath.ts'
import { INSET_SURFACE_CLASS } from './surfaceStyles.ts'

type ScenarioModelerCardProps = {
  subjectLabel: string
  initialBaseline: ScenarioBaselineInputs
  sources: ScenarioBaselineSources
}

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
  { key: 'exitMultiple', label: 'Exit EV/FCF Multiple', step: 0.5, min: 1, max: 100, suffix: '×' },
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
  return `${slug}-scenario-model.csv`
}

function formatSignedPct(value: number | null): string {
  if (value === null) return '—'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(1)}%`
}

export function ScenarioModelerCard({
  subjectLabel,
  initialBaseline,
  sources,
}: ScenarioModelerCardProps) {
  const [overrides, setOverrides] = useState<Partial<Record<ScenarioBaselineField, number | null>>>({})
  const [activePreset, setActivePreset] = useState<ScenarioPresetId | null>(DEFAULT_SCENARIO_PRESET)
  const [assumptions, setAssumptions] = useState<ScenarioAssumptionsByCase>(() => clonePreset(DEFAULT_SCENARIO_PRESET))
  // Presets are starting points, not the user's view: nothing is computed until
  // the user edits an assumption, picks a preset, or confirms the ones shown.
  const [confirmed, setConfirmed] = useState(false)

  const baseline: ScenarioBaselineInputs = useMemo(
    () => ({
      ...initialBaseline,
      currentPrice: 'currentPrice' in overrides ? (overrides.currentPrice ?? null) : initialBaseline.currentPrice,
      dilutedSharesMillions:
        'dilutedSharesMillions' in overrides ? (overrides.dilutedSharesMillions ?? null) : initialBaseline.dilutedSharesMillions,
      netCashMillions: 'netCashMillions' in overrides ? (overrides.netCashMillions ?? null) : initialBaseline.netCashMillions,
      baseRevenueMillions:
        'baseRevenueMillions' in overrides ? (overrides.baseRevenueMillions ?? null) : initialBaseline.baseRevenueMillions,
    }),
    [initialBaseline, overrides],
  )

  const result = useMemo(
    () => (confirmed ? computeScenarioModel(baseline, assumptions) : null),
    [confirmed, baseline, assumptions],
  )

  const exportRows = () =>
    buildScenarioExportRows({ subjectLabel, baseline, sources: currentSources(), assumptions, result })

  function applyPreset(presetId: ScenarioPresetId) {
    setActivePreset(presetId)
    setAssumptions(clonePreset(presetId))
    setConfirmed(true)
  }

  function updateBaseline(field: ScenarioBaselineField, raw: string) {
    setOverrides((prev) => ({ ...prev, [field]: parseOptionalNumber(raw) }))
  }

  function updateAssumption(caseKey: ScenarioCaseKey, field: keyof ScenarioCaseAssumptions, raw: string) {
    const parsed = parseOptionalNumber(raw)
    if (parsed === null) return
    setActivePreset(null)
    setConfirmed(true)
    setAssumptions((prev) => ({
      ...prev,
      [caseKey]: { ...prev[caseKey], [field]: parsed },
    }))
  }

  const fieldSource = (field: ScenarioBaselineField): string => {
    // A value the user cleared is missing again, not theirs.
    if (field in overrides) return overrides[field] === null ? missingSource(field) : 'Your input'
    return sources[field] ?? missingSource(field)
  }

  function currentSources(): ScenarioBaselineSources {
    const out: ScenarioBaselineSources = {}
    for (const field of Object.keys(baseline) as ScenarioBaselineField[]) {
      if (field in overrides || sources[field]) out[field] = fieldSource(field)
    }
    return out
  }

  const impliedMarketCapMillions =
    baseline.currentPrice !== null && baseline.dilutedSharesMillions !== null
      ? baseline.currentPrice * baseline.dilutedSharesMillions
      : null

  return (
    <Card
      testId="scenario-modeler-card"
      headingId="scenario-modeler-heading"
      heading="Your Scenario Modeler · 5Y"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton
            label="Copy TSV"
            what="your scenario model"
            purpose="for a spreadsheet"
            text={() => toTsv(exportRows())}
          />
          <button
            type="button"
            data-testid="scenario-export-csv"
            onClick={() => downloadCsv(csvFilename(subjectLabel), exportRows())}
            aria-label="Export your scenario model as CSV"
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted hover:bg-surface-hover hover:text-fg"
          >
            <Download aria-hidden="true" className="h-3 w-3" strokeWidth={1.8} />
            Export CSV
          </button>
        </div>
      }
    >
      {/* Band 1: baseline, each value labelled with where it came from */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Baseline
          </span>
          {impliedMarketCapMillions !== null && (
            <span className="num text-[11px] text-faint">
              Implied Market Cap: {(impliedMarketCapMillions / 1000).toFixed(2)}B {baseline.currency}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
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
            label={`Net Cash (${baseline.currency} M, debt negative)`}
            source={fieldSource('netCashMillions')}
            value={baseline.netCashMillions}
            step={10}
            onChange={(raw) => updateBaseline('netCashMillions', raw)}
          />
          <BaselineInput
            id="scenario-baseline-revenue"
            label={`Base Revenue (${baseline.currency} M)`}
            source={fieldSource('baseRevenueMillions')}
            value={baseline.baseRevenueMillions}
            step={10}
            onChange={(raw) => updateBaseline('baseRevenueMillions', raw)}
          />
        </div>
      </div>

      {/* Band 2: the user's assumptions */}
      <div className={`flex flex-col gap-3 ${INSET_SURFACE_CLASS} p-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded bg-accent-soft px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-accent-ink">
              {ASSUMPTIONS_LABEL}
            </span>
            <span className="text-[11px] text-faint">Not reported facts · presets are starting points</span>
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

      {/* Band 3: outputs of the user's scenario, shown only once they are the user's */}
      {result === null ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted">
            No value is shown until these assumptions are yours. Edit any assumption, pick a preset, or use the ones shown.
          </p>
          <button
            type="button"
            data-testid="scenario-confirm"
            onClick={() => setConfirmed(true)}
            className="rounded border border-accent-border bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-ink"
          >
            Use these assumptions
          </button>
        </div>
      ) : !result.valid ? (
        <p className="text-xs text-muted">
          Enter {result.missingInputs.join(', ')} above to compute your scenario.
        </p>
      ) : (
        <div data-testid="scenario-outputs" className="flex flex-col gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Your scenario · not a forecast or price target
          </span>
          <div className="grid grid-cols-1 gap-2 @sm:grid-cols-3">
            <OutputTile label="Base case value / share (PV)">
              {formatCurrency2(result.cases.base.pvValuePerShare, baseline.currency)}
            </OutputTile>
            <OutputTile label={`Base case 5Y IRR · hurdle ${assumptions.base.hurdleRatePct.toFixed(1)}%`}>
              {result.cases.base.impliedIrrPct === null ? '—' : `${result.cases.base.impliedIrrPct.toFixed(2)}%`}
            </OutputTile>
            <OutputTile label="(Bull − P) / (P − Bear)">
              <span data-testid="scenario-skew-value">
                {result.riskRewardSkew === null ? '—' : `${result.riskRewardSkew.toFixed(2)}×`}
              </span>
            </OutputTile>
          </div>

          <div className="-mx-2 overflow-x-auto px-2">
            <table className="w-full min-w-[460px] text-xs">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-1.5 pr-3 text-left font-medium">Your scenario</th>
                  {result.ordered.map((c) => (
                    <th key={c.key} className="px-2 py-1.5 text-right font-medium">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {OUTPUT_ROWS.map((row) => (
                  <tr key={row.label} className="border-b border-line/60 last:border-b-0">
                    <td className="py-1.5 pr-3 text-fg-soft">{row.inMillions ? `${row.label} (${baseline.currency} M)` : row.label}</td>
                    {result.ordered.map((c) => (
                      <td
                        key={c.key}
                        data-testid={row.testId ? `${row.testId}-${c.key}` : undefined}
                        className="num px-2 py-1.5 text-right text-fg"
                      >
                        {row.format(c, baseline.currency)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-faint">
            Year-5 FCF × your exit EV/FCF multiple, plus net cash, less shares bought back at today's price, over year-5 shares, discounted at your hurdle rate. Interim FCF is not added.
          </p>
        </div>
      )}
    </Card>
  )
}

const missingSource = (field: ScenarioBaselineField) => (field === 'netCashMillions' ? 'Not certified · enter yours' : 'Enter yours')

const millions = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 1 })

const OUTPUT_ROWS: ReadonlyArray<{
  label: string
  testId?: string
  // An amount in millions of the listing currency, named in its label.
  inMillions?: true
  format: (c: ScenarioCaseResult, currency: string) => string
}> = [
  { label: 'Year-5 Revenue', inMillions: true, format: (c) => millions(c.year5RevenueMillions) },
  { label: 'Year-5 FCF', inMillions: true, format: (c) => millions(c.year5FcfMillions) },
  { label: 'Year-5 Exit Value / Share', format: (c, cur) => formatCurrency2(c.exitValuePerShare, cur) },
  { label: 'Value / Share (PV)', testId: 'scenario-pv', format: (c, cur) => formatCurrency2(c.pvValuePerShare, cur) },
  { label: '(V − P) / P', testId: 'scenario-gap', format: (c) => formatSignedPct(c.conditionalPriceGapPct) },
  { label: '5Y IRR', format: (c) => (c.impliedIrrPct === null ? '—' : `${c.impliedIrrPct.toFixed(2)}%`) },
]

function OutputTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={`${INSET_SURFACE_CLASS} flex flex-col gap-0.5 p-2.5`}>
      <span className="text-[10.5px] font-medium uppercase tracking-wide text-muted">{label}</span>
      <span className="num text-base font-semibold text-fg">{children}</span>
    </div>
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
  source: string
  value: number | null
  step: number
  onChange: (raw: string) => void
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1">
      <span className="flex items-center justify-between gap-1 text-[10.5px] text-muted">
        <span className="truncate">{label}</span>
        <span className="text-faint">{source}</span>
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
