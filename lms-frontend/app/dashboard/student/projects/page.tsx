'use client'
import { FormEvent, useState } from 'react'
import { ArrowLeft, ArrowRight, ExternalLink, FolderKanban, Pencil, Plus, Trash2 } from 'lucide-react'
import { ErrorBox, StudentPage, useApi } from '@/components/campus/shared'
import { EmptyState, Loading } from '@/components/ui'
import { errorText, Modal } from '@/components/batches/shared'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'

const STAGES = [['PLANNING', 'Planning'], ['BUILDING', 'Building'], ['TESTING', 'Testing'], ['DONE', 'Done']] as const
const body = (p: any) => ({ title: p.title, description: p.description || '', repoUrl: p.repoUrl || '', liveUrl: p.liveUrl || '', stage: p.stage })

function ProjectForm({ project, onClose, onSaved }: { project?: any; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(body(project || { title: '', stage: 'PLANNING' }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }))
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError('')
    try { await (project ? api.put(`/student/projects/${project.id}`, form) : api.post('/student/projects', form)); toast.success('Project saved'); onSaved() } catch (e) { setError(errorText(e)); setSaving(false) }
  }
  return (
    <Modal title={project ? 'Edit project' : 'Add project'} onClose={onClose}><form onSubmit={submit}><div className="ui-modal-body" style={{ display: 'grid', gap: 16 }}>{error && <ErrorBox text={error} />}
      <label className="ui-field"><span className="ui-label">Project name<span className="req">*</span></span><input className="ui-input" required maxLength={200} value={form.title} onChange={set('title')} /></label>
      <label className="ui-field"><span className="ui-label">Stage</span><select className="ui-select" value={form.stage} onChange={set('stage')}>{STAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="ui-field"><span className="ui-label">What it does</span><textarea className="ui-textarea" maxLength={2000} value={form.description} onChange={set('description')} /></label>
      <label className="ui-field"><span className="ui-label">Code link</span><input className="ui-input" type="url" maxLength={1000} placeholder="https://github.com/…" value={form.repoUrl} onChange={set('repoUrl')} /></label>
      <label className="ui-field"><span className="ui-label">Live link</span><input className="ui-input" type="url" maxLength={1000} placeholder="https://" value={form.liveUrl} onChange={set('liveUrl')} /></label>
    </div><div className="ui-modal-foot"><button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button><button className="ui-btn ui-btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save project'}</button></div></form></Modal>
  )
}

export default function ProjectBoardPage() {
  const { data: projects, error, load } = useApi<any[]>('/student/projects', 'Could not load your projects.')
  const [form, setForm] = useState<{ project?: any } | null>(null)
  const [moving, setMoving] = useState(false)
  const run = async (action: () => Promise<unknown>) => { setMoving(true); try { await action(); await load() } catch (e) { toast.error(errorText(e)) } finally { setMoving(false) } }
  return (
    <StudentPage eyebrow="Portfolio" title="Project Board" description="Track what you are building. Your trainers can see these projects." actions={<button className="ui-btn ui-btn-primary" onClick={() => setForm({})}><Plus />Add project</button>}>
      {error ? <ErrorBox text={error} /> : !projects ? <Loading label="Loading projects" /> : projects.length === 0 ? <EmptyState icon={FolderKanban} title="No projects yet">Add your first project and move it along as you build it.</EmptyState> : (
        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))', alignItems: 'start' }}>{STAGES.map(([stage, label], i) => { const cards = projects.filter(p => p.stage === stage); return (
          <section key={stage} aria-label={label} style={{ display: 'grid', gap: 12, padding: 12, borderRadius: 14, background: 'var(--bg-raised)' }}><h2 className="ui-label">{label} ({cards.length})</h2>
            {cards.map(p => <article key={p.id} className="ui-card" style={{ padding: 14, gap: 8 }}><strong style={{ overflowWrap: 'anywhere' }}>{p.title}</strong>{p.description && <p className="ui-hint" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{p.description}</p>}
              <div style={{ display: 'flex', gap: 12, fontSize: 13 }}>{[['Code', p.repoUrl], ['Live', p.liveUrl]].map(([l, u]) => u && <a key={l} href={u} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><ExternalLink size={13} />{l}</a>)}</div>
              <div style={{ display: 'flex', gap: 6 }}>
                {i > 0 && <button className="ui-icon-btn" disabled={moving} aria-label={`Move ${p.title} to ${STAGES[i - 1][1]}`} onClick={() => run(() => api.put(`/student/projects/${p.id}`, { ...body(p), stage: STAGES[i - 1][0] }))}><ArrowLeft /></button>}
                {i < 3 && <button className="ui-icon-btn" disabled={moving} aria-label={`Move ${p.title} to ${STAGES[i + 1][1]}`} onClick={() => run(() => api.put(`/student/projects/${p.id}`, { ...body(p), stage: STAGES[i + 1][0] }))}><ArrowRight /></button>}
                <button className="ui-icon-btn" style={{ marginLeft: 'auto' }} aria-label={`Edit ${p.title}`} onClick={() => setForm({ project: p })}><Pencil /></button><button className="ui-icon-btn is-danger" aria-label={`Delete ${p.title}`} onClick={() => { if (confirm(`Delete "${p.title}"?`)) run(() => api.delete(`/student/projects/${p.id}`)) }}><Trash2 /></button></div></article>)}
          </section>) })}</div>)}
      {form && <ProjectForm project={form.project} onClose={() => setForm(null)} onSaved={() => { setForm(null); load() }} />}
    </StudentPage>
  )
}
