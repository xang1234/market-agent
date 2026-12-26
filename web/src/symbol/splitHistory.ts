// A listing's stored split history, from the market route `/v1/market/splits`
// (services/market/src/split-history.ts SubjectSplitHistory).

import { defineResource } from '../fetch/resource.ts'

export type RecordedSplit = { execution_date: string; split_from: string; split_to: string; provider_ref: string | null }

export type SplitHistory =
  | { status: 'ok'; listing_id: string; timezone: string; checked_at: string; splits: ReadonlyArray<RecordedSplit> }
  | { status: 'gap'; reason_code: 'split_listing_unresolved' | 'split_history_missing' }

export async function fetchSplitHistory(
  listingId: string,
  init: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
): Promise<SplitHistory> {
  const fetchFn = init.fetchImpl ?? fetch
  const res = await fetchFn(`/v1/market/splits?subject_kind=listing&subject_id=${encodeURIComponent(listingId)}`, { signal: init.signal })
  if (!res.ok) throw new Error(`split history fetch failed: HTTP ${res.status}`)
  return (await res.json()) as SplitHistory
}

export const listingSplitHistory = defineResource({
  freshness: 'filed',
  load: async (listingId: string, signal) => {
    const data = await fetchSplitHistory(listingId, { signal })
    return data.status === 'gap' || data.listing_id === listingId
      ? { kind: 'ready', data }
      : { kind: 'unavailable', reason: 'split history response did not match requested listing' }
  },
})
