// Composer keyboard-event handler — no React component exports.
// Extracted from ChatPage.tsx so that file satisfies react-refresh/only-export-components.

import type React from 'react'

export type ChatResearchMode = 'factual' | 'pod_ic'

const POD_IC_PREFIX = '/ic '
const POD_IC_PREFIX_PATTERN = /^\/ic(?:\s|$)/i

export function detectChatMode(text: string): ChatResearchMode {
  return POD_IC_PREFIX_PATTERN.test(text.trim()) ? 'pod_ic' : 'factual'
}

export function formatOutgoingPrompt(raw: string, mode: ChatResearchMode): string {
  if (mode === 'factual') return raw
  const trimmed = raw.trim()
  if (trimmed === '') return raw
  return POD_IC_PREFIX_PATTERN.test(trimmed) ? trimmed : `${POD_IC_PREFIX}${trimmed}`
}

export function handleComposerKeyDownEvent(event: React.KeyboardEvent<HTMLTextAreaElement>): void {
  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
    event.preventDefault()
    event.currentTarget.form?.requestSubmit()
  }
}
