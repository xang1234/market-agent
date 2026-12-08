import type { ReactElement } from 'react'

// A run of Markdown text, or an element embedded inline where it sits.
export type MarkdownPart = string | ReactElement | { inline: ReactElement }

const FENCE = /^ {0,3}(```|~~~)/

// The source cut before each top-level block that a blank line closed off:
// one that starts at column 0 after a blank line, outside fenced code. The
// last piece is the block still being written. A cut ends a list or quote, so
// the text renders as one document once it stops growing.
export function splitFinishedBlocks(parts: ReadonlyArray<MarkdownPart>): ReadonlyArray<ReadonlyArray<MarkdownPart>> {
  // An embed counts as one character of text.
  const flat = parts.map((part) => (typeof part === 'string' ? part : '\uFFFC')).join('')
  const cuts: number[] = []
  let fenced = false
  let afterBlank = false
  let offset = 0
  for (const line of flat.split('\n')) {
    if (!fenced && afterBlank && /^\S/.test(line)) cuts.push(offset)
    if (FENCE.test(line)) fenced = !fenced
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
