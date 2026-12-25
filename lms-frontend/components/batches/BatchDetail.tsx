'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, CalendarDays, CheckCircle2, ClipboardCheck, Pencil, Plus, Star, Trash2, Users, Video } from 'lucide-react'
import Sidebar from '@/components/layout/Sidebar'
import Navbar from '@/components/layout/Navbar'
import { EmptyState, Loading, PageHeader, Stat, StatusBadge } from '@/components/ui'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import BatchAssignments from './BatchAssignments'
import BatchForm from './BatchForm'
import BatchNotes from './BatchNotes'
import BatchPolls from './BatchPolls'
import BatchPortfolios from './BatchPortfolios'
import BatchStudents from './BatchStudents'
import { AttendanceDialog, FeedbackDialog, Session, SessionForm } from './SessionDialogs'
import { errorText, formatDateTime, StaffRole, useRoleGate } from './shared'

type Dialog = { kind: 'edit-batch' | 'new-class' } | { kind: 'edit-class' | 'attendance' | 'feedback'; session: Session } | null
const TABS = [['classes', 'Classes'], ['students', 'Students'], ['assignments', 'Assignments'], ['notes', 'Notes'], ['polls', 'Polls'], ['portfolios', 'Portfolios']] as const

export default function BatchDetail({ role, id }: { role: StaffRole; id: number }) {
  const allowed = useRoleGate(role)
  const router = useRouter()
  const base = `/dashboard/${role.toLowerCase()}/batches`
  const [batch, setBatch] = useState<any>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('classes')
  const [dialog, setDialog] = useState<Dialog>(null)

  const load = useCallback(() => {
    api.get(`/batches/${id}`).then(r => { setBatch(r.data); setError('') }).catch(e => setError(errorText(e, 'Could not load this batch.')))
  }, [id])
  useEffect(() => { if (allowed) load() }, [allowed, load])
  const close = () => setDialog(null)
  const saved = () => { close(); load() }

  const removeBatch = async () => {
    if (!confirm(`Delete "${batch.name}"? Its classes, attendance, ratings and polls are deleted too. This cannot be undone.`)) return
    try { await api.delete(`/batches/${id}`); toast.success('Batch deleted'); router.push(base) } catch (e) { toast.error(errorText(e)) }
  }
  const removeClass = async (session: Session) => {
    if (!confirm(`Delete "${session.title}"? Its attendance and ratings are deleted too.`)) return
    try { await api.delete(`/batches/sessions/${session.id}`); toast.success('Class deleted'); load() } catch (e) { toast.error(errorText(e)) }
  }

  const sessions: Session[] = batch?.sessions || []
  const counted = sessions.filter(s => s.status !== 'CANCELLED')
  const marked = counted.reduce((n, s) => n + s.marked, 0), attended = counted.reduce((n, s) => n + s.attended, 0)
  const ratings = counted.reduce((n, s) => n + s.ratingCount, 0)
  const average = ratings ? counted.reduce((n, s) => n + (s.rating || 0) * s.ratingCount, 0) / ratings : null

  return (
    <div className="min-h-screen bg-mesh">
      <Sidebar role={role} />
      <Navbar title="Batches" />
      <main className="page-content">
        <Link href={base} className="ui-back"><ArrowLeft />All batches</Link>
        {error ? <div className="ui-alert is-danger" role="alert">{error}</div> : !batch ? <Loading label="Loading batch" /> : <>
          <PageHeader eyebrow={batch.collegeName} title={batch.name}
            description={[batch.trainerName ? `Trainer: ${batch.trainerName}` : 'No trainer assigned', batch.courseTitle].filter(Boolean).join(' · ')}
            actions={<><button className="ui-btn ui-btn-secondary" onClick={() => setDialog({ kind: 'edit-batch' })}><Pencil />Edit</button><button className="ui-btn ui-btn-danger" onClick={removeBatch}><Trash2 />Delete</button></>} />
          <div className="ui-grid-sm" style={{ marginBottom: 24 }}>
            <Stat label="Students" value={batch.students.length} icon={Users} />
            <Stat label="Classes completed" value={`${counted.filter(s => s.status === 'COMPLETED').length} / ${counted.length}`} icon={CheckCircle2} tone="success" />
            <Stat label="Attendance" value={marked ? `${Math.round((attended / marked) * 100)}%` : '–'} icon={ClipboardCheck} />
            <Stat label="Average rating" value={average ? average.toFixed(1) : '–'} hint={ratings ? `${ratings} rating${ratings === 1 ? '' : 's'}` : 'No ratings yet'} icon={Star} tone="gold" />
          </div>
          <div className="ui-tabs" role="tablist" aria-label="Batch sections" style={{ marginBottom: 24 }}>
            {TABS.map(([key, label]) => <button key={key} role="tab" aria-selected={tab === key} className="ui-tab" onClick={() => setTab(key)}>{label}</button>)}
          </div>
          {tab === 'classes' && <section>
            <div className="ui-section-head"><h2 className="ui-section-title">Class schedule</h2><button className="ui-btn ui-btn-primary" onClick={() => setDialog({ kind: 'new-class' })}><Plus />Schedule class</button></div>
            {sessions.length === 0 ? <EmptyState icon={CalendarDays} title="No classes scheduled">Schedule the first class for this batch.</EmptyState> : (
              <div className="ui-table-wrap"><table className="ui-table">
                <thead><tr><th>Class</th><th>Status</th><th>Attendance</th><th>Rating</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>{sessions.map(s => (
                  <tr key={s.id}>
                    <td style={{ minWidth: 200 }}><strong>{s.title}</strong><br /><span className="ui-muted">{formatDateTime(s.startsAt)} · {s.durationMinutes} min</span></td>
                    <td><StatusBadge status={s.status} /></td>
                    <td className="ui-num">{s.marked ? `${s.attended} of ${s.marked}` : <span className="ui-muted">Not taken</span>}</td>
                    <td>{s.ratingCount ? <button className="ui-btn ui-btn-sm ui-btn-ghost" onClick={() => setDialog({ kind: 'feedback', session: s })}><Star />{s.rating?.toFixed(1)} ({s.ratingCount})</button> : <span className="ui-muted">None</span>}</td>
                    <td><div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      {s.meetingLink && s.status === 'SCHEDULED' && <a className="ui-icon-btn" href={s.meetingLink} target="_blank" rel="noopener noreferrer" aria-label={`Join ${s.title}`}><Video /></a>}
                      {s.status !== 'CANCELLED' && <button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => setDialog({ kind: 'attendance', session: s })}>Attendance</button>}
                      <button className="ui-icon-btn" aria-label={`Edit ${s.title}`} onClick={() => setDialog({ kind: 'edit-class', session: s })}><Pencil /></button>
                      <button className="ui-icon-btn is-danger" aria-label={`Delete ${s.title}`} onClick={() => removeClass(s)}><Trash2 /></button>
                    </div></td>
                  </tr>))}</tbody>
              </table></div>)}
          </section>}
          {tab === 'students' && <BatchStudents batchId={id} batchName={batch.name} students={batch.students} onChange={load} />}
          {tab === 'assignments' && <BatchAssignments role={role} batchId={id} />}
          {tab === 'notes' && <BatchNotes batchId={id} />}
          {tab === 'portfolios' && <BatchPortfolios batchId={id} />}
          {tab === 'polls' && <BatchPolls batchId={id} />}
        </>}
      </main>
      {dialog?.kind === 'edit-batch' && <BatchForm role={role} batch={batch} onClose={close} onSaved={saved} />}
      {dialog?.kind === 'new-class' && <SessionForm batchId={id} onClose={close} onSaved={saved} />}
      {dialog?.kind === 'edit-class' && <SessionForm batchId={id} session={dialog.session} onClose={close} onSaved={saved} />}
      {dialog?.kind === 'attendance' && <AttendanceDialog session={dialog.session} onClose={close} onSaved={saved} />}
      {dialog?.kind === 'feedback' && <FeedbackDialog session={dialog.session} onClose={close} />}
    </div>
  )
}
