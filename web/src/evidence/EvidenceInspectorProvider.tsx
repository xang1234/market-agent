import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'

import { HttpJsonError } from '../http/authFetch.ts'
import { useAuth } from '../shell/useAuth.ts'
import { EvidenceInspectorContext, type EvidenceInspectorContextValue } from './evidenceInspectorContext.ts'
import { fetchEvidenceInspection } from './inspectionClient.ts'
import type { EvidenceInspection, EvidenceInspectionRef } from './inspectionTypes.ts'
import { CLOSED, inspectorStackReducer, type InspectorPage, type InspectorStack } from './inspectorStack.ts'

const EVIDENCE_INSPECTION_UNAVAILABLE_MESSAGE = 'Evidence is not available for this artifact.'
const INSPECTING_ATTRIBUTE = 'data-inspecting'
// A sealed snapshot never changes, so neither does what it shows for a ref.
const MAX_CACHED_INSPECTIONS = 100

// The panel loads with the first inspection, not with every page.
const loadPanel = () => import('./EvidenceInspectorPanel.tsx')

function PanelChunkError({ onClose }: { onClose: () => void }) {
  return (
    <aside
      aria-label="Evidence inspector"
      className="flex h-full flex-col gap-3 border-l border-line bg-surface p-4 text-sm text-fg"
    >
      <p className="font-medium">Couldn't load the evidence panel.</p>
      <p className="text-xs text-fg-soft">Reload the page to pick up the latest version.</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-md border border-line-strong px-3 py-1.5 text-xs font-medium text-fg hover:bg-surface-2"
        >
          Reload page
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-line px-3 py-1.5 text-xs text-fg-soft hover:bg-surface-2"
        >
          Close
        </button>
      </div>
    </aside>
  )
}

const EvidenceInspectorPanel = lazy(() =>
  loadPanel()
    .then((module) => ({ default: module.EvidenceInspectorPanel }))
    .catch(() => ({ default: PanelChunkError })),
)

type Navigation = 'open' | 'push'

type InspectorControls = {
  /** Opens from the page: replaces the stack and remembers the control that opened it. */
  outside: EvidenceInspectorContextValue
  /** Opens from inside the panel: pushes onto the stack. */
  inside: EvidenceInspectorContextValue
  back(to?: number): void
  close(): void
}

const InspectorDockContext = createContext<{ stack: InspectorStack; controls: InspectorControls } | null>(null)

