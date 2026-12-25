'use client'
import { RefreshCw } from 'lucide-react'

export interface ExamSecurity {
  examKey: string
  entryWindowMinutes: string
  requireFullscreen: boolean
  blockCopyPaste: boolean
  cameraCheck: boolean
}

export const DEFAULT_SECURITY: ExamSecurity = { examKey: '', entryWindowMinutes: '', requireFullscreen: true, blockCopyPaste: true, cameraCheck: true }

export const securityFromExam = (exam: any): ExamSecurity => ({
  examKey: exam.examKey || '',
  entryWindowMinutes: exam.entryWindowMinutes ? String(exam.entryWindowMinutes) : '',
  requireFullscreen: exam.requireFullscreen !== false,
  blockCopyPaste: exam.blockCopyPaste !== false,
  cameraCheck: exam.cameraCheck !== false,
})

export const securityPayload = (s: ExamSecurity) => ({
  ...s,
  examKey: s.examKey.trim() || null,
  entryWindowMinutes: Number(s.entryWindowMinutes) || null,
})

/** Easily confused characters (0/O, 1/I/L) are left out because students type this by hand. */
function randomKey() {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  return Array.from(crypto.getRandomValues(new Uint32Array(8)), n => letters[n % letters.length]).join('')
}

const RULES = [
  ['requireFullscreen', 'Require full screen', 'The exam is covered until the student returns to full screen.'],
  ['blockCopyPaste', 'Block copy and paste', 'Also blocks cut, right-click and drag.'],
  ['cameraCheck', 'Camera on during the exam', 'Checks that the camera is on and not covered. No photos or video are saved.'],
] as const

export default function ExamSecurityFields({ value, onChange, hasStart }: { value: ExamSecurity; onChange: (value: ExamSecurity) => void; hasStart: boolean }) {
  const set = (patch: Partial<ExamSecurity>) => onChange({ ...value, ...patch })
  return (
    <fieldset className="glass-subtle rounded-xl p-4 space-y-4" style={{ border: 0 }}>
      <legend className="sr-only">Exam security</legend>
      <p className="font-semibold role-text-primary text-sm" aria-hidden="true">Exam security</p>
      <div className="ui-form-grid">
        <div className="ui-field"><label className="ui-label" htmlFor="exam-key">Exam key</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input id="exam-key" className="ui-input" style={{ fontFamily: 'monospace', textTransform: 'uppercase' }} placeholder="No key needed" pattern="[A-Za-z0-9]{6,20}" title="6 to 20 letters or numbers" maxLength={20} autoComplete="off" value={value.examKey} onChange={e => set({ examKey: e.target.value.toUpperCase() })} />
            <button type="button" className="ui-btn ui-btn-secondary" onClick={() => set({ examKey: randomKey() })}><RefreshCw />Generate</button>
          </div><span className="ui-hint">Students type this to start. Share it when the exam begins.</span></div>
        <label className="ui-field"><span className="ui-label">Entry window (minutes)</span>
          <input className="ui-input" type="number" min={1} max={360} placeholder="No limit" disabled={!hasStart} value={hasStart ? value.entryWindowMinutes : ''} onChange={e => set({ entryWindowMinutes: e.target.value })} />
          <span className="ui-hint">{hasStart ? 'Students cannot start later than this after the start time.' : 'Set a start time to use this.'}</span></label>
      </div>
      {RULES.map(([key, label, hint]) => (
        <label key={key} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', cursor: 'pointer' }}>
          <input type="checkbox" checked={value[key]} onChange={e => set({ [key]: e.target.checked })} style={{ marginTop: 4 }} />
          <span><span className="ui-label" style={{ display: 'block' }}>{label}</span><span className="ui-hint">{hint}</span></span>
        </label>
      ))}
    </fieldset>
  )
}
