import type { TableCellValue } from './types.ts'

// Tables ship with arbitrary string|number|object cells per the JSON
// schema. The renderer prints strings/numbers verbatim and JSON-stringifies
// objects so a misshapen object cell never crashes the surface and stays
// debuggable in dev.
export function formatTableCell(value: TableCellValue): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '—'
  return JSON.stringify(value)
}

// A whole cell that is one figure: optional sign or accounting parentheses,
// currency, digits, a K/M/B/T scale and a %, x, ×, pp or bps unit.
const FIGURE = /^(\()?([+\-−])?([$€£¥])?(\d[\d,]*(?:\.\d+)?|\.\d+)\s*([KMBT])?\s*(%|x|×|pp|bps)?(\))?$/i
const SCALE: Readonly<Record<string, number>> = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 }
// What a table prints for a missing figure.
const PLACEHOLDERS = new Set(['', '-', '—', '–'])

// The figure a formatted cell shows ("$275.2B", "40.1x", "-0.8%"), or null for any other text.
export function parseFigure(text: string): number | null {
  const match = FIGURE.exec(text.trim())
  if (match === null) return null
  const [, open, sign, , digits, scale, , close] = match
  if ((open === undefined) !== (close === undefined)) return null
  const magnitude = Number(digits.replaceAll(',', '')) * (scale ? SCALE[scale.toLowerCase()] : 1)
  return open !== undefined || (sign !== undefined && sign !== '+') ? -magnitude : magnitude
}

// A column of figures, raw or formatted, with at least one present: it aligns right.
export function isNumericColumn(cells: ReadonlyArray<TableCellValue>): boolean {
  let figures = 0
  for (const cell of cells) {
    if (typeof cell === 'number') figures += 1
    else if (typeof cell !== 'string') return false
    else if (parseFigure(cell) !== null) figures += 1
    else if (!PLACEHOLDERS.has(cell.trim())) return false
  }
  return figures > 0
}

// The chat's tables share one look: horizontal dividers only, a muted
// small-caps header, row hover, and a pinned first column. The tables use
// border-separate so a pinned cell carries its own divider as it scrolls.
export const TABLE_CARD_CLASS = 'overflow-hidden rounded-xl border border-line bg-surface'
export const TABLE_CLASS = 'w-full border-separate border-spacing-0'
export const HEAD_CELL_CLASS = 'whitespace-nowrap px-3.5 py-2.5 text-[11px] font-medium uppercase tracking-wider text-muted'
export const BODY_CELL_CLASS = 'border-t border-line px-3.5 py-2.5 [tr:hover_&]:bg-surface-hover'
// Opaque, so the columns scrolled beneath it stay hidden.
export const STICKY_CELL_CLASS = 'sticky left-0 z-10 bg-surface'
