import { useCallback, useEffect, useRef, useState } from 'react'

import { FactReviewQueue, type FactReviewQueueAction, type FactReviewQueueItem, type FactReviewQueueRejectAction } from '../review/FactReviewQueue.tsx'
import {
  approveFactReview,
  editFactReviewCandidate,
  fetchFactReviewQueue,
  rejectFactReview,
} from '../review/factReviewClient.ts'
import { severityForItem } from '../review/severity.ts'
import { useAuth } from '../shell/useAuth.ts'
import { PageHeader } from '../ui/PageHeader.tsx'
import { PAGE_CLASS, PAGE_PANEL_CLASS, PANEL_TITLE_CLASS } from '../ui/pageStyles.ts'
import { runLimited } from '../review/runLimited.ts'

// Approvals in flight at once during Approve all low.
const BULK_APPROVE_CONCURRENCY = 4

type ReviewLoadState =
  | { kind: 'loading' }
  | { kind: 'unauthenticated' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; items: ReadonlyArray<FactReviewQueueItem> }

export function ReviewPage() {
  const { session } = useAuth()
  const reviewerId = session?.userId ?? null
  const [state, setState] = useState<ReviewLoadState>({ kind: 'loading' })
  // Transient feedback for bulk actions (which don't go through the queue's
  // per-item error channel). Cleared on the next successful bulk run.
  const [notice, setNotice] = useState<string | null>(null)
  const refreshTokenRef = useRef(0)
  // Re-entry guard: a second click while a bulk approve is mid-flight would run
  // a concurrent loop over the same item snapshot (double-approving).
  const bulkInFlightRef = useRef(false)

  const refresh = useCallback(async () => {
    const token = refreshTokenRef.current + 1
    refreshTokenRef.current = token
    if (reviewerId === null) return
    try {
      const nextState = await fetchReviewLoadState(reviewerId)
      if (token !== refreshTokenRef.current) return
      setState(nextState)
    } catch (error) {
      if (token !== refreshTokenRef.current) return
      setState({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
    }
  }, [reviewerId])

  useEffect(() => {
    if (reviewerId === null) {
      refreshTokenRef.current += 1
      return
    }
    const token = refreshTokenRef.current + 1
    refreshTokenRef.current = token
    fetchReviewLoadState(reviewerId)
      .then((nextState) => {
        if (token === refreshTokenRef.current) setState(nextState)
      })
      .catch((error: unknown) => {
        if (token === refreshTokenRef.current) {
          setState({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
        }
      })
    return () => {
      refreshTokenRef.current += 1
    }
  }, [reviewerId])

  // A successful per-item action supersedes any lingering bulk-action notice,
  // so each clears it before refreshing. (Clearing in `refresh` itself would
  // race approveAllLow's own finally-refresh and swallow its error banner.)
  const approve = useCallback(
    async (action: FactReviewQueueAction) => {
      if (reviewerId === null) return
      await approveFactReview(reviewerId, action)
      setNotice(null)
      await refresh()
    },
    [refresh, reviewerId],
  )
  const edit = useCallback(
    async (action: FactReviewQueueAction) => {
      if (reviewerId === null) return
      await editFactReviewCandidate(reviewerId, action)
      setNotice(null)
      await refresh()
    },
    [refresh, reviewerId],
  )
  const reject = useCallback(
    async (action: FactReviewQueueRejectAction) => {
      if (reviewerId === null) return
      await rejectFactReview(reviewerId, action)
      setNotice(null)
      await refresh()
    },
    [refresh, reviewerId],
  )

  // Bulk-approve every low-severity candidate as-is, a few at a time, then
  // refresh once. Done in the page so the batch survives to completion against
  // a stable owner. A failure starts no more approvals and surfaces a notice; the finally-refresh reconciles with the server
  // so the queue reflects whatever did get approved rather than a stale view.
  const approveAllLow = useCallback(async () => {
    if (reviewerId === null || state.kind !== 'ready') return
    if (bulkInFlightRef.current) return
    bulkInFlightRef.current = true
    const lows = state.items.filter((item) => severityForItem(item) === 'low')
    try {
      await runLimited(lows, BULK_APPROVE_CONCURRENCY, (item) => approveFactReview(reviewerId, {
        review_id: item.review_id,
        candidate: item.candidate,
        notes: null,
      }))
      setNotice(null)
    } catch (error) {
      setNotice(`Bulk approve stopped: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      await refresh()
      bulkInFlightRef.current = false
    }
  }, [refresh, reviewerId, state])

  const visibleState: ReviewLoadState = reviewerId === null ? { kind: 'unauthenticated' } : state

  // No right rail: the old "Queue health" rail restated the queue summary
  // header verbatim. The charts-first summary now lives in the queue itself and
  // the editor takes the full width.
  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        title="Review"
        description="Approve, correct, or dismiss candidate facts that are waiting for a human decision."
      />
      {visibleState.kind === 'loading' ? (
        <ReviewStatus title="Loading reviewer queue" message="Fetching candidate facts." />
      ) : visibleState.kind === 'unauthenticated' ? (
        <ReviewStatus title="Reviewer sign-in required" message="Sign in to review candidate facts." />
      ) : visibleState.kind === 'error' ? (
        <ReviewStatus title="Review queue unavailable" message={visibleState.message} tone="error" />
      ) : (
        <>
          {notice ? (
            <p role="status" className="text-sm text-negative">
              {notice}
            </p>
          ) : null}
          <FactReviewQueue
            items={visibleState.items}
            onApprove={approve}
            onEdit={edit}
            onReject={reject}
            onApproveAllLow={approveAllLow}
          />
        </>
      )}
    </div>
  )
}

async function fetchReviewLoadState(reviewerId: string): Promise<ReviewLoadState> {
  const items = await fetchFactReviewQueue({ reviewerId })
  return { kind: 'ready', items }
}

function ReviewStatus({
  title,
  message,
  tone = 'neutral',
}: {
  title: string
  message: string
  tone?: 'neutral' | 'error'
}) {
  const messageClass =
    tone === 'error' ? 'text-negative' : 'text-muted'
  return (
    <section className={PAGE_PANEL_CLASS}>
      <h2 className={PANEL_TITLE_CLASS}>{title}</h2>
      <p className={`mt-2 text-sm ${messageClass}`}>{message}</p>
    </section>
  )
}
