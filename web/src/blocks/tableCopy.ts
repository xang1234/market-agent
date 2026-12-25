export type TableRows = ReadonlyArray<ReadonlyArray<string>>

// Only a plain number may start with "-"; any other cell a spreadsheet would
// run as a formula gets a leading apostrophe.
function safeCell(cell: string): string {
  if (/^-?\d+(\.\d+)?$/.test(cell)) return cell
  return /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell
}

// Tab-separated, the form Excel and Google Sheets split into cells on paste.
export function toTsv(rows: TableRows): string {
  return serializeRows(rows, '\t', /[\t"\r\n]/)
}

// Comma-separated (RFC 4180) with the same formula-injection protection as TSV.
export function toCsv(rows: TableRows): string {
  return serializeRows(rows, ',', /[,"\r\n]/)
}

function serializeRows(rows: TableRows, delimiter: string, needsQuote: RegExp): string {
  return rows
    .map((row) => row.map((cell) => {
      const safe = safeCell(cell)
      return needsQuote.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
    }).join(delimiter))
    .join('\r\n')
}

export function downloadCsv(filename: string, rows: TableRows): void {
  const csv = toCsv(rows)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  // Safari and Firefox start the download after click() returns; revoking now would cancel it.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function provenanceRow(block: { as_of: string; snapshot_id: string }): ReadonlyArray<string> {
  return [`As of ${block.as_of}`, `Snapshot ${block.snapshot_id}`]
}
