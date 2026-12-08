// An unsent question per user and thread, kept across thread switches and reloads.
// Storage can be unavailable (private mode, quota); the draft then lives only in memory.
const PREFIX = 'chat-draft:'
const key = (scope: string) => `${PREFIX}${scope}`
// Typing saves after this pause, not on every keystroke.
export const DRAFT_SAVE_DELAY_MS = 250

// The one write still waiting: the composer edits one scope at a time.
let pending: { scope: string; text: string; timer: ReturnType<typeof setTimeout> } | null = null
let listening: Window | null = null

// Saves soon. Every read, move and flush sees it first, and leaving the page saves it now.
export function writeDraftSoon(scope: string, text: string): void {
  if (pending !== null && pending.scope !== scope) flushDrafts()
  if (pending !== null) clearTimeout(pending.timer)
  pending = { scope, text, timer: setTimeout(flushDrafts, DRAFT_SAVE_DELAY_MS) }
  if (typeof window !== 'undefined' && listening !== window) {
    listening = window
    window.addEventListener('pagehide', flushDrafts)
  }
}

export function flushDrafts(): void {
  if (pending === null) return
  const { scope, text, timer } = pending
  pending = null
  clearTimeout(timer)
  writeDraft(scope, text)
}

export function readDraft(scope: string): string {
  flushDrafts()
  try {
    return window.localStorage.getItem(key(scope)) ?? ''
  } catch {
    return ''
  }
}

export function writeDraft(scope: string, text: string): void {
  // This write is newer than any still waiting for the same draft.
  if (pending?.scope === scope) {
    clearTimeout(pending.timer)
    pending = null
  }
  try {
    if (text === '') window.localStorage.removeItem(key(scope))
    else window.localStorage.setItem(key(scope), text)
  } catch {
    // Unstorable: the draft stays in the composer until it unmounts.
  }
}

export function moveDraft(fromScope: string, toScope: string): void {
  writeDraft(toScope, readDraft(fromScope))
  writeDraft(fromScope, '')
}

// Signing out leaves no question text behind on a shared machine.
export function forgetDrafts(): void {
  if (pending !== null) clearTimeout(pending.timer)
  pending = null
  try {
    const keys = Array.from({ length: window.localStorage.length }, (_, index) => window.localStorage.key(index))
    for (const stored of keys) if (stored?.startsWith(PREFIX)) window.localStorage.removeItem(stored)
  } catch {
    // Unstorable: nothing was kept.
  }
}
