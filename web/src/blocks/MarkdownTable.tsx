import { useRef, type ReactElement, type ReactNode } from 'react'
import { CopyButton } from './CopyButton.tsx'
import { TABLE_CARD_CLASS, TABLE_CLASS } from './table.ts'
import { toTsv } from './tableCopy.ts'

// Each cell's text as the reader sees it, without screen-reader-only words
// such as a struck cell's "struck: ".
function shownRows(table: HTMLTableElement): string[][] {
  return Array.from(table.rows, (row) =>
    Array.from(row.cells, (cell) => {
      const copy = cell.cloneNode(true) as HTMLElement
      copy.querySelectorAll('.sr-only').forEach((hidden) => hidden.remove())
      return (copy.textContent ?? '').trim()
    }),
  )
}

// A GFM table as a card. Copy reads the rendered cells, so ref chips copy as the figures they show.
export function MarkdownTable({ children }: { children?: ReactNode }): ReactElement {
  const table = useRef<HTMLTableElement>(null)
  return (
    <div className={`my-3 ${TABLE_CARD_CLASS}`}>
      <div className="flex justify-end border-b border-line px-1.5 py-1">
        <CopyButton
          label="Copy table"
          what="this table"
          purpose="for a spreadsheet"
          text={() => toTsv(table.current === null ? [] : shownRows(table.current))}
        />
      </div>
      <div className="scroll-edge overflow-x-auto">
        <table ref={table} className={`${TABLE_CLASS} text-xs`}>{children}</table>
      </div>
    </div>
  )
}
