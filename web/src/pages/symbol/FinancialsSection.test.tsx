import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'

import { JSDOM } from 'jsdom'
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'

import type { SubjectDetailOutletContext } from '../../shell/subjectDetailOutletContext.ts'
import type { SegmentFactsEnvelope } from '../../symbol/segments.ts'
import type { ResolvedSubject } from '../../symbol/search.ts'
import type { GetStatementsRequest, GetStatementsResponse, NormalizedStatement } from '../../symbol/statements.ts'
import { FinancialsSection } from './FinancialsSection.tsx'
import { resetResourcesForTests } from '../../fetch/resource.ts'

afterEach(resetResourcesForTests)

const ISSUER_ID = '33333333-3333-4333-a333-333333333333'

const ISSUER_SUBJECT: ResolvedSubject = {
  subject_ref: { kind: 'issuer', id: ISSUER_ID },
  display_name: 'Apple Inc.',
  confidence: 1,
  identity_level: 'issuer',
  display_label: 'Apple Inc.',
  display_labels: {
    primary: 'Apple Inc.',
  },
  normalized_input: `issuer:${ISSUER_ID}`,
  resolution_path: 'direct_ref',
}

function SubjectOutlet({ subject }: { subject: ResolvedSubject }): ReactElement {
  return <Outlet context={{ subject, quote: null } satisfies SubjectDetailOutletContext} />
}

function installDomGlobals(domWindow: Window): () => void {
  const globals = globalThis as unknown as {
    IS_REACT_ACT_ENVIRONMENT?: boolean
    document?: Document
    window?: Window
  }
  const hadActEnv = Object.prototype.hasOwnProperty.call(globals, 'IS_REACT_ACT_ENVIRONMENT')
  const hadDocument = Object.prototype.hasOwnProperty.call(globals, 'document')
  const hadWindow = Object.prototype.hasOwnProperty.call(globals, 'window')
  const previousActEnv = globals.IS_REACT_ACT_ENVIRONMENT
  const previousDocument = globals.document
  const previousWindow = globals.window

  globals.IS_REACT_ACT_ENVIRONMENT = true
  globals.document = domWindow.document
  globals.window = domWindow

  return () => {
    if (hadActEnv) globals.IS_REACT_ACT_ENVIRONMENT = previousActEnv
    else delete globals.IS_REACT_ACT_ENVIRONMENT
    if (hadDocument) globals.document = previousDocument
    else delete globals.document
    if (hadWindow) globals.window = previousWindow
    else delete globals.window
  }
}

async function waitFor(assertion: () => void): Promise<void> {
  let lastError: unknown
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      assertion()
      return
    } catch (err) {
      lastError = err
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
    }
  }
  throw lastError
}

function makeStatement(
  query: GetStatementsRequest,
  period: string,
  lines: NormalizedStatement['lines'],
): NormalizedStatement {
  const [yearStr, fp] = period.split('-')
  return {
    subject: query.subject_ref,
    family: query.statement,
    basis: query.basis,
    period_kind: query.statement === 'balance' ? 'point' : fp === 'FY' ? 'fiscal_y' : 'fiscal_q',
    period_start: query.statement === 'balance' ? null : `${yearStr}-01-01`,
    period_end: `${yearStr}-12-31`,
    fiscal_year: Number(yearStr),
    fiscal_period: fp as NormalizedStatement['fiscal_period'],
    reporting_currency: 'USD',
    as_of: '2026-11-01T00:00:00.000Z',
    reported_at: '2026-11-01T00:00:00.000Z',
    source_id: '00000000-0000-4000-a000-000000000005',
    lines,
  }
}

function unavailableStatementsResponse(query: GetStatementsRequest): GetStatementsResponse {
  return {
    query,
    results: query.periods.map((period) => ({
      period,
      outcome: {
        outcome: 'unavailable',
        reason: 'missing_coverage',
        subject: query.subject_ref,
        source_id: '00000000-0000-4000-a000-000000000005',
        as_of: '2026-11-01T00:00:00.000Z',
        retryable: false,
      },
    })),
  }
}

