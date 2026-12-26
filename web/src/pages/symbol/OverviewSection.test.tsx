import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'

import { JSDOM } from 'jsdom'
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'

import type { SubjectDetailOutletContext } from '../../shell/subjectDetailOutletContext.ts'
import type { ResolvedSubject } from '../../symbol/search.ts'
import type { GetSeriesResponse, NormalizedSeriesQuery } from '../../symbol/series.ts'
import { OverviewSection } from './OverviewSection.tsx'
import { resetResourcesForTests } from '../../fetch/resource.ts'
import { Announcer } from '../../ui/Announcer.tsx'
import { ANNOUNCE_DELAY_MS, resetAnnouncerForTests } from '../../ui/announcer.ts'

afterEach(() => {
  resetResourcesForTests()
  resetAnnouncerForTests()
})

const LISTING_ID = '11111111-1111-4111-a111-111111111111'
const SOURCE_ID = '00000000-0000-4000-a000-000000000001'
const DAY_MS = 24 * 60 * 60 * 1000

const LISTING_SUBJECT: ResolvedSubject = {
  subject_ref: { kind: 'listing', id: LISTING_ID },
  display_name: 'Apple Inc.',
  confidence: 1,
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
  for (let attempt = 0; attempt < 10; attempt += 1) {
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

function seriesResponse(query: NormalizedSeriesQuery): GetSeriesResponse {
  return {
    query,
    results: [
      {
        listing: { kind: 'listing', id: LISTING_ID },
        outcome: {
          outcome: 'available',
          data: {
            listing: { kind: 'listing', id: LISTING_ID },
            interval: '1d',
            range: query.range,
            bars: [
              { ts: '2026-04-24T00:00:00.000Z', open: 1, high: 2, low: 1, close: 1.5, volume: 10 },
              { ts: '2026-04-25T00:00:00.000Z', open: 1.5, high: 3, low: 1.5, close: 2, volume: 12 },
            ],
            as_of: '2026-04-26T15:30:00.000Z',
            delay_class: 'delayed_15m',
            currency: 'USD',
            source_id: SOURCE_ID,
            adjustment_basis: 'split_adjusted',
          },
        },
      },
    ],
  }
}

function spanDays(query: NormalizedSeriesQuery): number {
  return Math.round((Date.parse(query.range.end) - Date.parse(query.range.start)) / DAY_MS)
}

test('Overview price card toggles 1M to 6M and back, rendering the cached 1M chart at once', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  const originalFetch = globalThis.fetch
  const seriesQueries: NormalizedSeriesQuery[] = []
  let root: Root | null = null

  try {
    globalThis.fetch = async (input, init) => {
      const url = input.toString()
      if (url === '/v1/market/series') {
        const query = JSON.parse(String(init?.body ?? '{}')) as NormalizedSeriesQuery
        seriesQueries.push(query)
        return new Response(JSON.stringify(seriesResponse(query)), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      // profile / stats / consensus have no issuer context for a listing
      // subject; let them fall through to unavailable.
      return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } })
    }

    const mountedRoot = createRoot(dom.window.document.getElementById('root')!)
    root = mountedRoot
    await act(async () => {
      mountedRoot.render(
        <MemoryRouter initialEntries={['/symbol/listing/overview']}>
          <Routes>
            <Route element={<SubjectOutlet subject={LISTING_SUBJECT} />}>
              <Route path="/symbol/listing/overview" element={<OverviewSection />} />
            </Route>
          </Routes>
        </MemoryRouter>,
      )
    })

    // Default window is 1M (≈30d), preserving the prior fixed view.
    await waitFor(() => {
      assert.equal(seriesQueries.length, 1)
    })
    assert.equal(spanDays(seriesQueries[0]), 30)

    const sixMonth = dom.window.document.querySelector('[data-testid="price-window-6M"]')
    assert.ok(sixMonth, 'expected a 6M toggle option')
    await act(async () => {
      sixMonth.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
    })

    await waitFor(() => {
      assert.deepEqual(seriesQueries.map(spanDays), [30, 180])
    })

    const oneMonth = dom.window.document.querySelector('[data-testid="price-window-1M"]')
    assert.ok(oneMonth, 'expected a 1M toggle option')
    await act(async () => {
      oneMonth.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
    })
    const doc = dom.window.document
    assert.ok(doc.querySelector('[data-testid="overview-hero-chart"]'), 'cached 1M chart renders on return')
    assert.ok(doc.querySelector('[data-testid="scenario-modeler-card"]'), 'pod scenario modeler renders on overview')
    assert.doesNotMatch(doc.body.textContent ?? '', /Loading price history/)

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    assert.deepEqual(seriesQueries.map(spanDays), [30, 180])
  } finally {
    if (root !== null) {
      await act(async () => root?.unmount())
    }
    dom.window.close()
    globalThis.fetch = originalFetch
    restoreGlobals()
  }
})

