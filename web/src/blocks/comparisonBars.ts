import type { ComparisonBar, ComparisonBarGroup, ComparisonBarTone } from './types.ts'

// A small non-zero value beside a large one still shows as a sliver.
const MIN_VISIBLE_PERCENT = 4

/** Each bar's width as a percent of its group's largest magnitude: zero stays 0, any other value at least 4. */
export function barWidths(bars: ReadonlyArray<Pick<ComparisonBar, 'value'>>): number[] {
  const max = Math.max(0, ...bars.map((bar) => Math.abs(bar.value)))
  return bars.map((bar) => (max === 0 || bar.value === 0 ? 0 : Math.max(MIN_VISIBLE_PERCENT, (Math.abs(bar.value) / max) * 100)))
}

export const BAR_TONE_CLASS: Readonly<Record<ComparisonBarTone, string>> = {
  primary: 'bg-accent',
  secondary: 'bg-cyan',
  neutral: 'bg-muted/55',
  positive: 'bg-positive',
  negative: 'bg-negative',
  warning: 'bg-warning',
}

export const BADGE_TONE_CLASS: Readonly<Record<NonNullable<ComparisonBarGroup['badge']>['tone'], string>> = {
  positive: 'bg-positive-soft text-positive',
  negative: 'bg-negative-soft text-negative',
  warning: 'bg-warning-soft text-warning',
  neutral: 'bg-surface-2 text-muted',
}
