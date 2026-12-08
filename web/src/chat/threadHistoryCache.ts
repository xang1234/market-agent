import type { ChatMessage } from './messageTypes.ts'

// The messages of the threads a reader opened lately, so coming back to one
// shows it at once while its load revalidates it. In memory only; signing in
// or out forgets it.
const LIMIT = 20

// Insertion order is recency: a touched entry is re-inserted at the end.
const histories = new Map<string, ReadonlyArray<ChatMessage>>()

const keyOf = (userId: string, threadId: string) => `${userId}\u0000${threadId}`

export function cachedThreadHistory(userId: string, threadId: string | null): ReadonlyArray<ChatMessage> | undefined {
  if (!userId || threadId === null) return undefined
  const key = keyOf(userId, threadId)
  const messages = histories.get(key)
  if (messages === undefined) return undefined
  histories.delete(key)
  histories.set(key, messages)
  return messages
}

export function rememberThreadHistory(userId: string, threadId: string, messages: ReadonlyArray<ChatMessage>): void {
  if (!userId) return
  const key = keyOf(userId, threadId)
  if (histories.get(key) === messages) return
  histories.delete(key)
  histories.set(key, messages)
  for (const oldest of histories.keys()) {
    if (histories.size <= LIMIT) break
    histories.delete(oldest)
  }
}

export function forgetThreadHistory(userId: string, threadId: string): void {
  if (!userId) return
  histories.delete(keyOf(userId, threadId))
}

export function forgetThreadHistories(): void {
  histories.clear()
}
