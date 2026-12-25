'use client'
import Link from 'next/link'
import { Check, Database } from 'lucide-react'
import { Difficulty } from '@/components/assignments/shared'
import { ErrorBox, StudentPage, useApi } from '@/components/campus/shared'
import { EmptyState, Loading } from '@/components/ui'

export default function StudentSqlPage() {
  const { data: questions, error } = useApi<any[]>('/student/sql', 'Could not load SQL questions.')
  return (
    <StudentPage eyebrow="Interview preparation" title="SQL Practice" description="Write queries against sample tables and check them instantly.">
      {error ? <ErrorBox text={error} /> : !questions ? <Loading label="Loading SQL questions" /> : questions.length === 0 ? <EmptyState icon={Database} title="No SQL questions yet">Questions from your trainers show up here.</EmptyState> : <>
        <p className="ui-hint" style={{ marginBottom: 10 }}>{questions.filter(q => q.solved).length} of {questions.length} solved</p>
        <div className="ui-table-wrap"><table className="ui-table"><thead><tr><th>Question</th><th>Difficulty</th><th>Status</th></tr></thead><tbody>{questions.map(q => <tr key={q.id}><td><Link href={`/dashboard/student/sql/${q.id}`}><strong>{q.title}</strong></Link></td><td><Difficulty value={q.difficulty} /></td>
          <td>{q.solved ? <span style={{ color: 'var(--success)', display: 'inline-flex', gap: 5, alignItems: 'center' }}><Check size={16} />Solved</span> : q.attempts ? 'Tried' : <span className="ui-muted">New</span>}</td></tr>)}</tbody></table></div></>}
    </StudentPage>
  )
}
