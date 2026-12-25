'use client'
import { FormEvent, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { CalendarDays, Star, Video } from 'lucide-react'
import StudentReferenceShell from '@/components/layout/StudentReferenceShell'
import { EmptyState, Loading, StatusBadge } from '@/components/ui'
import { errorText, formatDateTime, Modal, Stars } from '@/components/batches/shared'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'

const ATTENDANCE: Record<string, [string, string]> = { PRESENT: ['ACTIVE', 'Present'], LATE: ['PENDING', 'Late'], ABSENT: ['FAILED', 'Absent'] }

function RateDialog({ session, onClose, onSaved }: { session: any; onClose: () => void; onSaved: () => void }) {
  const [rating, setRating] = useState<number>(session.myRating || 0)
  const [comment, setComment] = useState(session.myComment || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError('')
    try { await api.post(`/student/classes/${session.id}/feedback`, { rating, comment }); toast.success('Thanks for your rating'); onSaved() }
    catch (e) { setError(errorText(e)); setSaving(false) }
  }
  return (
    <Modal title="Rate this class" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="ui-modal-body" style={{ display: 'grid', gap: 16 }}>
          <p className="ui-card-sub">{session.title}. Your trainer sees the rating and comment without your name.</p>
          {error && <div className="ui-alert is-danger" role="alert">{error}</div>}
          <div role="group" aria-label="Rating" style={{ display: 'flex', gap: 6, color: 'var(--gold)' }}>
            {[1, 2, 3, 4, 5].map(n => <button type="button" key={n} aria-label={`${n} star${n === 1 ? '' : 's'}`} aria-pressed={rating === n} onClick={() => setRating(n)} style={{ padding: 4 }}><Star size={30} fill={n <= rating ? 'currentColor' : 'none'} /></button>)}
          </div>
          <label className="ui-field"><span className="ui-label">Comment (optional)</span><textarea className="ui-textarea" maxLength={1000} value={comment} onChange={e => setComment(e.target.value)} /></label>
        </div>
        <div className="ui-modal-foot"><button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button><button className="ui-btn ui-btn-primary" disabled={!rating || saving}>{saving ? 'Saving…' : 'Submit rating'}</button></div>
      </form>
    </Modal>
  )
}

export default function StudentClassesPage() {
  const [batches, setBatches] = useState<any[] | null>(null)
  const [error, setError] = useState('')
  const [rating, setRating] = useState<any>(null)
  const load = useCallback(() => {
    setError('')
    api.get('/student/classes').then(r => setBatches(r.data)).catch(e => setError(errorText(e, 'Could not load your classes.')))
  }, [])
  useEffect(() => { load() }, [load])

  return (
    <div className="portal-page"><StudentReferenceShell />
      <main id="student-main" tabIndex={-1} className="portal-main">
        <div className="portal-page-heading"><div><p className="portal-eyebrow">Schedule</p><h1>My Classes</h1><p>Your class schedule and attendance.</p></div></div>
        {error ? <div role="alert" className="portal-error">{error}<button onClick={load} className="portal-button secondary">Try again</button></div>
          : !batches ? <Loading label="Loading your classes" />
          : batches.length === 0 ? <EmptyState icon={CalendarDays} title="You are not in a batch yet">Your class schedule appears here once your college adds you to a batch.</EmptyState>
          : batches.map(batch => {
            const taken = batch.sessions.filter((s: any) => s.attendance && s.status !== 'CANCELLED')
            const attended = taken.filter((s: any) => s.attendance !== 'ABSENT').length
            return (
              <section key={batch.id} className="ui-section" aria-label={batch.name}>
                <div className="ui-section-head"><div><h2 className="ui-section-title">{batch.name}</h2>
                  <p className="ui-section-sub">{batch.trainerName ? `Trainer: ${batch.trainerName}` : 'Trainer to be announced'}{batch.courseId && <> · <Link href={`/dashboard/student/courses/${batch.courseId}`}>{batch.courseTitle}</Link></>}</p></div>
                  <div style={{ textAlign: 'right' }}><strong className="ui-num" style={{ fontSize: 22 }}>{taken.length ? `${Math.round((attended / taken.length) * 100)}%` : '–'}</strong><p className="ui-hint">{taken.length ? `${attended} of ${taken.length} classes attended` : 'No attendance yet'}</p></div></div>
                {batch.sessions.length === 0 ? <div className="portal-empty"><p>No classes scheduled yet.</p></div> : (
                  <div className="ui-table-wrap"><table className="ui-table">
                    <thead><tr><th>Class</th><th>Status</th><th>Attendance</th><th>Your rating</th></tr></thead>
                    <tbody>{batch.sessions.map((s: any) => (
                      <tr key={s.id}>
                        <td style={{ minWidth: 200 }}><strong>{s.title}</strong><br /><span className="ui-muted">{formatDateTime(s.startsAt)} · {s.durationMinutes} min</span></td>
                        <td>{s.status === 'SCHEDULED' && s.meetingLink ? <a className="ui-btn ui-btn-sm ui-btn-primary" href={s.meetingLink} target="_blank" rel="noopener noreferrer"><Video />Join class</a> : <StatusBadge status={s.status} />}</td>
                        <td>{s.attendance ? <StatusBadge status={ATTENDANCE[s.attendance][0]} label={ATTENDANCE[s.attendance][1]} /> : <span className="ui-muted">–</span>}</td>
                        <td>{s.status === 'COMPLETED' && s.attendance && s.attendance !== 'ABSENT'
                          ? <button className="ui-btn ui-btn-sm ui-btn-ghost" aria-label={`Rate ${s.title}`} onClick={() => setRating(s)}>{s.myRating ? <><Stars value={s.myRating} />Edit</> : <><Star />Rate class</>}</button> : <span className="ui-muted">–</span>}</td>
                      </tr>))}</tbody>
                  </table></div>)}
              </section>)
          })}
      </main>
      {rating && <RateDialog session={rating} onClose={() => setRating(null)} onSaved={() => { setRating(null); load() }} />}
    </div>
  )
}
