'use client'
import { FormEvent, useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { errorText, Modal, StaffRole } from './shared'

type Option = { id: number; name?: string; title?: string }
type Batch = { id: number; name: string; collegeId: number; courseId: number | null; trainerId: number | null; courseTitle?: string; trainerName?: string }

export default function BatchForm({ role, batch, onClose, onSaved }: { role: StaffRole; batch?: Batch; onClose: () => void; onSaved: (id: number) => void }) {
  const [name, setName] = useState(batch?.name || '')
  const [collegeId, setCollegeId] = useState<number | ''>(batch?.collegeId || '')
  const [courseId, setCourseId] = useState<number | ''>(batch?.courseId || '')
  const [trainerId, setTrainerId] = useState<number | ''>(batch?.trainerId || '')
  const [options, setOptions] = useState<{ colleges: Option[]; trainers: Option[]; courses: Option[] }>({ colleges: [], trainers: [], courses: [] })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api.get('/batches/options', { params: collegeId ? { collegeId } : {} })
      .then(r => { if (active) setOptions(r.data) })
      .catch(e => { if (active) setError(errorText(e, 'Could not load trainers and courses.')) })
    return () => { active = false }
  }, [collegeId])

  // Keep the current choice selectable even if it is no longer offered.
  const withCurrent = (list: Option[], id?: number | null, label?: string) =>
    id && !list.some(item => item.id === id) ? [{ id, name: label, title: label }, ...list] : list

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError('')
    const body = { name, courseId: courseId || null, trainerId: trainerId || null, ...(role === 'SUPERADMIN' && !batch ? { collegeId: Number(collegeId) } : {}) }
    try {
      const { data } = batch ? await api.put(`/batches/${batch.id}`, body) : await api.post('/batches', body)
      toast.success(batch ? 'Batch updated' : 'Batch created')
      onSaved(data.id)
    } catch (e) { setError(errorText(e)); setSaving(false) }
  }

  return (
    <Modal title={batch ? 'Edit batch' : 'Create batch'} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="ui-modal-body" style={{ display: 'grid', gap: 16 }}>
          {error && <div className="ui-alert is-danger" role="alert">{error}</div>}
          <label className="ui-field"><span className="ui-label">Batch name<span className="req">*</span></span>
            <input className="ui-input" required maxLength={200} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. CSE 2024-28, Section A" /></label>
          {role === 'SUPERADMIN' && !batch && (
            <label className="ui-field"><span className="ui-label">College<span className="req">*</span></span>
              <select className="ui-select" required value={collegeId} onChange={e => { setCollegeId(Number(e.target.value) || ''); setCourseId(''); setTrainerId('') }}>
                <option value="">Select a college</option>
                {options.colleges.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></label>
          )}
          <label className="ui-field"><span className="ui-label">Trainer</span>
            <select className="ui-select" value={trainerId} onChange={e => setTrainerId(Number(e.target.value) || '')}>
              <option value="">Not assigned</option>
              {withCurrent(options.trainers, batch?.trainerId, batch?.trainerName).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select><span className="ui-hint">The trainer can manage classes, attendance and polls for this batch.</span></label>
          <label className="ui-field"><span className="ui-label">Course</span>
            <select className="ui-select" value={courseId} onChange={e => setCourseId(Number(e.target.value) || '')}>
              <option value="">No course</option>
              {withCurrent(options.courses, batch?.courseId, batch?.courseTitle).map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select></label>
        </div>
        <div className="ui-modal-foot">
          <button type="button" className="ui-btn ui-btn-secondary" onClick={onClose}>Cancel</button>
          <button className="ui-btn ui-btn-primary" disabled={saving}>{saving ? 'Saving…' : batch ? 'Save changes' : 'Create batch'}</button>
        </div>
      </form>
    </Modal>
  )
}
