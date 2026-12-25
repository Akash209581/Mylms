/** Downloads rows as a CSV file that Excel opens correctly. */
export function downloadCsv(name: string, rows: unknown[][]) {
  // A leading = + - @ would run as a formula in Excel, so it is neutralised with a quote.
  const cell = (v: unknown) => `"${String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${name.replace(/[^\w-]+/g, '-')}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
