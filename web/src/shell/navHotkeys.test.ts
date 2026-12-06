import assert from 'node:assert/strict'
import { test } from 'node:test'

import { NAV_HOTKEYS, navPathForKey } from './navHotkeys.ts'

test('single letters map to workspace paths', () => {
  assert.equal(navPathForKey('c'), '/chat')
  assert.equal(navPathForKey('g'), null)
})

test('hotkey list carries single-letter keys and absolute paths for the sidebar chips', () => {
  assert.ok(NAV_HOTKEYS.length >= 1)
  assert.ok(NAV_HOTKEYS.every((item) => item.key.length === 1 && item.to.startsWith('/')))
})