test('Overview cards that fail together are announced once, joined, and a repeated failure is heard again', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  const originalFetch = globalThis.fetch
  const issuer: ResolvedSubject = { subject_ref: { kind: 'issuer', id: LISTING_ID }, display_name: 'Apple Inc.', confidence: 1 }
  let root: Root | null = null
  try {
    globalThis.fetch = async () => new Response('{}', { status: 503, headers: { 'content-type': 'application/json' } })
    const mountedRoot = createRoot(dom.window.document.getElementById('root')!)
    root = mountedRoot
    await act(async () => {
      mountedRoot.render(
        <>
          <MemoryRouter initialEntries={['/symbol/issuer/overview']}>
            <Routes>
              <Route element={<SubjectOutlet subject={issuer} />}>
                <Route path="/symbol/issuer/overview" element={<OverviewSection />} />
              </Route>
            </Routes>
          </MemoryRouter>
          <Announcer />
        </>,
      )
    })
    const doc = dom.window.document
    const region = doc.querySelector('[data-testid="announcer"] [role="status"]')!
    const heard: string[] = []
    new dom.window.MutationObserver(() => heard.push(region.textContent ?? '')).observe(region, { childList: true, characterData: true, subtree: true })
    const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, ANNOUNCE_DELAY_MS)))

    await waitFor(() => assert.match(doc.body.textContent ?? '', /Couldn't load the price target\./))
    await wait()
    assert.deepEqual(heard, ["Couldn't load the company profile. Couldn't load the analyst consensus. Couldn't load the price target."])

    const retryProfile = [...doc.querySelectorAll('button')].find(
      (button) => doc.getElementById(button.getAttribute('aria-describedby') ?? '')?.textContent === "Couldn't load the company profile.",
    )!
    await act(async () => retryProfile.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })))
    await waitFor(() => assert.match(doc.body.textContent ?? '', /Couldn't load the company profile\./))
    await wait()
    assert.deepEqual(heard.slice(1), ['', "Couldn't load the company profile."])
  } finally {
    if (root !== null) {
      await act(async () => root?.unmount())
    }
    dom.window.close()
    globalThis.fetch = originalFetch
    restoreGlobals()
  }
})

test('Overview starts a new symbol\'s scenario modeler over, never with the last symbol\'s inputs', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
  const restoreGlobals = installDomGlobals(dom.window as unknown as Window)
  const originalFetch = globalThis.fetch
  const subjectOf = (id: string, name: string): ResolvedSubject => ({ subject_ref: { kind: 'issuer', id }, display_name: name, confidence: 1 })
  const nvda = subjectOf('22222222-2222-4222-a222-222222222222', 'NVIDIA Corp.')
  const aapl = subjectOf('33333333-3333-4333-a333-333333333333', 'Apple Inc.')
  let root: Root | null = null
  try {
    globalThis.fetch = async () => new Response('{}', { status: 503, headers: { 'content-type': 'application/json' } })
    const mountedRoot = createRoot(dom.window.document.getElementById('root')!)
    root = mountedRoot
    // The shell keeps one Overview mounted across symbols: only its subject changes.
    const show = (subject: ResolvedSubject) => act(async () => {
      mountedRoot.render(
        <MemoryRouter initialEntries={['/symbol/x/overview']}>
          <Routes>
            <Route element={<SubjectOutlet subject={subject} />}>
              <Route path="/symbol/x/overview" element={<OverviewSection />} />
            </Route>
          </Routes>
        </MemoryRouter>,
      )
    })
    const doc = dom.window.document
    const card = () => doc.querySelector('[data-testid="scenario-modeler-card"]')?.textContent ?? ''
    await show(nvda)
    await waitFor(() => assert.match(card(), /No value is shown until these assumptions are yours/))
    // Picking a preset makes the assumptions the user's (React here sees clicks, not typed input).
    await act(async () => doc.querySelector<HTMLButtonElement>('[data-testid="scenario-preset-base"]')!.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })))
    assert.match(card(), /above to compute your scenario/)

    await show(aapl)
    assert.match(card(), /No value is shown until these assumptions are yours/, "Apple's card does not start from NVIDIA's confirmed assumptions")

    // Two listings of one issuer, as GOOG and GOOGL or an ADR and its home listing, each start over too.
    const listingOf = (id: string, name: string): ResolvedSubject => ({
      subject_ref: { kind: 'listing', id }, display_name: name, confidence: 1,
      context: { issuer: { subject_ref: { kind: 'issuer', id: '44444444-4444-4444-a444-444444444444' }, legal_name: 'Alphabet Inc.' } },
    })
    await show(listingOf('55555555-5555-4555-a555-555555555555', 'GOOG'))
    await act(async () => doc.querySelector<HTMLButtonElement>('[data-testid="scenario-preset-base"]')!.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })))
    assert.match(card(), /above to compute your scenario/)
    await show(listingOf('66666666-6666-4666-a666-666666666666', 'GOOGL'))
    assert.match(card(), /No value is shown until these assumptions are yours/, "GOOGL's card does not start from GOOG's")
  } finally {
    if (root !== null) {
      await act(async () => root?.unmount())
    }
    dom.window.close()
    globalThis.fetch = originalFetch
    restoreGlobals()
  }
})
