'use client'
import { FormEvent, useEffect, useState } from 'react'
import { Loading } from '@/components/ui'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { errorText, formatDateTime, Modal, Stars, toLocalInput } from './shared'

export type Session = { id: number; title: string; startsAt: string; durationMinutes: number; meetingLink: string | null; status: string; attended: number; marked: number; rating: number | null; ratingCount: number }

export function SessionForm({ batchId, session, onClose, onSaved }: { batchId: number; session?: Session; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    title: session?.title || '', startsAt: session ? toLocalInput(session.startsAt) : '',
    durationMinutes: String(session?.durationMinutes || 60), meetingLink: session?.meetingLink || '', status: session?.status || 'SCHEDULED',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError('')
    const body = { ...form, startsAt: new Date(form.startsAt).toISOString(), durationMinutes: Number(form.durationMinutes), meetingLink: form.meetingLink.trim() || null }
    try {
      await (session ? api.put(`/batches/sessions/${session.id}`, body) : api.post(`/batches/${batchId}/sessions`, body))
      toast.success(session ? 'Class updated' : 'Class scheduled'); onSaved()
    } catch (e) { setError(errorText(e)); setSaving(false) }
  }

  return (
    <Modal title={session ? 'Edit class' : 'Schedule class'} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="ui-modal-body" style={{ display: 'grid', gap: 16 }}>
          {error && <div className="ui-alert is-danger" role="alert">{error}</div>}
          <label className="ui-field"><span className="ui-label">Topic<span className="req">*</span></span>
            <input className="ui-input" required maxLength={200} value={form.title} onChange={set('title')} placeholder="e.g. Day 1: Arrays" /></label>
          <div className="ui-form-grid">
            <label className="ui-field"><span className="ui-label">Date and time<span className="req">*</span></span>
              <input className="ui-input" type="datetime-local" required value={form.startsAt} onChange={set('startsAt')} /></label>
            <label className="ui-field"><span className="ui-label">Duration (minutes)<span className="req">*</span></span>
              <input className="ui-input" type="number" min={5} max={720} required value={form.durationMinutes} onChange={set('durationMinutes')} /></label>
          </div>
          <label className="ui-field"><span className="ui-label">Meeting link</span>
            <input className="ui-input" type="url" maxLength={1000} value={form.meetingLink} onChange={set('meetingLink')} placeholder="https://" /></label>
          {session && <label className="ui-field"><span className="ui-label">Status</span>
            <select className="ui-select" value={form.status} onChange={set('status')}>
              <option value="SCHEDULED">Scheduled</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option>
            </select></label>}
        </div>
        <div className="ui-modal-foot"><button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button>
          <button className="ui-btn ui-btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save class'}</button></div>
      </form>
    </Modal>
  )
}

const STATUSES = [['PRESENT', 'Present'], ['LATE', 'Late'], ['ABSENT', 'Absent']] as const

export function AttendanceDialog({ session, onClose, onSaved }: { session: Session; onClose: () => void; onSaved: () => void }) {
  const [students, setStudents] = useState<any[] | null>(null)
  const [marks, setMarks] = useState<Record<number, string>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    api.get(`/batches/sessions/${session.id}/attendance`).then(({ data }) => {
      setStudents(data.students)
      setMarks(Object.fromEntries(data.students.filter((s: any) => s.status).map((s: any) => [s.id, s.status])))
    }).catch(e => setError(errorText(e, 'Could not load students.')))
  }, [session.id])

  const unmarked = (students || []).filter(s => !marks[s.id]).length
  const save = async () => {
    setSaving(true); setError('')
    try {
      await api.put(`/batches/sessions/${session.id}/attendance`, { records: Object.entries(marks).map(([id, status]) => ({ studentId: Number(id), status })) })
      toast.success('Attendance saved'); onSaved()
    } catch (e) { setError(errorText(e)); setSaving(false) }
  }

  return (
    <Modal title="Attendance" onClose={onClose} wide>
      <div className="ui-modal-body" style={{ display: 'grid', gap: 16 }}>
        <p className="ui-card-sub">{session.title} · {formatDateTime(session.startsAt)}</p>
        {error && <div className="ui-alert is-danger" role="alert">{error}</div>}
        {!students ? !error && <Loading label="Loading students" /> : students.length === 0 ? <p className="ui-muted">Add students to this batch first.</p> : <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="ui-hint" aria-live="polite">{unmarked ? `${unmarked} not marked yet` : 'Everyone is marked'}</span>
            {unmarked > 0 && <button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => setMarks(m => ({ ...Object.fromEntries(students.map(s => [s.id, 'PRESENT'])), ...m }))}>Mark the rest present</button>}
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            {students.map(s => (
              <fieldset key={s.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', border: 0, borderBottom: '1px solid var(--border)', padding: '6px 0 10px', margin: 0 }}>
                <legend className="sr-only">{s.name}</legend>
                <div className="ui-person"><div><strong>{s.name}</strong><small>{s.registrationNumber || s.email}</small></div></div>
                <div className="ui-tabs">
                  {STATUSES.map(([value, label]) => (
                    <button type="button" key={value} className={`ui-tab ${marks[s.id] === value ? 'is-active' : ''}`} aria-pressed={marks[s.id] === value}
                      style={marks[s.id] === value ? { color: `var(--${value === 'PRESENT' ? 'success' : value === 'LATE' ? 'warning' : 'error'})` } : undefined}
                      onClick={() => setMarks(m => ({ ...m, [s.id]: value }))}>{label}</button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </>}
      </div>
      <div className="ui-modal-foot" style={{ alignItems: 'center' }}>
        <span className="ui-hint" style={{ marginRight: 'auto' }}>Saving marks this class as completed.</span>
        <button className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button>
        <button className="ui-btn ui-btn-primary" disabled={saving || !students?.length || unmarked > 0} onClick={save}>{saving ? 'Saving…' : 'Save attendance'}</button>
      </div>
    </Modal>
  )
}

export function FeedbackDialog({ session, onClose }: { session: Session; onClose: () => void }) {
  const [reviews, setReviews] = useState<{ rating: number; comment: string | null }[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api.get(`/batches/sessions/${session.id}/feedback`).then(r => setReviews(r.data.reviews)).catch(e => setError(errorText(e, 'Could not load ratings.')))
  }, [session.id])
  return (
    <Modal title="Class ratings" onClose={onClose}>
      <div className="ui-modal-body" style={{ display: 'grid', gap: 14 }}>
        <p className="ui-card-sub">{session.title}. Student names are not shown.</p>
        {error && <div className="ui-alert is-danger" role="alert">{error}</div>}
        {!reviews && !error && <Loading label="Loading ratings" />}
        {reviews?.length === 0 && <p className="ui-muted">No ratings yet.</p>}
        {reviews?.map((r, i) => <div key={i} style={{ borderBottom: '1px solid var(--border)', paddingBottom: 12 }}><Stars value={r.rating} /><p style={{ margin: '6px 0 0', fontSize: 14, overflowWrap: 'anywhere' }}>{r.comment || <span className="ui-muted">No comment</span>}</p></div>)}
      </div>
    </Modal>
  )
}
