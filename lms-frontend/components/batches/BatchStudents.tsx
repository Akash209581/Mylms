'use client'
import { useEffect, useState } from 'react'
import { Download, Plus, Search, UserMinus, Users } from 'lucide-react'
import { EmptyState, Loading } from '@/components/ui'
import { api } from '@/lib/api'
import { downloadCsv } from '@/lib/csv'
import { toast } from '@/lib/toast'
import { errorText, Modal } from './shared'

type Student = { id: number; name: string; email: string; registrationNumber: string | null; present: number; late: number; absent: number }
const percent = (s: Student) => { const total = s.present + s.late + s.absent; return total ? Math.round(((s.present + s.late) / total) * 100) : null }

function AddStudents({ batchId, onClose, onAdded }: { batchId: number; onClose: () => void; onAdded: () => void }) {
  const [search, setSearch] = useState('')
  const [found, setFound] = useState<Student[] | null>(null)
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => api.get(`/batches/${batchId}/candidates`, { params: { search } })
      .then(r => { if (active) { setFound(r.data); setError('') } }).catch(e => { if (active) setError(errorText(e, 'Could not load students.')) }), 300)
    return () => { active = false; clearTimeout(timer) }
  }, [batchId, search])
  const toggle = (id: number) => setPicked(p => { const next = new Set(p); if (!next.delete(id)) next.add(id); return next })
  const allPicked = !!found?.length && found.every(s => picked.has(s.id))
  const save = async () => {
    setSaving(true)
    try { const { data } = await api.post(`/batches/${batchId}/students`, { studentIds: Array.from(picked) }); toast.success(`${data.added} student${data.added === 1 ? '' : 's'} added`); onAdded() }
    catch (e) { setError(errorText(e)); setSaving(false) }
  }
  return (
    <Modal title="Add students" onClose={onClose}>
      <div className="ui-modal-body" style={{ display: 'grid', gap: 14 }}>
        <div className="ui-input-icon"><Search /><input className="ui-input" aria-label="Search students" placeholder="Name, email or registration number" value={search} onChange={e => setSearch(e.target.value)} /></div>
        {error && <div className="ui-alert is-danger" role="alert">{error}</div>}
        {!found ? !error && <Loading label="Loading students" /> : found.length === 0 ? <p className="ui-muted">No students to add{search ? ' match your search' : ' from this college'}.</p> : <>
          <label style={{ display: 'flex', gap: 10, fontSize: 14, fontWeight: 600 }}><input type="checkbox" checked={allPicked} onChange={() => setPicked(p => { const next = new Set(p); found.forEach(s => allPicked ? next.delete(s.id) : next.add(s.id)); return next })} />Select all shown ({found.length})</label>
          <div style={{ maxHeight: 320, overflowY: 'auto', display: 'grid', gap: 4 }}>
            {found.map(s => <label key={s.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '6px 0', cursor: 'pointer' }}><input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} /><span className="ui-person"><span><strong>{s.name}</strong><small>{s.registrationNumber || s.email}</small></span></span></label>)}
          </div>
          {found.length === 200 && <p className="ui-hint">Showing the first 200. Search to narrow the list.</p>}
        </>}
      </div>
      <div className="ui-modal-foot"><button className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button>
        <button className="ui-btn ui-btn-primary" disabled={saving || picked.size === 0} onClick={save}>{saving ? 'Adding…' : `Add ${picked.size || ''} student${picked.size === 1 ? '' : 's'}`}</button></div>
    </Modal>
  )
}

export default function BatchStudents({ batchId, batchName, students, onChange }: { batchId: number; batchName: string; students: Student[]; onChange: () => void }) {
  const [adding, setAdding] = useState(false)
  const remove = async (s: Student) => {
    if (!confirm(`Remove ${s.name} from this batch? Their past attendance is kept.`)) return
    try { await api.delete(`/batches/${batchId}/students/${s.id}`); toast.success('Student removed'); onChange() } catch (e) { toast.error(errorText(e)) }
  }
  const download = () => downloadCsv(`attendance-${batchName}`, [
    ['Name', 'Email', 'Registration number', 'Present', 'Late', 'Absent', 'Attendance %'],
    ...students.map(s => [s.name, s.email, s.registrationNumber, s.present, s.late, s.absent, percent(s)]),
  ])
  return (
    <section>
      <div className="ui-section-head"><div><h2 className="ui-section-title">Students and attendance</h2><p className="ui-section-sub">Late counts as attended.</p></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{students.length > 0 && <button className="ui-btn ui-btn-secondary" onClick={download}><Download />Download report</button>}
          <button className="ui-btn ui-btn-primary" onClick={() => setAdding(true)}><Plus />Add students</button></div></div>
      {students.length === 0 ? <EmptyState icon={Users} title="No students yet">Add students from the batch’s college to start taking attendance.</EmptyState> : (
        <div className="ui-table-wrap"><table className="ui-table">
          <thead><tr><th>Student</th><th className="num">Present</th><th className="num">Late</th><th className="num">Absent</th><th className="num">Attendance</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{students.map(s => { const p = percent(s); return (
            <tr key={s.id}><td><div className="ui-person"><div><strong>{s.name}</strong><small>{s.registrationNumber || s.email}</small></div></div></td>
              <td className="num">{s.present}</td><td className="num">{s.late}</td><td className="num">{s.absent}</td>
              <td className="num" style={{ fontWeight: 600, color: p === null ? 'var(--text-muted)' : p < 75 ? 'var(--error)' : 'var(--success)' }}>{p === null ? 'No classes yet' : `${p}%`}</td>
              <td className="num"><button className="ui-icon-btn is-danger" aria-label={`Remove ${s.name}`} onClick={() => remove(s)}><UserMinus /></button></td></tr>) })}</tbody>
        </table></div>
      )}
      {adding && <AddStudents batchId={batchId} onClose={() => setAdding(false)} onAdded={() => { setAdding(false); onChange() }} />}
    </section>
  )
}
