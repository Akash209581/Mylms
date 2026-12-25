'use client'
import { FormEvent, useCallback, useEffect, useState } from 'react'
import { Plus, Trash2, Vote, X } from 'lucide-react'
import { EmptyState, Loading, StatusBadge } from '@/components/ui'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { errorText, Modal, PollResults } from './shared'

function PollForm({ batchId, onClose, onSaved }: { batchId: number; onClose: () => void; onSaved: () => void }) {
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const status = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === 'DRAFT' ? 'DRAFT' : 'ACTIVE'
    setSaving(true); setError('')
    try { await api.post(`/batches/${batchId}/polls`, { question, options, status }); toast.success(status === 'ACTIVE' ? 'Poll started' : 'Draft saved'); onSaved() }
    catch (e) { setError(errorText(e)); setSaving(false) }
  }
  return (
    <Modal title="Create poll" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="ui-modal-body" style={{ display: 'grid', gap: 14 }}>
          {error && <div className="ui-alert is-danger" role="alert">{error}</div>}
          <label className="ui-field"><span className="ui-label">Question<span className="req">*</span></span>
            <input className="ui-input" required maxLength={500} value={question} onChange={e => setQuestion(e.target.value)} /></label>
          <span className="ui-label">Options</span>
          {options.map((option, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input className="ui-input" required maxLength={200} aria-label={`Option ${i + 1}`} placeholder={`Option ${i + 1}`} value={option} onChange={e => setOptions(o => o.map((v, j) => j === i ? e.target.value : v))} />
              {options.length > 2 && <button type="button" className="ui-icon-btn is-danger" aria-label={`Remove option ${i + 1}`} onClick={() => setOptions(o => o.filter((_, j) => j !== i))}><X /></button>}
            </div>
          ))}
          {options.length < 8 && <button type="button" className="ui-btn ui-btn-sm ui-btn-ghost" style={{ justifySelf: 'start' }} onClick={() => setOptions(o => [...o, ''])}><Plus />Add option</button>}
        </div>
        <div className="ui-modal-foot"><button className="ui-btn ui-btn-secondary" value="DRAFT" disabled={saving}>Save as draft</button>
          <button className="ui-btn ui-btn-primary" value="ACTIVE" disabled={saving}>Start poll</button></div>
      </form>
    </Modal>
  )
}

export default function BatchPolls({ batchId }: { batchId: number }) {
  const [polls, setPolls] = useState<any[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const load = useCallback(() => api.get(`/batches/${batchId}/polls`).then(r => { setPolls(r.data); setError('') })
    .catch(e => setError(errorText(e, 'Could not load polls.'))), [batchId])
  useEffect(() => { load() }, [load])
  const live = !!polls?.some(p => p.status === 'ACTIVE')
  useEffect(() => {
    if (!live) return
    const timer = setInterval(() => { if (!document.hidden) load() }, 5000)
    return () => clearInterval(timer)
  }, [live, load])

  const run = async (action: () => Promise<unknown>, message: string) => {
    try { await action(); toast.success(message); load() } catch (e) { toast.error(errorText(e)) }
  }
  return (
    <section>
      <div className="ui-section-head"><div><h2 className="ui-section-title">Polls</h2><p className="ui-section-sub">Active polls refresh every few seconds.</p></div>
        <button className="ui-btn ui-btn-primary" onClick={() => setCreating(true)}><Plus />Create poll</button></div>
      {error && <div className="ui-alert is-danger" role="alert" style={{ marginBottom: 16 }}>{error}</div>}
      {!polls ? !error && <Loading label="Loading polls" /> : polls.length === 0 ? <EmptyState icon={Vote} title="No polls yet">Ask your class a quick question and watch the answers come in.</EmptyState> : (
        <div className="ui-grid">
          {polls.map(p => (
            <article key={p.id} className="ui-card ui-card-pad">
              <StatusBadge status={p.status} />
              <h3 className="ui-card-title" style={{ marginBottom: 16, overflowWrap: 'anywhere' }}>{p.question}</h3>
              <PollResults options={p.options} counts={p.counts} total={p.totalVotes} />
              <div className="ui-card-footer" style={{ alignItems: 'center' }}>
                <span className="ui-hint" style={{ marginRight: 'auto' }}>{p.totalVotes} vote{p.totalVotes === 1 ? '' : 's'}</span>
                {p.status === 'ACTIVE' ? <button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => run(() => api.put(`/batches/polls/${p.id}/status`, { status: 'CLOSED' }), 'Poll closed')}>Close poll</button>
                  : <button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => run(() => api.put(`/batches/polls/${p.id}/status`, { status: 'ACTIVE' }), 'Poll started')}>{p.status === 'DRAFT' ? 'Start' : 'Reopen'}</button>}
                <button className="ui-icon-btn is-danger" aria-label={`Delete poll: ${p.question}`} onClick={() => { if (confirm('Delete this poll and its votes?')) run(() => api.delete(`/batches/polls/${p.id}`), 'Poll deleted') }}><Trash2 /></button>
              </div>
            </article>
          ))}
        </div>
      )}
      {creating && <PollForm batchId={batchId} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); load() }} />}
    </section>
  )
}
