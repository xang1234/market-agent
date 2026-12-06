// Subject-detail header membership badge. Read-only; the Save-to-watchlist
// button beside it is the action.

import type { SubjectRef } from '../symbol/search'
import { useWatchlist } from './watchlistContext'
import { isSubjectWatchlisted } from './subjectMembership'

export function SubjectMembershipBadges({ subjectRef }: { subjectRef: SubjectRef }) {
  const { members } = useWatchlist()
  if (!isSubjectWatchlisted(subjectRef, members)) return null

  return (
    <div data-testid="subject-membership-badges" className="mt-3 flex items-center gap-2">
      <span
        data-testid="badge-watchlist"
        className="inline-flex items-center rounded-md bg-warning-soft px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-warning"
      >
        Watchlisted
      </span>
    </div>
  )
}