function segmentsResponse(fiscalYear = 2024): SegmentFactsEnvelope {
  return {
    subject: { kind: 'issuer', id: ISSUER_ID },
    family: 'segment_facts',
    axis: 'business',
    basis: 'as_reported',
    period_kind: 'fiscal_y',
    period_start: `${fiscalYear - 1}-10-01`,
    period_end: `${fiscalYear}-09-28`,
    fiscal_year: fiscalYear,
    fiscal_period: 'FY',
    reporting_currency: 'USD',
    as_of: '2026-11-01T20:30:00.000Z',
    segment_definitions: [],
    facts: [],
    coverage_warnings: [],
  }
}

async function mountFinancials(
  fetchImpl: typeof fetch,
): Promise<{ dom: JSDOM; root: Root; cleanup: () => Promise<void> }> {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  const originalFetch = globalThis.fetch
  globalThis.fetch = fetchImpl
  const root = createRoot(dom.window.document.getElementById('root')!)
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={['/symbol/issuer/financials']}>
        <Routes>
          <Route element={<SubjectOutlet subject={ISSUER_SUBJECT} />}>
            <Route path="/symbol/issuer/financials" element={<FinancialsSection />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )
  })
  return {
    dom,
    root,
    cleanup: async () => {
      await act(async () => root.unmount())
      dom.window.close()
      globalThis.fetch = originalFetch
      restoreGlobals()
    },
  }
}

