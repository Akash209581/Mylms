'use client'
import { FormEvent, useState } from 'react'
import { ExternalLink, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { ErrorBox, useApi } from '@/components/campus/shared'
import MarkdownRenderer from '@/components/editor/MarkdownRenderer'
import { EmptyState, Loading } from '@/components/ui'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { errorText, formatDateTime, Modal } from './shared'

export function NoteCard({ note, actions }: { note: any; actions?: React.ReactNode }) {
  return (
    <article className="ui-card ui-card-pad" style={{ gap: 10 }}><div className="ui-card-header"><div><h3 className="ui-card-title">{note.title}</h3><p className="ui-card-sub">{note.batchName ? `${note.batchName} · ` : ''}{formatDateTime(note.createdAt)}</p></div>{actions}</div>
      {note.content && <details><summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>Read note</summary><div style={{ marginTop: 10, overflowWrap: 'anywhere' }}><MarkdownRenderer content={note.content} /></div></details>}
      {note.link && <a className="ui-btn ui-btn-sm ui-btn-secondary" style={{ alignSelf: 'flex-start' }} href={note.link} target="_blank" rel="noopener noreferrer"><ExternalLink />Open file or link</a>}</article>
  )
}

function NoteForm({ batchId, note, onClose, onSaved }: { batchId: number; note?: any; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ title: note?.title || '', content: note?.content || '', link: note?.link || '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }))
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError('')
    try { await (note ? api.put(`/batches/${batchId}/notes/${note.id}`, form) : api.post(`/batches/${batchId}/notes`, form)); toast.success('Note saved'); onSaved() } catch (e) { setError(errorText(e)); setSaving(false) }
  }
  return (
    <Modal title={note ? 'Edit note' : 'Add note'} onClose={onClose} wide><form onSubmit={submit}><div className="ui-modal-body" style={{ display: 'grid', gap: 16 }}>{error && <ErrorBox text={error} />}
      <label className="ui-field"><span className="ui-label">Title<span className="req">*</span></span><input className="ui-input" required maxLength={200} value={form.title} onChange={set('title')} /></label>
      <label className="ui-field"><span className="ui-label">Link to a file</span><input className="ui-input" type="url" maxLength={1000} placeholder="https://drive.google.com/…" value={form.link} onChange={set('link')} /></label>
      <label className="ui-field"><span className="ui-label">Text</span><textarea className="ui-textarea" rows={10} maxLength={50000} value={form.content} onChange={set('content')} /><span className="ui-hint">Markdown works here, such as # headings and **bold**.</span></label>
    </div><div className="ui-modal-foot"><button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button><button className="ui-btn ui-btn-primary" disabled={saving || (!form.content.trim() && !form.link.trim())}>{saving ? 'Saving…' : 'Save note'}</button></div></form></Modal>
  )
}

export default function BatchNotes({ batchId }: { batchId: number }) {
  const { data: notes, error, load } = useApi<any[]>(`/batches/${batchId}/notes`, 'Could not load notes.')
  const [form, setForm] = useState<{ note?: any } | null>(null)
  const remove = async (n: any) => {
    if (!confirm(`Delete "${n.title}"?`)) return
    try { await api.delete(`/batches/${batchId}/notes/${n.id}`); toast.success('Note deleted'); load() } catch (e) { toast.error(errorText(e)) }
  }
  return (
    <section><div className="ui-section-head"><h2 className="ui-section-title">Notes</h2><button className="ui-btn ui-btn-primary" onClick={() => setForm({})}><Plus />Add note</button></div>
      {error ? <ErrorBox text={error} /> : !notes ? <Loading label="Loading notes" /> : notes.length === 0 ? <EmptyState icon={FileText} title="No notes yet">Share class notes as text or a link to a file.</EmptyState> : <div style={{ display: 'grid', gap: 14 }}>{notes.map(n => <NoteCard key={n.id} note={n} actions={<div style={{ display: 'flex', gap: 6 }}><button className="ui-icon-btn" aria-label={`Edit ${n.title}`} onClick={() => setForm({ note: n })}><Pencil /></button><button className="ui-icon-btn is-danger" aria-label={`Delete ${n.title}`} onClick={() => remove(n)}><Trash2 /></button></div>} />)}</div>}
      {form && <NoteForm batchId={batchId} note={form.note} onClose={() => setForm(null)} onSaved={() => { setForm(null); load() }} />}</section>
  )
}
