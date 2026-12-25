'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ClipboardList } from 'lucide-react'
import StudentReferenceShell from '@/components/layout/StudentReferenceShell'
import { EmptyState, Loading, StatusBadge } from '@/components/ui'
import { errorText, formatDateTime } from '@/components/batches/shared'
import { api } from '@/lib/api'

export default function StudentAssignmentsPage() {
  const [items, setItems] = useState<any[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => { setError(''); api.get('/student/assignments').then(r => setItems(r.data)).catch(e => setError(errorText(e, 'Could not load your assignments.'))) }, [])
  useEffect(() => { load() }, [load])
  return (
    <div className="portal-page"><StudentReferenceShell /><main id="student-main" tabIndex={-1} className="portal-main">
      <div className="portal-page-heading"><div><p className="portal-eyebrow">Coursework</p><h1>Assignments</h1><p>Work given to your batch.</p></div></div>
      {error ? <div role="alert" className="portal-error">{error}<button onClick={load} className="portal-button secondary">Try again</button></div> : !items ? <Loading label="Loading assignments" /> : items.length === 0 ? <EmptyState icon={ClipboardList} title="No assignments yet">New work from your trainer shows up here.</EmptyState> : (
        <div className="ui-grid">{items.map(a => { const open = new Date(a.dueAt) > new Date(); return (
          <article key={a.id} className="ui-card ui-card-pad"><StatusBadge status={open ? 'ACTIVE' : 'COMPLETED'} label={open ? 'Open' : 'Closed'} />
            <h2 className="ui-card-title">{a.title}</h2><p className="ui-card-sub">{a.batchName} · Due {formatDateTime(a.dueAt)}</p>
            <p className="ui-hint" style={{ margin: '16px 0 6px' }}>{a.answeredCount} of {a.questionCount} answered</p><div className="ui-progress"><span style={{ width: `${(a.answeredCount / a.questionCount) * 100}%` }} /></div>
            <div className="ui-card-footer"><Link className={`ui-btn ${open ? 'ui-btn-primary' : 'ui-btn-secondary'}`} aria-label={`${open ? 'Open' : 'Review'} ${a.title}`} href={`/dashboard/student/assignments/${a.id}`}>{!open ? 'Review' : a.answeredCount ? 'Continue' : 'Start'}</Link></div></article>) })}</div>)}
    </main></div>
  )
}
