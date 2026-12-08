// Series palette tokens shared with SeriesChart (defined in web/src/index.css),
// for SVG attributes and inline styles that need a concrete CSS color value
// rather than a Tailwind stroke class. Keep the order in sync with SeriesChart's
// SERIES_PALETTE so a subject's segment colors match wherever it's charted.
export const SERIES_HEX: ReadonlyArray<string> = [
  'var(--color-chart-1)',
  'var(--color-chart-2)',
  'var(--color-chart-3)',
  'var(--color-chart-4)',
  'var(--color-chart-5)',
  'var(--color-chart-6)',
]

export function seriesHexAt(index: number): string {
  return SERIES_HEX[index % SERIES_HEX.length]
}
