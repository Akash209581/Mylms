'use client'
import { useCallback, useEffect, useState } from 'react'
import { Vote } from 'lucide-react'
import StudentReferenceShell from '@/components/layout/StudentReferenceShell'
import { EmptyState, Loading, StatusBadge } from '@/components/ui'
import { errorText, PollResults } from '@/components/batches/shared'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'

export default function StudentPollsPage() {
  const [polls, setPolls] = useState<any[] | null>(null)
  const [error, setError] = useState('')
  const [changing, setChanging] = useState<number | null>(null)
  const [voting, setVoting] = useState(false)
  const load = useCallback(() => api.get('/student/polls').then(r => { setPolls(r.data); setError('') })
    .catch(e => setError(errorText(e, 'Could not load polls.'))), [])
  useEffect(() => {
    load()
    const timer = setInterval(() => { if (!document.hidden) load() }, 10000)
    return () => clearInterval(timer)
  }, [load])
  const vote = async (pollId: number, optionIndex: number) => {
    setVoting(true)
    try { await api.post(`/student/polls/${pollId}/vote`, { optionIndex }); setChanging(null); toast.success('Vote saved') }
    catch (e) { toast.error(errorText(e)) }
    finally { await load(); setVoting(false) }
  }
  return (
    <div className="portal-page"><StudentReferenceShell />
      <main id="student-main" tabIndex={-1} className="portal-main">
        <div className="portal-page-heading"><div><p className="portal-eyebrow">Live engagement</p><h1>Class Polls</h1><p>Answer questions from your trainer. Results appear after you vote.</p></div></div>
        {error && <div role="alert" className="portal-error">{error}<button onClick={load} className="portal-button secondary">Try again</button></div>}
        {!polls ? !error && <Loading label="Loading polls" /> : polls.length === 0 ? <EmptyState icon={Vote} title="No polls right now">New polls from your trainer show up here automatically.</EmptyState> : (
          <div className="ui-grid">{polls.map(p => {
            const canVote = p.status === 'ACTIVE' && (p.myVote === null || changing === p.id)
            return (
              <article key={p.id} className="ui-card ui-card-pad">
                <StatusBadge status={p.status} />
                <h2 className="ui-card-title" style={{ overflowWrap: 'anywhere' }}>{p.question}</h2>
                <p className="ui-card-sub" style={{ marginBottom: 16 }}>{p.batchName}</p>
                {canVote ? <div style={{ display: 'grid', gap: 8 }}>{p.options.map((o: string, i: number) => <button key={i} className="ui-btn ui-btn-secondary" style={{ whiteSpace: 'normal', justifyContent: 'flex-start', textAlign: 'left' }} disabled={voting} onClick={() => vote(p.id, i)}>{o}</button>)}</div>
                  : <PollResults options={p.options} counts={p.counts} total={p.totalVotes} myVote={p.myVote} />}
                {p.status === 'ACTIVE' && p.myVote !== null && <div className="ui-card-footer"><button className="ui-btn ui-btn-sm ui-btn-ghost" onClick={() => setChanging(changing === p.id ? null : p.id)}>{changing === p.id ? 'Keep my vote' : 'Change vote'}</button></div>}
              </article>)
          })}</div>)}
      </main>
    </div>
  )
}
