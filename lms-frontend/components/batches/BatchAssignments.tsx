'use client'
import { FormEvent, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, ClipboardList, Download, Pencil, Plus, Trash2 } from 'lucide-react'
import { Choices, kindLabel } from '@/components/assignments/shared'
import { ResultBadge } from '@/components/assignments/CodeSolver'
import { EmptyState, Loading, StatusBadge } from '@/components/ui'
import { api } from '@/lib/api'
import { downloadCsv } from '@/lib/csv'
import { toast } from '@/lib/toast'
import { errorText, formatDateTime, Modal, StaffRole, toLocalInput } from './shared'

function AssignmentForm({ role, batchId, assignment, onClose, onSaved }: { role: StaffRole; batchId: number; assignment?: any; onClose: () => void; onSaved: () => void }) {
  const [sets, setSets] = useState<any[] | null>(null)
  const [form, setForm] = useState({ title: assignment?.title || '', description: assignment?.description || '', dueAt: assignment ? toLocalInput(assignment.dueAt) : '', setId: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (!assignment) api.get('/question-sets').then(r => setSets(r.data.filter((s: any) => s.questionCount))).catch(e => setError(errorText(e, 'Could not load question sets.'))) }, [assignment])
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }))
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError('')
    const body = { title: form.title, description: form.description, dueAt: new Date(form.dueAt).toISOString() }
    try { await (assignment ? api.put(`/batches/assignments/${assignment.id}`, body) : api.post(`/batches/${batchId}/assignments`, { ...body, setId: Number(form.setId) })); toast.success(assignment ? 'Assignment updated' : 'Assignment given to the batch'); onSaved() }
    catch (e) { setError(errorText(e)); setSaving(false) }
  }
  return (
    <Modal title={assignment ? 'Edit assignment' : 'New assignment'} onClose={onClose}>
      <form onSubmit={submit}><div className="ui-modal-body" style={{ display: 'grid', gap: 16 }}>
        {error && <div className="ui-alert is-danger" role="alert">{error}</div>}
        {!assignment && (sets?.length === 0 ? <div className="ui-alert is-info"><span>You have no question sets yet. <Link href={`/dashboard/${role.toLowerCase()}/question-sets`}>Create one first</Link>.</span></div> :
          <label className="ui-field"><span className="ui-label">Question set<span className="req">*</span></span><select className="ui-select" required value={form.setId} onChange={set('setId')}><option value="">{sets ? 'Select a set' : 'Loading…'}</option>{sets?.map(s => <option key={s.id} value={s.id}>{s.name} ({s.questionCount})</option>)}</select></label>)}
        <label className="ui-field"><span className="ui-label">Title<span className="req">*</span></span><input className="ui-input" required maxLength={200} value={form.title} onChange={set('title')} /></label>
        <label className="ui-field"><span className="ui-label">Due<span className="req">*</span></span><input className="ui-input" type="datetime-local" required value={form.dueAt} onChange={set('dueAt')} /><span className="ui-hint">Students see the MCQ answers after this time.</span></label>
        <label className="ui-field"><span className="ui-label">Instructions</span><textarea className="ui-textarea" maxLength={2000} value={form.description} onChange={set('description')} /></label>
      </div><div className="ui-modal-foot"><button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button><button className="ui-btn ui-btn-primary" disabled={saving}>{saving ? 'Saving…' : assignment ? 'Save changes' : 'Give assignment'}</button></div></form>
    </Modal>
  )
}

