import type { ReactElement } from 'react'
import type { TableBlock } from './types.ts'
import {
  BODY_CELL_CLASS,
  formatTableCell,
  HEAD_CELL_CLASS,
  isNumericColumn,
  STICKY_CELL_CLASS,
  TABLE_CARD_CLASS,
  TABLE_CLASS,
} from './table.ts'
import { CopyButton } from './CopyButton.tsx'
import { provenanceRow, toTsv } from './tableCopy.ts'

type TableProps = { block: TableBlock }

export function Table({ block }: TableProps): ReactElement {
  const numeric = block.columns.map((_, index) => isNumericColumn(block.rows.map((row) => row[index])))
  const cellClass = (index: number) => `${numeric[index] ? ' text-right' : ''}${index === 0 ? ` ${STICKY_CELL_CLASS}` : ''}`
  return (
    <div
      data-testid={`block-table-${block.id}`}
      data-block-kind="table"
      className={TABLE_CARD_CLASS}
    >
      <div className="flex justify-end border-b border-line px-1.5 py-1">
        <CopyButton label="Copy table" what={block.title ?? 'this table'} purpose="for a spreadsheet" text={() => toTsv([[...block.columns], ...block.rows.map((row) => row.map(formatTableCell)), provenanceRow(block)])} />
      </div>
      <div className="scroll-edge overflow-x-auto">
        <table className={`${TABLE_CLASS} text-left text-sm`}>
          <thead>
            <tr>
              {block.columns.map((column, index) => (
                <th
                  key={`${block.id}-col-${index}`}
                  scope="col"
                  className={`${HEAD_CELL_CLASS}${cellClass(index)}`}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr
                key={`${block.id}-row-${rowIndex}`}
                data-testid={`block-table-${block.id}-row-${rowIndex}`}
              >
                {row.map((cell, cellIndex) => (
                  <td
                    key={`${block.id}-row-${rowIndex}-cell-${cellIndex}`}
                    className={`num ${BODY_CELL_CLASS} text-fg${cellClass(cellIndex)}`}
                  >
                    {formatTableCell(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
