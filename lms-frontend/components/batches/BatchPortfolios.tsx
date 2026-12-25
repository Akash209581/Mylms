'use client'
import { Users } from 'lucide-react'
import { ErrorBox, useApi } from '@/components/campus/shared'
import { EmptyState, Loading } from '@/components/ui'

const STAGES: Record<string, string> = { PLANNING: 'Planning', BUILDING: 'Building', TESTING: 'Testing', DONE: 'Done' }
const web = (url?: string | null) => url && /^https?:\/\//i.test(url) ? url : undefined
const Out = ({ url, children }: { url?: string | null; children: React.ReactNode }) => web(url) ? <a href={web(url)} target="_blank" rel="noopener noreferrer">{children}</a> : <>{children}</>
const none = <span className="ui-muted">Not added</span>

export default function BatchPortfolios({ batchId }: { batchId: number }) {
  const { data: rows, error } = useApi<any[]>(`/batches/${batchId}/portfolios`, 'Could not load portfolios.')
  return (
    <section><div className="ui-section-head"><div><h2 className="ui-section-title">Coding portfolios</h2><p className="ui-section-sub">Students add their usernames in Profile &amp; Settings. Numbers come from their last sync.</p></div></div>
      {error ? <ErrorBox text={error} /> : !rows ? <Loading label="Loading portfolios" /> : rows.length === 0 ? <EmptyState icon={Users} title="No students yet" /> : (
        <div className="ui-table-wrap"><table className="ui-table"><thead><tr><th>Student</th><th className="num">Solved here</th><th>LeetCode</th><th>Codeforces</th><th>GitHub</th><th>Projects</th></tr></thead><tbody>{rows.map(r => <tr key={r.id}>
          <td style={{ minWidth: 180 }}><strong>{r.name}</strong><br /><span className="ui-muted">{r.email}</span></td><td className="num">{r.solvedHere}</td>
          <td>{r.leetcode ? <Out url={r.leetcode.url}>{r.leetcode.solved !== null ? `${r.leetcode.solved} solved` : 'Profile'}</Out> : none}</td>
          <td>{r.codeforces ? <Out url={r.codeforces.url}>{r.codeforces.rating !== null ? `Rating ${r.codeforces.rating}` : 'Profile'}</Out> : none}</td>
          <td>{web(r.githubUrl) ? <Out url={r.githubUrl}>Profile</Out> : none}</td>
          <td>{r.projects.length === 0 ? none : <details><summary style={{ cursor: 'pointer' }}>{r.projects.length} project{r.projects.length === 1 ? '' : 's'}</summary><ul style={{ margin: '6px 0 0', paddingLeft: 16 }}>{r.projects.map((p: any, i: number) => <li key={i}><Out url={p.repoUrl || p.liveUrl}>{p.title}</Out> <span className="ui-muted">({STAGES[p.stage]})</span></li>)}</ul></details>}</td></tr>)}</tbody></table></div>)}</section>
  )
}
