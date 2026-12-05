import type { KeyStatWarningCode } from '../symbol/stats.ts'

const GAP_REASONS: Readonly<Record<KeyStatWarningCode, string> & Record<string, string>> = {
  missing_statement_line: 'The filing does not report a needed line.',
  missing_market_price: 'No market price yet.',
  null_statement_value: 'A needed figure is blank in the filing.',
  zero_denominator: 'The base figure is zero.',
  currency_mismatch: 'The inputs are in different currencies.',
  coverage_incomplete: 'The filing data is incomplete.',
  input_mismatch: 'The inputs do not belong together.',
  stale_input: 'An input is too old to use.',
}

export function gapReason(code: string | null | undefined): string | null {
  return (code && Object.hasOwn(GAP_REASONS, code) && GAP_REASONS[code]) || null
}
