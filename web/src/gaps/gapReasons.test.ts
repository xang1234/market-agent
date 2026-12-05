import assert from 'node:assert/strict'
import test from 'node:test'

import { gapReason } from './gapReasons.ts'

test('an unknown or inherited name is not a reason', () => {
  for (const code of ['totally_unknown', '__proto__', 'constructor', 'toString', 'MISSING_MARKET_PRICE', '', null, undefined]) {
    assert.equal(gapReason(code), null, String(code))
  }
})
