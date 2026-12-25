type SqlResult = { columns: string[]; rows: any[][]; truncated: boolean }

export default function ResultTable({ result, label }: { result: SqlResult | null; label: string }) {
  if (!result) return <p className="ui-muted">Your query ran but returned no table. End it with a SELECT.</p>
  return (
    <div style={{ minWidth: 0 }}>
      <div className="ui-table-wrap" style={{ maxHeight: 320, overflowY: 'auto' }}><table className="ui-table" aria-label={label}>
        <thead><tr>{result.columns.map((c, i) => <th key={i} style={{ textTransform: 'none' }}>{c}</th>)}</tr></thead>
        <tbody>{result.rows.map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j}>{v === null ? <em className="ui-muted">NULL</em> : String(v)}</td>)}</tr>)}</tbody>
      </table></div>
      <p className="ui-hint" style={{ marginTop: 6 }}>{result.truncated ? 'Showing the first 500 rows' : `${result.rows.length} row${result.rows.length === 1 ? '' : 's'}`}</p>
    </div>
  )
}
