import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'

import { JSDOM } from 'jsdom'
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'

import { resetResourcesForTests } from '../../fetch/resource.ts'
import type { SubjectDetailOutletContext } from '../../shell/subjectDetailOutletContext.ts'
import type { InsiderHoldersEnvelope, InstitutionalHoldersEnvelope } from '../../symbol/holders.ts'
import type { IssuerNewsItem } from '../../symbol/issuerNews.ts'
import type { ResolvedSubject } from '../../symbol/search.ts'
import { SignalsSection } from './SignalsSection.tsx'

afterEach(resetResourcesForTests)

const ISSUER_ID = '33333333-3333-4333-a333-333333333333'

const ISSUER_SUBJECT: ResolvedSubject = {
  subject_ref: { kind: 'issuer', id: ISSUER_ID },
  display_name: 'Apple Inc.',
  confidence: 1,
  identity_level: 'issuer',
  display_label: 'Apple Inc.',
  display_labels: { primary: 'Apple Inc.' },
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

async function mountSignals(
  fetchImpl: typeof fetch,
  demoMode?: boolean,
): Promise<{ dom: JSDOM; root: Root; cleanup: () => Promise<void> }> {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  const originalFetch = globalThis.fetch
  globalThis.fetch = fetchImpl
  const root = createRoot(dom.window.document.getElementById('root')!)
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={['/symbol/issuer/signals']}>
        <Routes>
          <Route element={<SubjectOutlet subject={ISSUER_SUBJECT} />}>
            <Route path="/symbol/issuer/signals" element={<SignalsSection demoMode={demoMode} />} />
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

test('SignalsSection renders live news, insider, and institutional signals without the 2024 fixture in live mode', async () => {
  const newsItems: IssuerNewsItem[] = [
    {
      document_id: 'doc-1',
      kind: 'filing',
      title: 'Form 8-K: Q4 FY26 earnings release',
      published_at: '2026-10-30T20:00:00.000Z',
      provider: 'sec-edgar',
      provider_doc_id: '0001',
    },
  ]
  const insiderEnvelope: InsiderHoldersEnvelope = {
    subject: { kind: 'issuer', id: ISSUER_ID },
    family: 'holders',
    kind: 'insider',
    currency: 'USD',
    as_of: '2026-11-01T00:00:00.000Z',
    source_id: '00000000-0000-4000-a000-000000000005',
    provider: 'sec',
    holders: [
      {
        insider_name: 'Jane Doe',
        insider_role: 'CFO',
        transaction_date: '2026-10-15',
        transaction_type: 'sell',
        shares: 10_000,
        price: 225.5,
        value: 2_255_000,
      },
    ],
  }
  const institutionalEnvelope: InstitutionalHoldersEnvelope = {
    subject: { kind: 'issuer', id: ISSUER_ID },
    family: 'holders',
    kind: 'institutional',
    currency: 'USD',
    as_of: '2026-11-01T00:00:00.000Z',
    source_id: '00000000-0000-4000-a000-000000000005',
    provider: 'yfinance',
    holders: [
      {
        holder_name: 'Vanguard Group',
        shares_held: 1_200_000_000,
        market_value: 270_000_000_000,
        percent_of_shares_outstanding: 8.1,
        shares_change: 5_000_000,
        filing_date: '2026-08-14',
      },
    ],
  }

  const mounted = await mountSignals(async (input) => {
    const url = input.toString()
    if (url.startsWith('/v1/evidence/issuer-news')) {
      return new Response(JSON.stringify({ items: newsItems }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (url.includes('kind=insider')) {
      return new Response(JSON.stringify({ holders: insiderEnvelope }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (url.includes('kind=institutional')) {
      return new Response(JSON.stringify({ holders: institutionalEnvelope }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return new Response('{}', { status: 404 })
  }, false)

  try {
    const doc = mounted.dom.window.document
    await waitFor(() => {
      assert.match(doc.body.textContent ?? '', /Form 8-K: Q4 FY26 earnings release/)
      assert.match(doc.body.textContent ?? '', /Jane Doe/)
      assert.match(doc.body.textContent ?? '', /Vanguard Group/)
    })
    // Each heading names the source its envelope came from, not 13F unconditionally.
    assert.equal(doc.getElementById('signals-institutional-positioning-heading')?.textContent, 'Institutional positioning (yfinance)')
    assert.equal(doc.getElementById('signals-insider-activity-heading')?.textContent, 'Recent insider activity (Form 4)')
    assert.equal(doc.querySelector('[data-testid="signals-provenance-note"]'), null)
    assert.doesNotMatch(doc.body.textContent ?? '', /2024-11-01/)
  } finally {
    await mounted.cleanup()
  }
})

test('SignalsSection renders honest empty states when no live signals are on file', async () => {
  const mounted = await mountSignals(async (input) => {
    const url = input.toString()
    if (url.startsWith('/v1/evidence/issuer-news')) {
      return new Response(JSON.stringify({ items: [] }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (url.includes('kind=insider')) {
      return new Response(
        JSON.stringify({
          holders: {
            subject: { kind: 'issuer', id: ISSUER_ID },
            family: 'holders',
            kind: 'insider',
            currency: 'USD',
            as_of: '2026-11-01T00:00:00.000Z',
            source_id: '00000000-0000-4000-a000-000000000005',
            provider: 'sec',
            holders: [],
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    }
    if (url.includes('kind=institutional')) {
      return new Response(
        JSON.stringify({
          holders: {
            subject: { kind: 'issuer', id: ISSUER_ID },
            family: 'holders',
            kind: 'institutional',
            currency: 'USD',
            as_of: '2026-11-01T00:00:00.000Z',
            source_id: '00000000-0000-4000-a000-000000000005',
            provider: 'sec',
            holders: [],
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    }
    return new Response('{}', { status: 404 })
  }, false)

  try {
    const doc = mounted.dom.window.document
    await waitFor(() => {
      assert.ok(doc.querySelector('[data-testid="signals-documents-empty"]'))
      assert.ok(doc.querySelector('[data-testid="signals-insider-empty"]'))
      assert.ok(doc.querySelector('[data-testid="signals-institutional-empty"]'))
    })
    assert.equal(doc.getElementById('signals-institutional-positioning-heading')?.textContent, 'Institutional positioning (13F)')
  } finally {
    await mounted.cleanup()
  }
})

test('SignalsSection keeps static dev fixture when demoMode is true', async () => {
  const mounted = await mountSignals(async () => new Response('{}', { status: 404 }), true)
  try {
    const doc = mounted.dom.window.document
    assert.ok(doc.querySelector('[data-testid="signals-sentiment-trend"]'))
    assert.ok(doc.querySelector('[data-testid="signals-claim-clusters"]'))
    assert.ok(doc.querySelector('[data-testid="signals-provenance-note"]'))
    assert.match(doc.body.textContent ?? '', /2024-11-01/)
  } finally {
    await mounted.cleanup()
  }
})
