import assert from 'node:assert/strict'
import test from 'node:test'

import type { ChatMessage } from './messageTypes.ts'
import { cachedThreadHistory, forgetThreadHistories, rememberThreadHistory } from './threadHistoryCache.ts'

const messages = (id: string) => [{ message_id: id }] as unknown as ReadonlyArray<ChatMessage>

test('the cache is per user, keeps the 20 threads opened last, and forgets everything on sign-out', () => {
  forgetThreadHistories()
  const first = messages('m0')
  rememberThreadHistory('u1', 'T0', first)
  assert.equal(cachedThreadHistory('u1', 'T0'), first)
  assert.equal(cachedThreadHistory('u2', 'T0'), undefined, 'another user never sees it')
  assert.equal(cachedThreadHistory('u1', null), undefined)

  for (let i = 1; i <= 20; i++) rememberThreadHistory('u1', `T${i}`, messages(`m${i}`))
  assert.equal(cachedThreadHistory('u1', 'T0'), undefined, 'the least recently opened thread is dropped')
  assert.ok(cachedThreadHistory('u1', 'T1'))

  // Reading T1 made it the newest, so the next one drops T2.
  rememberThreadHistory('u1', 'T21', messages('m21'))
  assert.ok(cachedThreadHistory('u1', 'T1'))
  assert.equal(cachedThreadHistory('u1', 'T2'), undefined)

  forgetThreadHistories()
  assert.equal(cachedThreadHistory('u1', 'T1'), undefined)
})
