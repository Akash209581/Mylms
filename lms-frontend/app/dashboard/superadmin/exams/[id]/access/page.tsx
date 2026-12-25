'use client'
import { FormEvent, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Copy, RefreshCw, Search, Users } from 'lucide-react'
import Sidebar from '@/components/layout/Sidebar'
import Navbar from '@/components/layout/Navbar'
import { EmptyState, Loading, PageHeader, Stat, StatusBadge } from '@/components/ui'
import { errorText, formatDateTime, Modal } from '@/components/batches/shared'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'

type Action = 'REOPEN' | 'START_OVER' | 'ALLOW_LATE'
const ACTIONS: Record<Action, [string, string]> = {
  REOPEN: ['Reopen the attempt', 'Keeps their answers and gives extra time. Tab-switch count restarts at zero.'],
  START_OVER: ['Start over', 'Removes this attempt so they can begin again. A copy is kept in the records.'],
  ALLOW_LATE: ['Allow late entry', 'Lets them start even though the entry window has closed.'],
}
const DONE: Record<Action, string> = { REOPEN: 'Reopened', START_OVER: 'Started over', ALLOW_LATE: 'Late entry allowed' }
const REASONS: Record<string, string> = { TAB_SWITCH: 'Submitted automatically: too many tab switches', TIMER: 'Submitted automatically: time ran out' }

function ResetDialog({ exam, student, onClose, onDone }: { exam: any; student: any; onClose: () => void; onDone: () => void }) {
  const running = ['LIVE', 'SCHEDULED'].includes(exam.status)
  const options: Action[] = [
    ...(student.attemptId ? ['REOPEN' as const] : []),
    ...(student.attemptId && running ? ['START_OVER' as const] : []),
    ...(!student.attemptId && running && exam.entryWindowMinutes && !student.lateEntryAllowed ? ['ALLOW_LATE' as const] : []),
  ]
  const [action, setAction] = useState<Action>(options[0])
  const [minutes, setMinutes] = useState('15')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError('')
    try { await api.post(`/exams/${exam.id}/students/${student.id}/reset`, { action, reason, ...(action === 'REOPEN' ? { extraMinutes: Number(minutes) } : {}) }); toast.success(`${DONE[action]} for ${student.name}`); onDone() }
    catch (e) { setError(errorText(e)); setSaving(false) }
  }
  return (
    <Modal title={student.name} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="ui-modal-body" style={{ display: 'grid', gap: 16 }}>
          {error && <div className="ui-alert is-danger" role="alert">{error}</div>}
          {options.map(o => <label key={o} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}><input type="radio" name="action" checked={action === o} onChange={() => setAction(o)} style={{ marginTop: 4 }} /><span><span className="ui-label" style={{ display: 'block' }}>{ACTIONS[o][0]}</span><span className="ui-hint">{ACTIONS[o][1]}</span></span></label>)}
          {action === 'REOPEN' && <label className="ui-field"><span className="ui-label">Minutes from now<span className="req">*</span></span><input className="ui-input" type="number" required min={1} max={360} value={minutes} onChange={e => setMinutes(e.target.value)} /></label>}
          {action !== 'ALLOW_LATE' && student.status && student.status !== 'IN_PROGRESS' && exam.showResults && <div className="ui-alert is-warning">Results are visible for this exam, so this student may have already seen their result and the answers.</div>}
          <label className="ui-field"><span className="ui-label">Reason<span className="req">*</span></span><textarea className="ui-textarea" required maxLength={500} value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Power cut in the lab" /><span className="ui-hint">Saved with your name.</span></label>
        </div>
        <div className="ui-modal-foot"><button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button><button className={`ui-btn ${action === 'START_OVER' ? 'ui-btn-danger' : 'ui-btn-primary'}`} disabled={saving}>{saving ? 'Saving…' : ACTIONS[action][0]}</button></div>
      </form>
    </Modal>
  )
}

