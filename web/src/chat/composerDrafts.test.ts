import assert from 'node:assert/strict'
import test from 'node:test'

import { JSDOM } from 'jsdom'

import { DRAFT_SAVE_DELAY_MS, flushDrafts, forgetDrafts, moveDraft, readDraft, writeDraft, writeDraftSoon } from './composerDrafts.ts'

function withStorage(t: test.TestContext): { storage: Storage; window: JSDOM['window'] } {
  const { window } = new JSDOM('', { url: 'http://localhost/' })
  const globals = globalThis as { window?: unknown }
  const saved = globals.window
  globals.window = window
  t.after(() => {
    forgetDrafts()
    globals.window = saved
  })
  return { storage: window.localStorage, window }
}

test('typing saves the draft once, after a pause', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { storage } = withStorage(t)
  writeDraftSoon('u:T1', 'Wh')
  writeDraftSoon('u:T1', 'What')
  assert.equal(storage.getItem('chat-draft:u:T1'), null)
  t.mock.timers.tick(DRAFT_SAVE_DELAY_MS)
  assert.equal(storage.getItem('chat-draft:u:T1'), 'What')
})

test('a read, a move, another thread or leaving the page saves the waiting draft first', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { storage, window } = withStorage(t)
  writeDraftSoon('u:new', 'Chips?')
  moveDraft('u:new', 'u:T1')
  assert.equal(storage.getItem('chat-draft:u:T1'), 'Chips?')
  assert.equal(storage.getItem('chat-draft:u:new'), null)

  writeDraftSoon('u:T1', 'Rates?')
  writeDraftSoon('u:T2', 'Fed?')
  assert.equal(storage.getItem('chat-draft:u:T1'), 'Rates?', 'switching drafts saves the one left')
  assert.equal(readDraft('u:T2'), 'Fed?')

  writeDraftSoon('u:T2', 'Fed, again?')
  window.dispatchEvent(new window.Event('pagehide'))
  assert.equal(storage.getItem('chat-draft:u:T2'), 'Fed, again?')
  flushDrafts()
})

test('a direct write or signing out drops the waiting draft instead of saving it later', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { storage } = withStorage(t)
  writeDraftSoon('u:T1', 'deleted thread question')
  writeDraft('u:T1', '')
  t.mock.timers.tick(DRAFT_SAVE_DELAY_MS)
  assert.equal(storage.getItem('chat-draft:u:T1'), null)

  writeDraftSoon('u:T1', 'private question')
  forgetDrafts()
  t.mock.timers.tick(DRAFT_SAVE_DELAY_MS)
  assert.equal(storage.getItem('chat-draft:u:T1'), null)
})
