import { authenticatedJson } from '../http/authFetch.ts'
import { turnRequest } from './composer.ts'
import type { ChatMessage } from './messageTypes.ts'

// content is the turn's text as the composer formats it; a leading /ic is sent as the mode.
export async function persistUserChatTurn(input: {
  threadId: string
  userId: string
  content: string
}): Promise<ChatMessage> {
  const payload = turnRequest(input.content)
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
