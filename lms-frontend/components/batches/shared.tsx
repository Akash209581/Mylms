'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Star, X } from 'lucide-react'
import { getRoleHomePath, hasRole } from '@/lib/roleUtils'

export type StaffRole = 'INSTRUCTOR' | 'ADMIN' | 'SUPERADMIN'

/** Server messages may be a string or a list of validation errors. */
export function errorText(error: any, fallback = 'Something went wrong. Please try again.') {
  const message = error?.response?.data?.message
  return Array.isArray(message) ? message.join('. ') : message || fallback
}

export const formatDateTime = (value: string) =>
  new Date(value).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

/** ISO timestamp to the local value a datetime-local input expects. */
export function toLocalInput(value: string | Date) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

/** Sends visitors without the role to their own home page. */
export function useRoleGate(role: StaffRole) {
  const router = useRouter()
  const [allowed, setAllowed] = useState(false)
  useEffect(() => {
    let user = null
    try { user = JSON.parse(localStorage.getItem('user') || 'null') } catch { /* treated as signed out */ }
    if (!user) router.replace('/login')
    else if (!hasRole(user, role)) router.replace(getRoleHomePath(user.role))
    else setAllowed(true)
  }, [role, router])
  return allowed
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close() }, [])
  return (
    <dialog ref={ref} className="ui-modal" aria-label={title} style={{ margin: 'auto', padding: 0, maxWidth: wide ? 760 : undefined, width: 'calc(100% - 32px)' }}
      onCancel={event => { event.preventDefault(); onClose() }}>
      <div className="ui-modal-head"><h2 className="ui-card-title">{title}</h2>
        <button type="button" className="ui-icon-btn" onClick={onClose} aria-label="Close"><X /></button></div>
      {children}
    </dialog>
  )
}

export function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value} out of 5`} style={{ display: 'inline-flex', gap: 2, color: 'var(--gold)' }}>
      {[1, 2, 3, 4, 5].map(n => <Star key={n} size={15} aria-hidden="true" fill={n <= Math.round(value) ? 'currentColor' : 'none'} />)}
    </span>
  )
}

export function PollResults({ options, counts, total, myVote }: { options: string[]; counts: number[]; total: number; myVote?: number | null }) {
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {options.map((option, index) => {
        const percent = total ? Math.round((counts[index] / total) * 100) : 0
        return (
          <div key={index}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14, marginBottom: 5 }}>
              <span>{option}{myVote === index && <strong> · your vote</strong>}</span>
              <span className="ui-muted ui-num">{counts[index]} · {percent}%</span>
            </div>
            <div className="ui-progress"><span style={{ width: `${percent}%` }} /></div>
          </div>
        )
      })}
    </div>
  )
}
