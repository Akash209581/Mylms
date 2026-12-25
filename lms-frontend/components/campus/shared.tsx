'use client'
import { FormEvent, useCallback, useEffect, useState } from 'react'
import StudentReferenceShell from '@/components/layout/StudentReferenceShell'
import { errorText, formatDateTime } from '@/components/batches/shared'
import { api } from '@/lib/api'

/** Loads JSON from the API and exposes a reload function. */
export function useApi<T = any>(path: string | null, fallback: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    if (!path) return
    try { setData((await api.get(path)).data); setError('') } catch (e) { setError(errorText(e, fallback)) }
  }, [path, fallback])
  useEffect(() => { setData(null); load() }, [load])
  return { data, error, load }
}

export function StudentPage({ eyebrow, title, description, actions, children }: { eyebrow: string; title: string; description: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="portal-page"><StudentReferenceShell /><main id="student-main" tabIndex={-1} className="portal-main">
      <div className="portal-page-heading"><div><p className="portal-eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>{actions}</div>
      {children}
    </main></div>
  )
}

export const ErrorBox = ({ text }: { text: string }) => <div className="ui-alert is-danger" role="alert" style={{ marginBottom: 16 }}>{text}</div>

/** A request's messages with a reply box. `mine` says which side the viewer is on. */
export function Conversation({ ticket, mine, onReply }: { ticket: any; mine: 'student' | 'staff'; onReply: (body: string) => Promise<unknown> }) {
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const send = async (event: FormEvent) => {
    event.preventDefault()
    setSending(true); setError('')
    try { await onReply(body); setBody('') } catch (e) { setError(errorText(e)) } finally { setSending(false) }
  }
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {ticket.messages.map((m: any) => {
        const own = m.fromStaff === (mine === 'staff')
        return <div key={m.id} style={{ justifySelf: own ? 'end' : 'start', maxWidth: '85%', padding: '10px 14px', borderRadius: 12, background: own ? 'var(--accent-soft)' : 'var(--bg-raised)' }}>
          <p className="ui-hint">{m.authorName || 'Former user'}{m.fromStaff ? ' (staff)' : ''} · {formatDateTime(m.createdAt)}</p><p style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 14 }}>{m.body}</p></div>
      })}
      <form onSubmit={send} style={{ display: 'grid', gap: 10 }}>{error && <ErrorBox text={error} />}
        <label className="ui-field"><span className="ui-label">Reply</span><textarea className="ui-textarea" required maxLength={4000} value={body} onChange={e => setBody(e.target.value)} /></label>
        <button className="ui-btn ui-btn-primary" style={{ justifySelf: 'end' }} disabled={sending || !body.trim()}>{sending ? 'Sending…' : 'Send reply'}</button></form>
    </div>
  )
}