export function EvidenceInspectorProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const [stack, dispatch] = useReducer(inspectorStackReducer, CLOSED)
  const requestSeqRef = useRef(0)
  const originRef = useRef<HTMLElement | null>(null)
  const lastClickedRef = useRef<HTMLElement | null>(null)
  // Loads by request, aborted once no page in the stack waits for them.
  const inflightRef = useRef(new Map<number, AbortController>())
  // Inspections by user, snapshot and ref; insertion order is recency.
  const cacheRef = useRef(new Map<string, EvidenceInspection>())

  useEffect(() => {
    for (const [request, controller] of inflightRef.current) {
      if (stack.some((page) => 'request' in page && page.request === request)) continue
      controller.abort()
      inflightRef.current.delete(request)
    }
  }, [stack])

  // The control under the current click is the opener. document.activeElement
  // is only the fallback: Safari and Firefox on macOS do not focus a clicked
  // button, so focus may still sit in the panel. The click is forgotten once
  // it has been handled.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      lastClickedRef.current = (event.target as Element | null)?.closest?.<HTMLElement>('button, a, [tabindex]') ?? null
      setTimeout(() => {
        lastClickedRef.current = null
      }, 0)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  // Evidence fetched for one user is never left docked for the next.
  const userId = session?.userId ?? null
  useEffect(() => {
    dispatch({ type: 'close' })
    originRef.current?.removeAttribute(INSPECTING_ATTRIBUTE)
    originRef.current = null
    cacheRef.current.clear()
  }, [userId])

  const controls = useMemo<InspectorControls>(() => {
    function releaseOrigin(): HTMLElement | null {
      const origin = originRef.current
      origin?.removeAttribute(INSPECTING_ATTRIBUTE)
      originRef.current = null
      return origin
    }

    function show(navigation: Navigation, page: InspectorPage) {
      // Starts the panel's chunk with the click, alongside the inspection's request.
      void loadPanel().catch(() => {})
      if (navigation === 'open') {
        releaseOrigin()
        const origin = lastClickedRef.current ?? openerElement()
        origin?.setAttribute(INSPECTING_ATTRIBUTE, 'true')
        originRef.current = origin
      }
      dispatch({ type: navigation, page })
    }

    function nextRequest(): number {
      requestSeqRef.current += 1
      return requestSeqRef.current
    }

    function close() {
      dispatch({ type: 'close' })
      const origin = releaseOrigin()
      const target = origin?.isConnected ? origin : document.getElementById('workspace-main')
      target?.focus()
    }

    function openEvidence(navigation: Navigation, { snapshotId, ref, shownAs }: { snapshotId: string; ref: EvidenceInspectionRef; shownAs?: string }) {
      const request = nextRequest()
      if (!session) {
        show(navigation, { kind: 'evidence', request, snapshotId, ref, shownAs, load: { kind: 'error', message: 'Sign in to inspect evidence.' } })
        return
      }
      const key = `${session.userId}:${snapshotId}:${ref.kind}:${ref.id}`
      const cache = cacheRef.current
      const cached = cache.get(key)
      if (cached !== undefined) {
        cache.delete(key)
        cache.set(key, cached)
        show(navigation, { kind: 'evidence', request, snapshotId, ref, shownAs, load: { kind: 'ready', inspection: cached } })
        return
      }
      const controller = new AbortController()
      inflightRef.current.set(request, controller)
      show(navigation, { kind: 'evidence', request, snapshotId, ref, shownAs, load: { kind: 'loading' } })
      fetchEvidenceInspection({ userId: session.userId, snapshotId, ref, signal: controller.signal })
        .then((inspection) => {
          cache.set(key, inspection)
          for (const oldest of cache.keys()) {
            if (cache.size <= MAX_CACHED_INSPECTIONS) break
            cache.delete(oldest)
          }
          dispatch({ type: 'settled', request, settlement: { kind: 'evidence', load: { kind: 'ready', inspection } } })
        })
        .catch((error) => {
          if (controller.signal.aborted) return
          dispatch({
            type: 'settled',
            request,
            settlement: { kind: 'evidence', load: { kind: 'error', message: inspectionErrorMessage(error) } },
          })
        })
        .finally(() => inflightRef.current.delete(request))
    }

    return {
      outside: {
        openInspection: (input) => openEvidence('open', input),
        openBlockInspection: (inspection) => show('open', { kind: 'block', inspection }),
        openFigure: ({ snapshotId, figure }) => show('open', { kind: 'figure', snapshotId, figure }),
        closeInspection: () => close(),
      },
      inside: {
        openInspection: (input) => openEvidence('push', input),
        openBlockInspection: (inspection) => show('push', { kind: 'block', inspection }),
        closeInspection: () => close(),
      },
      back: (to) => dispatch({ type: 'back', to }),
      close: () => close(),
    }
  }, [session])

  const dock = useMemo(() => ({ stack, controls }), [stack, controls])

  return (
    <EvidenceInspectorContext.Provider value={controls.outside}>
      <InspectorDockContext.Provider value={dock}>{children}</InspectorDockContext.Provider>
    </EvidenceInspectorContext.Provider>
  )
}

/**
 * Where the inspector docks: a column beside the main content. While the
 * inspector is open it takes this slot; otherwise `fallback` renders.
 */
export function EvidenceInspectorDock({ fallback = null }: { fallback?: ReactNode }) {
  const dock = useContext(InspectorDockContext)
  if (dock === null || dock.stack.length === 0) return fallback
  const { stack, controls } = dock
  return (
    <Suspense fallback={fallback}>
      <EvidenceInspectorPanel
        stack={stack}
        inspector={controls.inside}
        onBack={controls.back}
        onClose={controls.close}
      />
    </Suspense>
  )
}

function openerElement(): HTMLElement | null {
  const active = document.activeElement as HTMLElement | null
  return active !== null && active !== document.body ? active : null
}

function inspectionErrorMessage(error: unknown): string {
  if (error instanceof HttpJsonError && error.status === 404) return EVIDENCE_INSPECTION_UNAVAILABLE_MESSAGE
  const message = error instanceof Error ? error.message : String(error)
  return message
}
