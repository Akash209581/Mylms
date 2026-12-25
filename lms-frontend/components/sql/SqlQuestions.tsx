'use client'
import { FormEvent, useEffect, useState } from 'react'
import { Database, Pencil, Plus, Trash2 } from 'lucide-react'
import Sidebar from '@/components/layout/Sidebar'
import Navbar from '@/components/layout/Navbar'
import { Difficulty } from '@/components/assignments/shared'
import { errorText, Modal, StaffRole, useRoleGate } from '@/components/batches/shared'
import { ErrorBox, useApi } from '@/components/campus/shared'
import { EmptyState, Loading, PageHeader } from '@/components/ui'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'

const EMPTY = { title: '', description: '', difficulty: 'EASY', setupSql: '', hiddenSetupSql: '', solutionSql: '', orderMatters: false }

function QuestionForm({ id, onClose, onSaved }: { id?: number; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<typeof EMPTY | null>(id ? null : EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (id) api.get(`/sql-questions/${id}`).then(({ data: { id: _id, ...rest } }) => setForm({ ...rest, hiddenSetupSql: rest.hiddenSetupSql || '' })).catch(e => setError(errorText(e, 'Could not load this question.'))) }, [id])
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm(f => f && ({ ...f, [key]: e.target.value }))
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError('')
    try { await (id ? api.put(`/sql-questions/${id}`, form) : api.post('/sql-questions', form)); toast.success('SQL question saved'); onSaved() } catch (e) { setError(errorText(e)); setSaving(false) }
  }
  const sql = (key: 'setupSql' | 'hiddenSetupSql' | 'solutionSql', label: string, hint: string, rows: number, placeholder: string) => (
    <label className="ui-field"><span className="ui-label">{label}{key !== 'hiddenSetupSql' && <span className="req">*</span>}</span>
      <textarea className="ui-textarea" style={{ fontFamily: 'monospace', fontSize: 13 }} spellCheck={false} rows={rows} required={key !== 'hiddenSetupSql'} placeholder={placeholder} value={form![key]} onChange={set(key)} /><span className="ui-hint">{hint}</span></label>)
  return (
    <Modal title={id ? 'Edit SQL question' : 'Add SQL question'} onClose={onClose} wide><form onSubmit={submit}><div className="ui-modal-body" style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {error && <ErrorBox text={error} />}{!form ? !error && <Loading /> : <>
        <div className="ui-form-grid"><label className="ui-field"><span className="ui-label">Title<span className="req">*</span></span><input className="ui-input" required maxLength={200} value={form.title} onChange={set('title')} /></label>
          <label className="ui-field"><span className="ui-label">Difficulty</span><select className="ui-select" value={form.difficulty} onChange={set('difficulty')}><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option></select></label></div>
        <label className="ui-field"><span className="ui-label">Question<span className="req">*</span></span><textarea className="ui-textarea" required maxLength={10000} rows={3} value={form.description} onChange={set('description')} /></label>
        {sql('setupSql', 'Tables and data', 'Students can see this. It uses SQLite.', 6, "CREATE TABLE employees (id INTEGER, name TEXT, salary INTEGER);\nINSERT INTO employees VALUES (1, 'Asha', 50000);")}
        {sql('solutionSql', 'Correct query', 'Students never see this. It is tested when you save.', 3, 'SELECT name FROM employees WHERE salary > 40000;')}
        {sql('hiddenSetupSql', 'Hidden data (recommended)', 'The same tables with different rows. It catches answers that just type out the expected result.', 5, 'Same CREATE TABLE lines, different INSERT rows')}
        <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 14 }}><input type="checkbox" checked={form.orderMatters} onChange={e => setForm(f => f && ({ ...f, orderMatters: e.target.checked }))} />Rows must be in the same order as the correct query</label></>}
    </div><div className="ui-modal-foot"><button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button><button className="ui-btn ui-btn-primary" disabled={saving || !form}>{saving ? 'Testing and saving…' : 'Save question'}</button></div></form></Modal>
  )
}

export default function SqlQuestions({ role }: { role: StaffRole }) {
  const allowed = useRoleGate(role)
  const { data: questions, error, load } = useApi<any[]>(allowed ? '/sql-questions' : null, 'Could not load SQL questions.')
  const [form, setForm] = useState<{ id?: number } | null>(null)
  const remove = async (q: any) => {
    if (!confirm(`Delete "${q.title}"? Student answers to it are deleted too.`)) return
    try { await api.delete(`/sql-questions/${q.id}`); toast.success('SQL question deleted'); load() } catch (e) { toast.error(errorText(e)) }
  }
  return (
    <div className="min-h-screen bg-mesh"><Sidebar role={role} /><Navbar title="SQL Questions" /><main className="page-content">
      <PageHeader eyebrow="Teaching" title="SQL Questions" description="Students practise these with instant checking." actions={<button className="ui-btn ui-btn-primary" onClick={() => setForm({})}><Plus />Add question</button>} />
      {error ? <ErrorBox text={error} /> : !questions ? <Loading label="Loading SQL questions" /> : questions.length === 0 ? <EmptyState icon={Database} title="No SQL questions yet">Add tables, some data and the correct query. Checking is automatic.</EmptyState> : (
        <div className="ui-table-wrap"><table className="ui-table"><thead><tr><th>Question</th><th>Difficulty</th><th className="num">Solved by</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{questions.map(q => <tr key={q.id}>
          <td style={{ minWidth: 200 }}><strong>{q.title}</strong><br /><span className="ui-muted">{q.shared ? 'All colleges' : q.collegeName}</span></td><td><Difficulty value={q.difficulty} /></td><td className="num">{q.solvedBy}</td>
          <td>{q.canEdit && <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}><button className="ui-icon-btn" aria-label={`Edit ${q.title}`} onClick={() => setForm({ id: q.id })}><Pencil /></button><button className="ui-icon-btn is-danger" aria-label={`Delete ${q.title}`} onClick={() => remove(q)}><Trash2 /></button></div>}</td></tr>)}</tbody></table></div>)}
    </main>{form && <QuestionForm id={form.id} onClose={() => setForm(null)} onSaved={() => { setForm(null); load() }} />}</div>
  )
}