test('FinancialsSection requests dynamic periods up to current UTC year and switches to quarterly', async () => {
  const currentYear = new Date().getUTCFullYear()
  const statementCalls: GetStatementsRequest[] = []
  const mounted = await mountFinancials(async (input, init) => {
    const url = input.toString()
    if (url === '/v1/fundamentals/statements') {
      const query = JSON.parse(String(init?.body ?? '{}')) as GetStatementsRequest
      statementCalls.push(query)
      return new Response(JSON.stringify(unavailableStatementsResponse(query)), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    if (url === '/v1/fundamentals/segments') {
      return new Response(JSON.stringify({ segments: segmentsResponse(currentYear - 1) }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } })
  })

  try {
    await waitFor(() => {
      assert.equal(statementCalls.length, 1)
    })
    assert.equal(statementCalls[0]?.statement, 'income')
    assert.equal(statementCalls[0]?.periods[0], `${currentYear}-FY`)
    assert.ok(statementCalls[0]!.periods.includes('2024-FY'))

    const quarterlyButton = mounted.dom.window.document.querySelector('[data-testid="period-mode-quarterly"]')
    assert.ok(quarterlyButton)
    await act(async () => {
      quarterlyButton.dispatchEvent(new mounted.dom.window.MouseEvent('click', { bubbles: true }))
    })

    await waitFor(() => {
      assert.ok(
        statementCalls.some(
          // Fiscal quarters run ahead of the calendar (MSFT's Q1 FY2027 ends in Sep 2026), so the window starts a year on.
          (call) => call.periods[0] === `${currentYear + 1}-Q4` && call.periods.includes(`${currentYear}-Q1`),
        ),
      )
    })
  } finally {
    await mounted.cleanup()
  }
})

test('FinancialsSection switches between Income Statement, Balance Sheet, and Cash Flow, rendering extra rows and copying TSV', async () => {
  const statementCalls: GetStatementsRequest[] = []
  const mounted = await mountFinancials(async (input, init) => {
    const url = input.toString()
    if (url === '/v1/fundamentals/statements') {
      const query = JSON.parse(String(init?.body ?? '{}')) as GetStatementsRequest
      statementCalls.push(query)
      const results: GetStatementsResponse['results'] = query.periods.map((period) => {
        if (query.statement === 'income' && (period === '2026-FY' || period === '2025-FY')) {
          return {
            period,
            outcome: {
              outcome: 'available',
              data: makeStatement(query, period, [
                { metric_key: 'revenue', value_num: period === '2026-FY' ? 420_000_000_000 : 400_000_000_000, unit: 'currency', currency: 'USD', scale: 1, coverage_level: 'full' },
              ]),
            },
          }
        }
        if (query.statement === 'balance' && period === '2026-FY') {
          return {
            period,
            outcome: {
              outcome: 'available',
              data: makeStatement(query, period, [
                { metric_key: 'total_assets', value_num: 365_000_000_000, unit: 'currency', currency: 'USD', scale: 1, coverage_level: 'full' },
                { metric_key: 'remaining_performance_obligations', value_num: 12_000_000_000, unit: 'currency', currency: 'USD', scale: 1, coverage_level: 'full' },
              ]),
            },
          }
        }
        if (query.statement === 'cashflow' && period === '2026-FY') {
          return {
            period,
            outcome: {
              outcome: 'available',
              data: makeStatement(query, period, [
                { metric_key: 'operating_cash_flow', value_num: 125_000_000_000, unit: 'currency', currency: 'USD', scale: 1, coverage_level: 'full' },
                { metric_key: 'capex', value_num: 11_000_000_000, unit: 'currency', currency: 'USD', scale: 1, coverage_level: 'full' },
              ]),
            },
          }
        }
        return {
          period,
          outcome: {
            outcome: 'unavailable',
            reason: 'missing_coverage',
            subject: query.subject_ref,
            source_id: '00000000-0000-4000-a000-000000000005',
            as_of: '2026-11-01T00:00:00.000Z',
            retryable: false,
          },
        }
      })
      return new Response(JSON.stringify({ query, results } satisfies GetStatementsResponse), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    if (url === '/v1/fundamentals/segments') {
      return new Response(JSON.stringify({ segments: segmentsResponse(2026) }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } })
  })

  const originalClipboard = navigator.clipboard
  let copiedText = ''
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text: string) => { copiedText = text } },
  })

  try {
    const doc = mounted.dom.window.document
    await waitFor(() => {
      assert.match(doc.body.textContent ?? '', /2026-FY/)
      assert.match(doc.body.textContent ?? '', /2025-FY/)
    })

    // Switch to Balance Sheet
    const balanceBtn = doc.querySelector<HTMLButtonElement>('[data-testid="statement-family-balance"]')
    assert.ok(balanceBtn)
    await act(async () => {
      balanceBtn.dispatchEvent(new mounted.dom.window.MouseEvent('click', { bubbles: true }))
    })
    await waitFor(() => {
      assert.ok(statementCalls.some((c) => c.statement === 'balance'))
      assert.match(doc.body.textContent ?? '', /Total assets/)
      assert.match(doc.body.textContent ?? '', /Remaining performance obligations/)
    })

    // Copy TSV works for the active statement
    const copyBtn = doc.querySelector<HTMLButtonElement>('[aria-label="Copy balance sheet for a spreadsheet"]')
    const csvBtn = doc.querySelector<HTMLButtonElement>('[data-testid="financials-export-csv"]')
    assert.ok(copyBtn)
    assert.ok(csvBtn)
    await act(async () => {
      copyBtn.click()
      await Promise.resolve()
    })
    // Raw numbers with their unit beside them, not display strings ("365.00B") with the currency dropped.
    assert.match(copiedText, /^Line item\tUnit\t2026-FY\b/)
    assert.match(copiedText, /\r\nTotal assets\tUSD\t365000000000\b/)
    assert.match(copiedText, /\r\nRemaining performance obligations\tUSD\t12000000000\b/)
    assert.doesNotMatch(copiedText, /365\.0+B/)

    // Switch to Cash Flow
    const cashflowBtn = doc.querySelector<HTMLButtonElement>('[data-testid="statement-family-cashflow"]')
    assert.ok(cashflowBtn)
    await act(async () => {
      cashflowBtn.dispatchEvent(new mounted.dom.window.MouseEvent('click', { bubbles: true }))
    })
    await waitFor(() => {
      assert.ok(statementCalls.some((c) => c.statement === 'cashflow'))
      assert.match(doc.body.textContent ?? '', /Operating cash flow/)
      assert.match(doc.body.textContent ?? '', /Capital expenditures/)
    })
  } finally {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard,
    })
    await mounted.cleanup()
  }
})
