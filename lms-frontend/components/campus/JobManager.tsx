'use client'
import { FormEvent, useState } from 'react'
import { Briefcase, Pencil, Plus, Trash2 } from 'lucide-react'
import Sidebar from '@/components/layout/Sidebar'
import Navbar from '@/components/layout/Navbar'
import { EmptyState, Loading, PageHeader, StatusBadge } from '@/components/ui'
import { errorText, formatDateTime, Modal, StaffRole, toLocalInput, useRoleGate } from '@/components/batches/shared'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { ErrorBox, useApi } from './shared'

function JobForm({ job, onClose, onSaved }: { job?: any; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ title: job?.title || '', company: job?.company || '', location: job?.location || '', applyUrl: job?.applyUrl || '', closesAt: job?.closesAt ? toLocalInput(job.closesAt) : '', description: job?.description || '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }))
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError('')
    const body = { ...form, closesAt: form.closesAt ? new Date(form.closesAt).toISOString() : null }
    try { await (job ? api.put(`/jobs/${job.id}`, body) : api.post('/jobs', body)); toast.success('Job saved'); onSaved() } catch (e) { setError(errorText(e)); setSaving(false) }
  }
  const text = (key: keyof typeof form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label className="ui-field"><span className="ui-label">{label}{props.required && <span className="req">*</span>}</span><input className="ui-input" maxLength={200} value={form[key]} onChange={set(key)} {...props} /></label>
  return (
    <Modal title={job ? 'Edit job' : 'Post job'} onClose={onClose}><form onSubmit={submit}><div className="ui-modal-body" style={{ display: 'grid', gap: 16 }}>
      {error && <ErrorBox text={error} />}
      {text('title', 'Job title', { required: true })}<div className="ui-form-grid">{text('company', 'Company', { required: true })}{text('location', 'Location', { placeholder: 'e.g. Hyderabad or remote' })}</div>
      {text('applyUrl', 'Application link', { required: true, type: 'url', maxLength: 1000, placeholder: 'https://' })}{text('closesAt', 'Applications close', { type: 'datetime-local' })}
      <label className="ui-field"><span className="ui-label">Description<span className="req">*</span></span><textarea className="ui-textarea" required maxLength={10000} rows={6} value={form.description} onChange={set('description')} /></label>
    </div><div className="ui-modal-foot"><button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button><button className="ui-btn ui-btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save job'}</button></div></form></Modal>
  )
}

export default function JobManager({ role }: { role: StaffRole }) {
  const allowed = useRoleGate(role)
  const { data: jobs, error, load } = useApi<any[]>(allowed ? '/jobs' : null, 'Could not load jobs.')
  const [form, setForm] = useState<{ job?: any } | null>(null)
  const remove = async (j: any) => {
    if (!confirm(`Delete "${j.title}" at ${j.company}?`)) return
    try { await api.delete(`/jobs/${j.id}`); toast.success('Job deleted'); load() } catch (e) { toast.error(errorText(e)) }
  }
  return (
    <div className="min-h-screen bg-mesh"><Sidebar role={role} /><Navbar title="Jobs" /><main className="page-content">
      <PageHeader eyebrow="Placements" title="Jobs" description={role === 'SUPERADMIN' ? 'Jobs you post are shown to students in every college.' : 'Jobs you post are shown to students in your college.'} actions={<button className="ui-btn ui-btn-primary" onClick={() => setForm({})}><Plus />Post job</button>} />
      {error ? <ErrorBox text={error} /> : !jobs ? <Loading label="Loading jobs" /> : jobs.length === 0 ? <EmptyState icon={Briefcase} title="No jobs posted yet">Post an opening with a link where students can apply.</EmptyState> : (
        <div className="ui-table-wrap"><table className="ui-table"><thead><tr><th>Job</th><th>Shown to</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{jobs.map(j => { const open = !j.closesAt || new Date(j.closesAt) > new Date(); return (
          <tr key={j.id}><td style={{ minWidth: 200 }}><strong>{j.title}</strong><br /><span className="ui-muted">{[j.company, j.location].filter(Boolean).join(' · ')}</span></td><td>{j.shared ? 'All colleges' : j.collegeName}</td>
            <td><StatusBadge status={open ? 'ACTIVE' : 'COMPLETED'} label={open ? 'Open' : 'Closed'} />{j.closesAt && <p className="ui-hint" style={{ marginTop: 4 }}>{formatDateTime(j.closesAt)}</p>}</td>
            <td>{j.canEdit && <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}><button className="ui-icon-btn" aria-label={`Edit ${j.title}`} onClick={() => setForm({ job: j })}><Pencil /></button><button className="ui-icon-btn is-danger" aria-label={`Delete ${j.title}`} onClick={() => remove(j)}><Trash2 /></button></div>}</td></tr>) })}</tbody></table></div>)}
    </main>{form && <JobForm job={form.job} onClose={() => setForm(null)} onSaved={() => { setForm(null); load() }} />}</div>
  )
}
