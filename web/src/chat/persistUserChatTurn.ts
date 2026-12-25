import { authenticatedJson } from '../http/authFetch.ts'
import type { ChatResearchMode } from './composer.ts'
import type { ChatMessage } from './messageTypes.ts'

export async function persistUserChatTurn(input: {
  threadId: string
  userId: string
  content: string
  mode?: ChatResearchMode
}): Promise<ChatMessage> {
  const payload = input.mode === 'pod_ic'
    ? { content: input.content, mode: 'pod_ic' as const }
    : { content: input.content }
  const body = await authenticatedJson<{ message?: ChatMessage }>(`/v1/chat/threads/${encodeURIComponent(input.threadId)}/messages`, {
    userId: input.userId,
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  if (!body.message) throw new Error('message missing from response')
  return body.message
}
