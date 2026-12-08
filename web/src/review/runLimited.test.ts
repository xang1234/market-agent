import assert from 'node:assert/strict'
import test from 'node:test'

import { runLimited } from './runLimited.ts'

const tick = () => new Promise((resolve) => setImmediate(resolve))

test('runs every item with at most `limit` in flight', async () => {
  let inFlight = 0
  let peak = 0
  const done: number[] = []
  await runLimited([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 4, async (item) => {
    inFlight += 1
    peak = Math.max(peak, inFlight)
    await tick()
    inFlight -= 1
    done.push(item)
  })
  assert.equal(peak, 4)
  assert.deepEqual([...done].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
})

test('the first failure starts nothing more and is thrown after the tasks in flight settle', async () => {
  const started: number[] = []
  const settled: number[] = []
  await assert.rejects(runLimited([1, 2, 3, 4, 5, 6], 2, async (item) => {
    started.push(item)
    await tick()
    settled.push(item)
    if (item === 2) throw new Error('boom 2')
  }), /boom 2/)
  assert.deepEqual(started, [1, 2, 3])
  assert.deepEqual(settled, started, 'nothing is left running')
})
