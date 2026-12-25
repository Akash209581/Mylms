'use client'
import { FormEvent, useCallback, useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, ListChecks, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import Sidebar from '@/components/layout/Sidebar'
import Navbar from '@/components/layout/Navbar'
import { EmptyState, Loading, PageHeader } from '@/components/ui'
import { errorText, Modal, StaffRole, useRoleGate } from '@/components/batches/shared'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { Difficulty, DIFFICULTIES, kindLabel } from './shared'

type Question = { id: number; type: string; title: string; difficulty: string; topicNames: string }

function SetForm({ setId, readOnly, onClose, onSaved }: { setId?: number; readOnly?: boolean; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('')
  const [chosen, setChosen] = useState<Question[] | null>(setId ? null : [])
  const [filter, setFilter] = useState({ kind: '', difficulty: '', search: '' })
  const [page, setPage] = useState(1)
  const [found, setFound] = useState<{ items: Question[]; total: number; pageSize: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { if (setId) api.get(`/question-sets/${setId}`).then(r => { setName(r.data.name); setChosen(r.data.questions) }).catch(e => setError(errorText(e, 'Could not load this set.'))) }, [setId])
  useEffect(() => {
    if (readOnly) return
    let active = true
    const params = { page, ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)) }
    const timer = setTimeout(() => api.get('/question-sets/questions', { params }).then(r => { if (active) setFound(r.data) }).catch(e => { if (active) setError(errorText(e, 'Could not load questions.')) }), 300)
    return () => { active = false; clearTimeout(timer) }
  }, [filter, page, readOnly])
  const setF = (key: keyof typeof filter) => (e: { target: { value: string } }) => { setFilter(f => ({ ...f, [key]: e.target.value })); setPage(1) }
  const move = (i: number, by: number) => setChosen(list => { const next = [...(list || [])]; const [item] = next.splice(i, 1); next.splice(i + by, 0, item); return next })
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError('')
    const body = { name, questionIds: (chosen || []).map(q => q.id) }
    try { await (setId ? api.put(`/question-sets/${setId}`, body) : api.post('/question-sets', body)); toast.success('Question set saved'); onSaved() }
    catch (e) { setError(errorText(e)); setSaving(false) }
  }
  const line = (q: Question, action: React.ReactNode) => (
    <li key={q.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
      <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={q.title}>{q.title}</div><span className="ui-hint">{kindLabel(q.type)} · {q.topicNames}</span></div>
      <Difficulty value={q.difficulty} />{action}
    </li>)
  const pages = found ? Math.max(1, Math.ceil(found.total / found.pageSize)) : 1

  return (
    <Modal title={readOnly ? 'Question set' : setId ? 'Edit question set' : 'Create question set'} onClose={onClose} wide>
      <form onSubmit={submit}>
        <div className="ui-modal-body" style={{ display: 'grid', gap: 18, gridTemplateColumns: 'minmax(0, 1fr)' }}>
          {error && <div className="ui-alert is-danger" role="alert">{error}</div>}
          <label className="ui-field"><span className="ui-label">Name<span className="req">*</span></span><input className="ui-input" required readOnly={readOnly} maxLength={200} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Arrays, Week 1" /></label>
          <section><h3 className="ui-label">In this set ({chosen?.length || 0})</h3>
            {!chosen ? <Loading /> : chosen.length === 0 ? <p className="ui-hint">Add questions from the list below.</p> : <ol style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 240, overflowY: 'auto' }}>
              {chosen.map((q, i) => line(q, !readOnly && <span style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="ui-icon-btn" disabled={i === 0} aria-label={`Move up: ${q.title}`} onClick={() => move(i, -1)}><ArrowUp /></button>
                <button type="button" className="ui-icon-btn" disabled={i === chosen.length - 1} aria-label={`Move down: ${q.title}`} onClick={() => move(i, 1)}><ArrowDown /></button>
                <button type="button" className="ui-icon-btn is-danger" aria-label={`Remove: ${q.title}`} onClick={() => setChosen(chosen.filter(x => x.id !== q.id))}><X /></button></span>))}</ol>}
          </section>
          {!readOnly && <section><h3 className="ui-label" style={{ marginBottom: 8 }}>Question bank</h3>
            <div className="ui-toolbar" style={{ marginBottom: 6 }}>
              <div className="ui-input-icon"><Search /><input className="ui-input" aria-label="Search questions" placeholder="Title or topic" value={filter.search} onChange={setF('search')} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} /></div>
              <select className="ui-select" style={{ width: 'auto' }} aria-label="Question type" value={filter.kind} onChange={setF('kind')}><option value="">All types</option><option value="MCQ">MCQ and output</option><option value="CODING">Coding</option></select>
              <select className="ui-select" style={{ width: 'auto' }} aria-label="Difficulty" value={filter.difficulty} onChange={setF('difficulty')}><option value="">Any difficulty</option>{DIFFICULTIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </div>
            {!found ? <Loading /> : found.items.length === 0 ? <p className="ui-hint">No questions match.</p> : <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{found.items.map(q => { const added = !!chosen?.some(x => x.id === q.id)
              return line(q, <button type="button" className="ui-btn ui-btn-sm ui-btn-secondary" disabled={added || !chosen || chosen.length >= 100} aria-label={`Add: ${q.title}`} onClick={() => setChosen(list => [...(list || []), q])}>{added ? 'Added' : 'Add'}</button>) })}</ul>}
            {pages > 1 && <div style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'flex-end', marginTop: 10 }}><span className="ui-hint">Page {page} of {pages}</span><button type="button" className="ui-btn ui-btn-sm ui-btn-secondary" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</button><button type="button" className="ui-btn ui-btn-sm ui-btn-secondary" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Next</button></div>}
          </section>}
        </div>
        <div className="ui-modal-foot" style={{ position: 'sticky', bottom: 0 }}><button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>{readOnly ? 'Close' : 'Cancel'}</button>{!readOnly && <button className="ui-btn ui-btn-primary" disabled={saving || !chosen?.length}>{saving ? 'Saving…' : 'Save set'}</button>}</div>
      </form>
    </Modal>
  )
}

