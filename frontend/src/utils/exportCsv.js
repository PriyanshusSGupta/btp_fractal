/**
 * Convert an array of objects to a CSV string and trigger a browser download.
 *
 * @param {Array<Object>} rows     - Array of plain objects; all must share the same keys.
 * @param {string[]}      columns  - Ordered list of column names (also used as header row).
 * @param {string}        filename - Downloaded file name, e.g. "spatial_results.csv".
 */
export function downloadCsv(rows, columns, filename = 'results.csv') {
  if (!rows.length) return

  const escape = (val) => {
    const s = val == null ? '' : String(val)
    // Wrap in quotes if the value contains a comma, quote, or newline
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }

  const header = columns.join(',')
  const body = rows
    .map((row) => columns.map((col) => escape(row[col])).join(','))
    .join('\n')

  const csv = `${header}\n${body}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()

  // Clean up
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/** Column order for the spatial windows export. */
export const SPATIAL_CSV_COLUMNS = [
  'latitude',
  'longitude',
  'radius_km',
  'b_value',
  'd2',
  'hazard_zone',
  'n_events',
]
