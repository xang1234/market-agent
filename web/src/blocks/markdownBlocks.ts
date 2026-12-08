import type { ReactElement } from 'react'

// A run of Markdown text, or an element embedded inline where it sits.
export type MarkdownPart = string | ReactElement | { inline: ReactElement }

const OPEN_FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/
const CLOSE_FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/

// The source cut before each top-level block that a blank line closed off:
// one that starts at column 0 after a blank line, outside fenced code. The
// last piece is the block still being written. A cut ends a list or quote, so
// the text renders as one document once it stops growing.
export function splitFinishedBlocks(parts: ReadonlyArray<MarkdownPart>): ReadonlyArray<ReadonlyArray<MarkdownPart>> {
  // An embed counts as one character of text.
  const flat = parts.map((part) => (typeof part === 'string' ? part : '\uFFFC')).join('')
  const cuts: number[] = []
  let fence: { char: string; len: number } | null = null
  let afterBlank = false
  let offset = 0
  for (const line of flat.split('\n')) {
    if (fence === null && afterBlank && /^\S/.test(line)) cuts.push(offset)
    if (fence === null) {
      const open = OPEN_FENCE.exec(line)
      if (open && (open[1][0] === '~' || !open[2].includes('`'))) {
        fence = { char: open[1][0], len: open[1].length }
      }
    } else {
      const close = CLOSE_FENCE.exec(line)
      if (close && close[1][0] === fence.char && close[1].length >= fence.len) {
        fence = null
      }
    }
    afterBlank = line.trim() === ''
    offset += line.length + 1
  }
  if (cuts.length === 0) return [parts]
  const chunks: MarkdownPart[][] = [[]]
  let at = 0
  for (const part of parts) {
    const length = typeof part === 'string' ? part.length : 1
    let start = 0
    while (cuts.length > 0 && cuts[0] < at + length) {
      const cut = cuts.shift()! - at
      if (cut > start && typeof part === 'string') chunks.at(-1)!.push(part.slice(start, cut))
      chunks.push([])
      start = cut
    }
    if (typeof part !== 'string') chunks.at(-1)!.push(part)
    else if (start < length) chunks.at(-1)!.push(part.slice(start))
    at += length
  }
  return chunks
}