export default function QuestionSets({ role }: { role: StaffRole }) {
  const allowed = useRoleGate(role)
  const [sets, setSets] = useState<any[] | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<{ id?: number; readOnly?: boolean } | null>(null)
  const load = useCallback(() => { api.get('/question-sets').then(r => { setSets(r.data); setError('') }).catch(e => setError(errorText(e, 'Could not load question sets.'))) }, [])
  useEffect(() => { if (allowed) load() }, [allowed, load])
  const remove = async (s: any) => {
    if (!confirm(`Delete "${s.name}"? Assignments already given are not affected.`)) return
    try { await api.delete(`/question-sets/${s.id}`); toast.success('Question set deleted'); load() } catch (e) { toast.error(errorText(e)) }
  }
  return (
    <div className="min-h-screen bg-mesh"><Sidebar role={role} /><Navbar title="Question Sets" />
      <main className="page-content">
        <PageHeader eyebrow="Teaching" title="Question Sets" description="Group questions once, then give them to any batch as an assignment." actions={<button className="ui-btn ui-btn-primary" onClick={() => setOpen({})}><Plus />Create set</button>} />
        {error ? <div className="ui-alert is-danger" role="alert">{error}</div> : !sets ? <Loading label="Loading question sets" /> : sets.length === 0 ? <EmptyState icon={ListChecks} title="No question sets yet">Create a set with MCQ, output and coding questions from your question bank.</EmptyState> : (
          <div className="ui-grid">{sets.map(s => (
            <article key={s.id} className="ui-card ui-card-pad"><h2 className="ui-card-title">{s.name}</h2>
              <p className="ui-card-sub">{s.questionCount} question{s.questionCount === 1 ? '' : 's'}, {s.codingCount} coding · {s.shared ? 'Shared with all colleges' : `By ${s.createdByName || 'a former user'}`}{role === 'SUPERADMIN' && s.collegeName ? ` · ${s.collegeName}` : ''}</p>
              <div className="ui-card-footer">{s.canEdit ? <><button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => setOpen({ id: s.id })}><Pencil />Edit</button><button className="ui-icon-btn is-danger" aria-label={`Delete ${s.name}`} onClick={() => remove(s)}><Trash2 /></button></> : <button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => setOpen({ id: s.id, readOnly: true })}>View</button>}</div>
            </article>))}</div>)}
      </main>
      {open && <SetForm setId={open.id} readOnly={open.readOnly} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); load() }} />}
    </div>
  )
}
