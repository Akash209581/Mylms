'use client'
import { FormEvent, useState } from 'react'
import { LifeBuoy, Plus } from 'lucide-react'
import { Conversation, ErrorBox, StudentPage, useApi } from '@/components/campus/shared'
import { EmptyState, Loading, StatusBadge } from '@/components/ui'
import { errorText, formatDateTime, Modal } from '@/components/batches/shared'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'

function NewTicket({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [subject, setSubject] = useState(''), [body, setBody] = useState(''), [saving, setSaving] = useState(false), [error, setError] = useState('')
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError('')
    try { await api.post('/student/support', { subject, body }); toast.success('Request sent'); onSaved() } catch (e) { setError(errorText(e)); setSaving(false) }
  }
  return (
    <Modal title="Ask for help" onClose={onClose}><form onSubmit={submit}><div className="ui-modal-body" style={{ display: 'grid', gap: 16 }}>{error && <ErrorBox text={error} />}
      <label className="ui-field"><span className="ui-label">Subject<span className="req">*</span></span><input className="ui-input" required maxLength={200} value={subject} onChange={e => setSubject(e.target.value)} /></label>
      <label className="ui-field"><span className="ui-label">What happened?<span className="req">*</span></span><textarea className="ui-textarea" required rows={6} maxLength={4000} value={body} onChange={e => setBody(e.target.value)} /></label>
    </div><div className="ui-modal-foot"><button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button><button className="ui-btn ui-btn-primary" disabled={saving}>{saving ? 'Sending…' : 'Send request'}</button></div></form></Modal>
  )
}

function Thread({ id, onClose, onChange }: { id: number; onClose: () => void; onChange: () => void }) {
  const { data: ticket, error, load } = useApi(`/student/support/${id}`, 'Could not load this request.')
  return <Modal title={ticket?.subject || 'Your request'} onClose={onClose} wide><div className="ui-modal-body">{error ? <ErrorBox text={error} /> : !ticket ? <Loading /> : <Conversation ticket={ticket} mine="student" onReply={async body => { await api.post(`/student/support/${id}/reply`, { body }); await load(); onChange() }} />}</div></Modal>
}

export default function StudentSupportPage() {
  const { data: tickets, error, load } = useApi<any[]>('/student/support', 'Could not load your requests.')
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  return (
    <StudentPage eyebrow="Help desk" title="Support" description="Ask your college for help and follow the replies." actions={<button className="ui-btn ui-btn-primary" onClick={() => setCreating(true)}><Plus />Ask for help</button>}>
      {error ? <ErrorBox text={error} /> : !tickets ? <Loading label="Loading requests" /> : tickets.length === 0 ? <EmptyState icon={LifeBuoy} title="No requests yet">If something is not working, tell your college here.</EmptyState> : (
        <div className="ui-table-wrap"><table className="ui-table"><thead><tr><th>Request</th><th>Status</th><th>Last update</th></tr></thead><tbody>{tickets.map(t => <tr key={t.id}><td><button className="ui-btn ui-btn-sm ui-btn-ghost" style={{ whiteSpace: 'normal', textAlign: 'left' }} onClick={() => setOpen(t.id)}>{t.subject}</button></td><td><StatusBadge status={t.status === 'OPEN' ? 'ACTIVE' : 'COMPLETED'} label={t.status === 'OPEN' ? 'Open' : 'Resolved'} /></td><td>{formatDateTime(t.updatedAt)}</td></tr>)}</tbody></table></div>)}
      {creating && <NewTicket onClose={() => setCreating(false)} onSaved={() => { setCreating(false); load() }} />}{open && <Thread id={open} onClose={() => setOpen(null)} onChange={load} />}
    </StudentPage>
  )
}
