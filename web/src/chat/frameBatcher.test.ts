import assert from 'node:assert/strict'
import test from 'node:test'

import type { ChatSseEvent } from './sseEventTypes.ts'
import { frameBatcher } from './useChatSession.ts'

const event = (type: ChatSseEvent['type'], seq: number) => ({ type, seq, thread_id: 'T1', run_id: 'r1', turn_id: 'r1' }) as ChatSseEvent

function withFrames(t: test.TestContext): Array<() => void> {
  const frames: Array<() => void> = []
  const globals = globalThis as { requestAnimationFrame?: unknown; cancelAnimationFrame?: unknown }
  const saved = { raf: globals.requestAnimationFrame, caf: globals.cancelAnimationFrame }
  globals.requestAnimationFrame = (callback: () => void) => frames.push(callback)
  globals.cancelAnimationFrame = (id: number) => { frames[id - 1] = () => undefined }
  t.after(() => {
    globals.requestAnimationFrame = saved.raf
    globals.cancelAnimationFrame = saved.caf
  })
  return frames
}

test('text deltas apply together once per frame', (t) => {
  const frames = withFrames(t)
  const applied: number[][] = []
  const batch = frameBatcher((events) => applied.push(events.map((e) => e.seq)))
  batch.push(event('block.delta', 1))
  batch.push(event('block.delta', 2))
  batch.push(event('block.delta', 3))
  assert.deepEqual(applied, [])
  assert.equal(frames.length, 1, 'one frame asked for')
  frames[0]()
  assert.deepEqual(applied, [[1, 2, 3]])
})

test('any other event applies the waiting deltas first, in order, at once', (t) => {
  const frames = withFrames(t)
  const applied: number[][] = []
  const batch = frameBatcher((events) => applied.push(events.map((e) => e.seq)))
  batch.push(event('block.delta', 1))
  batch.push(event('block.delta', 2))
  batch.push(event('turn.completed', 3))
  assert.deepEqual(applied, [[1, 2, 3]])
  frames[0]()
  assert.deepEqual(applied, [[1, 2, 3]], 'the cancelled frame applies nothing again')

  batch.push(event('block.completed', 4))
  assert.deepEqual(applied, [[1, 2, 3], [4]])
})

test('flush applies waiting deltas now; discard drops them', (t) => {
  const frames = withFrames(t)
  const applied: number[][] = []
  const batch = frameBatcher((events) => applied.push(events.map((e) => e.seq)))
  batch.push(event('block.delta', 1))
  batch.flush()
  assert.deepEqual(applied, [[1]])
  batch.push(event('block.delta', 2))
  batch.discard()
  frames.forEach((frame) => frame())
  assert.deepEqual(applied, [[1]])
})

test('without animation frames every event applies at once', () => {
  const applied: number[][] = []
  const batch = frameBatcher((events) => applied.push(events.map((e) => e.seq)))
  batch.push(event('block.delta', 1))
  batch.push(event('block.delta', 2))
  assert.deepEqual(applied, [[1], [2]])
})