export default function ExamAccessPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const [role, setRole] = useState('')
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [student, setStudent] = useState<any>(null)
  const load = useCallback(() => api.get(`/exams/${params.id}/access`).then(r => { setData(r.data); setError('') }).catch(e => setError(errorText(e, 'Could not load this exam.'))), [params.id])
  useEffect(() => {
    let user = null
    try { user = JSON.parse(localStorage.getItem('user') || 'null') } catch { /* treated as signed out */ }
    if (!user) { router.replace('/login'); return }
    if (user.role === 'STUDENT') { router.replace('/dashboard/student'); return }
    setRole(user.role); load()
  }, [load, router])

  const exam = data?.exam, all: any[] = data?.students || []
  const running = ['LIVE', 'SCHEDULED'].includes(exam?.status)
  const term = search.trim().toLowerCase()
  const shown = all.filter(s => [s.name, s.email, s.registrationNumber].some(v => v?.toLowerCase().includes(term)))
  const canAct = (s: any) => s.attemptId || (running && exam.entryWindowMinutes && !s.lateEntryAllowed)
  const copyKey = () => navigator.clipboard.writeText(exam.examKey).then(() => toast.success('Exam key copied')).catch(() => toast.error('Could not copy the key'))

  return (
    <div className="min-h-screen bg-mesh"><Sidebar role={role || 'SUPERADMIN'} /><Navbar title="Exam attempts" />
      <main className="page-content">
        <Link href="/dashboard/superadmin/exams" className="ui-back"><ArrowLeft />All exams</Link>
        {error ? <div className="ui-alert is-danger" role="alert">{error}</div> : !data ? <Loading label="Loading attempts" /> : <>
          <PageHeader eyebrow="Attempts" title={exam.title} description={exam.entryWindowMinutes && exam.startAt ? `Entry closes ${formatDateTime(new Date(new Date(exam.startAt).getTime() + exam.entryWindowMinutes * 60000).toISOString())}` : 'See who has started and help students who had a problem.'}
            actions={<>{exam.examKey && <button className="ui-btn ui-btn-secondary" onClick={copyKey}><Copy />Key: <span className="ui-num" style={{ fontFamily: 'monospace' }}>{exam.examKey}</span></button>}<button className="ui-btn ui-btn-secondary" onClick={load}><RefreshCw />Refresh</button></>} />
          <div className="ui-grid-sm" style={{ marginBottom: 24 }}><Stat label="Assigned" value={all.length} /><Stat label="Writing now" value={all.filter(s => s.status === 'IN_PROGRESS').length} /><Stat label="Submitted" value={all.filter(s => s.status && s.status !== 'IN_PROGRESS').length} /><Stat label="Not started" value={all.filter(s => !s.status).length} /></div>
          {all.length === 0 ? <EmptyState icon={Users} title="No students assigned">Assign students to this exam first.</EmptyState> : <>
            <div className="ui-toolbar"><div className="ui-input-icon"><Search /><input className="ui-input" aria-label="Search students" placeholder="Name, email or registration number" value={search} onChange={e => setSearch(e.target.value)} /></div></div>
            <div className="ui-table-wrap"><table className="ui-table"><thead><tr><th>Student</th><th>Status</th><th className="num">Score</th><th className="num">Tab switches</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{shown.map(s => <tr key={s.id}>
                <td style={{ minWidth: 200 }}><strong>{s.name}</strong><br /><span className="ui-muted">{s.registrationNumber || s.email}</span></td>
                <td style={{ minWidth: 220 }}>{s.status ? <StatusBadge status={s.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'SUBMITTED'} label={s.status === 'IN_PROGRESS' ? 'Writing' : 'Submitted'} /> : <span className="ui-muted">Not started{s.lateEntryAllowed ? ', may enter late' : ''}</span>}
                  {s.status && <p className="ui-hint" style={{ marginTop: 4 }}>{s.status === 'IN_PROGRESS' ? `Until ${formatDateTime(s.deadlineAt)}` : REASONS[s.autoSubmittedReason] || (s.endedAt && formatDateTime(s.endedAt))}</p>}
                  {s.resets.map((r: any) => <p key={r.id} className="ui-hint" style={{ marginTop: 4, overflowWrap: 'anywhere' }}>{DONE[r.action as Action]} by {r.byName || 'a former user'}, {formatDateTime(r.createdAt)}: {r.reason}</p>)}</td>
                <td className="num">{s.totalScore ?? '–'}</td><td className="num">{s.status ? s.tabSwitchCount : '–'}</td>
                <td className="num">{canAct(s) && <button className="ui-btn ui-btn-sm ui-btn-secondary" aria-label={`Help ${s.name}`} onClick={() => setStudent(s)}>{s.attemptId ? 'Reset' : 'Let in late'}</button>}</td></tr>)}</tbody></table></div>
            {shown.length === 0 && <p className="ui-muted" style={{ marginTop: 16 }}>No students match.</p>}</>}
        </>}
      </main>
      {student && <ResetDialog exam={exam} student={student} onClose={() => setStudent(null)} onDone={() => { setStudent(null); load() }} />}
    </div>
  )
}