function StudentWork({ assignmentId, student, onClose }: { assignmentId: number; student: any; onClose: () => void }) {
  const [work, setWork] = useState<any[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { api.get(`/batches/assignments/${assignmentId}/students/${student.id}`).then(r => setWork(r.data)).catch(e => setError(errorText(e, 'Could not load this work.'))) }, [assignmentId, student.id])
  return (
    <Modal title={`${student.name}: ${student.percent}%`} onClose={onClose} wide><div className="ui-modal-body" style={{ display: 'grid', gap: 22, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {error && <div className="ui-alert is-danger" role="alert">{error}</div>}{!work && !error && <Loading />}
      {work?.map((w, i) => <section key={w.id} style={{ display: 'grid', gap: 10, gridTemplateColumns: 'minmax(0, 1fr)' }}><h3 className="ui-label">{i + 1}. {w.title}</h3>
        {!w.submittedAt ? <p className="ui-muted">Not answered</p> : w.type === 'PQ' ? <><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><ResultBadge status={w.status} />{w.total > 0 && <span className="ui-num">{w.passed} of {w.total} tests</span>}<span className="ui-hint">{w.language}</span></div><pre style={{ margin: 0, padding: 14, overflow: 'auto', maxHeight: 320, borderRadius: 8, background: 'var(--bg-raised)', fontSize: 13 }}>{w.code}</pre></>
          : <Choices name={`Answer ${i + 1}`} options={w.options} selected={w.selected} correctIndex={w.correctIndex} />}</section>)}
    </div></Modal>
  )
}

function Report({ id, onBack }: { id: number; onBack: () => void }) {
  const [report, setReport] = useState<any>(null)
  const [error, setError] = useState('')
  const [student, setStudent] = useState<any>(null)
  useEffect(() => { api.get(`/batches/assignments/${id}/report`).then(r => setReport(r.data)).catch(e => setError(errorText(e, 'Could not load the report.'))) }, [id])
  const show = (s: any) => !s ? '–' : s.score === null ? 'Pending' : `${Math.round(s.score * 100)}%`
  return (
    <section><button className="ui-back" onClick={onBack}><ArrowLeft />All assignments</button>
      {error ? <div className="ui-alert is-danger" role="alert">{error}</div> : !report ? <Loading label="Loading report" /> : <>
        <div className="ui-section-head"><div><h2 className="ui-section-title">{report.title}</h2><p className="ui-section-sub">Best result for code, last answer for MCQ. Select a student to see their work.</p></div>
          <button className="ui-btn ui-btn-secondary" onClick={() => downloadCsv(`assignment-${report.title}`, [['Name', 'Email', 'Registration number', 'Score %', ...report.questions.map((q: any) => q.title)], ...report.students.map((s: any) => [s.name, s.email, s.registrationNumber, s.percent, ...s.scores.map((x: any) => x && x.score !== null ? Math.round(x.score * 100) : '')])])}><Download />Download report</button></div>
        <div className="ui-table-wrap"><table className="ui-table"><thead><tr><th>Student</th><th className="num">Score</th>{report.questions.map((q: any, i: number) => <th key={q.id} className="num" title={q.title}>Q{i + 1} {kindLabel(q.type)}</th>)}</tr></thead>
          <tbody>{report.students.map((s: any) => <tr key={s.id}><td><button className="ui-btn ui-btn-sm ui-btn-ghost" onClick={() => setStudent(s)}>{s.name}</button></td><td className="num"><strong>{s.percent}%</strong></td>{s.scores.map((x: any, i: number) => <td key={i} className="num">{show(x)}</td>)}</tr>)}</tbody></table></div>
      </>}
      {student && <StudentWork assignmentId={id} student={student} onClose={() => setStudent(null)} />}
    </section>
  )
}

export default function BatchAssignments({ role, batchId }: { role: StaffRole; batchId: number }) {
  const [items, setItems] = useState<any[] | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState<{ assignment?: any } | null>(null)
  const [report, setReport] = useState<number | null>(null)
  const load = useCallback(() => { api.get(`/batches/${batchId}/assignments`).then(r => { setItems(r.data); setError('') }).catch(e => setError(errorText(e, 'Could not load assignments.'))) }, [batchId])
  useEffect(() => { load() }, [load])
  const remove = async (a: any) => {
    if (!confirm(`Delete "${a.title}"? All student submissions for it are deleted too.`)) return
    try { await api.delete(`/batches/assignments/${a.id}`); toast.success('Assignment deleted'); load() } catch (e) { toast.error(errorText(e)) }
  }
  if (report) return <Report id={report} onBack={() => { setReport(null); load() }} />
  return (
    <section>
      <div className="ui-section-head"><h2 className="ui-section-title">Assignments</h2><button className="ui-btn ui-btn-primary" onClick={() => setForm({})}><Plus />New assignment</button></div>
      {error ? <div className="ui-alert is-danger" role="alert">{error}</div> : !items ? <Loading label="Loading assignments" /> : items.length === 0 ? <EmptyState icon={ClipboardList} title="No assignments yet">Give this batch a question set with a due date. Answers are graded automatically.</EmptyState> : (
        <div className="ui-table-wrap"><table className="ui-table"><thead><tr><th>Assignment</th><th>Status</th><th className="num">Started</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{items.map(a => <tr key={a.id}><td style={{ minWidth: 200 }}><strong>{a.title}</strong><br /><span className="ui-muted">{a.questionCount} question{a.questionCount === 1 ? '' : 's'} · Due {formatDateTime(a.dueAt)}</span></td>
            <td>{new Date(a.dueAt) > new Date() ? <StatusBadge status="ACTIVE" label="Open" /> : <StatusBadge status="COMPLETED" label="Closed" />}</td><td className="num">{a.startedCount} of {a.studentCount}</td>
            <td><div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}><button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => setReport(a.id)}>Results</button><button className="ui-icon-btn" aria-label={`Edit ${a.title}`} onClick={() => setForm({ assignment: a })}><Pencil /></button><button className="ui-icon-btn is-danger" aria-label={`Delete ${a.title}`} onClick={() => remove(a)}><Trash2 /></button></div></td></tr>)}</tbody></table></div>)}
      {form && <AssignmentForm role={role} batchId={batchId} assignment={form.assignment} onClose={() => setForm(null)} onSaved={() => { setForm(null); load() }} />}
    </section>
  )
}
