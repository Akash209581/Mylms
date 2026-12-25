'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BookOpen, CalendarDays, Plus, Search, User, Users } from 'lucide-react'
import Sidebar from '@/components/layout/Sidebar'
import Navbar from '@/components/layout/Navbar'
import { EmptyState, Loading, PageHeader } from '@/components/ui'
import { api } from '@/lib/api'
import BatchForm from './BatchForm'
import { errorText, formatDateTime, StaffRole, useRoleGate } from './shared'

export default function BatchList({ role }: { role: StaffRole }) {
  const allowed = useRoleGate(role)
  const router = useRouter()
  const base = `/dashboard/${role.toLowerCase()}/batches`
  const [batches, setBatches] = useState<any[] | null>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)

  const load = useCallback(() => {
    setError('')
    api.get('/batches').then(r => setBatches(r.data)).catch(e => setError(errorText(e, 'Could not load batches.')))
  }, [])
  useEffect(() => { if (allowed) load() }, [allowed, load])

  const term = search.trim().toLowerCase()
  const visible = (batches || []).filter(b => [b.name, b.trainerName, b.courseTitle, b.collegeName].some(v => v?.toLowerCase().includes(term)))

  return (
    <div className="min-h-screen bg-mesh">
      <Sidebar role={role} />
      <Navbar title="Batches" />
      <main className="page-content">
        <PageHeader eyebrow="Teaching" title="Batches" description="Group students, schedule classes, take attendance and run polls."
          actions={<button className="ui-btn ui-btn-primary" onClick={() => setCreating(true)}><Plus />Create batch</button>} />
        {error ? <div className="ui-alert is-danger" role="alert">{error} <button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={load}>Try again</button></div>
          : !batches ? <Loading label="Loading batches" />
          : batches.length === 0 ? <EmptyState icon={Users} title="No batches yet">Create a batch, then add students and schedule its classes.</EmptyState>
          : <>
            <div className="ui-toolbar"><div className="ui-input-icon"><Search /><input className="ui-input" aria-label="Search batches" placeholder="Search by batch, trainer or course" value={search} onChange={e => setSearch(e.target.value)} /></div></div>
            {visible.length === 0 && <EmptyState icon={Search} title="No matching batches" />}
            <div className="ui-grid">
              {visible.map(b => (
                <Link key={b.id} href={`${base}/${b.id}`} className="ui-card ui-card-pad ui-card-interactive" style={{ textDecoration: 'none' }}>
                  <h2 className="ui-card-title">{b.name}</h2>
                  {role === 'SUPERADMIN' && <p className="ui-card-sub">{b.collegeName}</p>}
                  <ul className="ui-meta" style={{ margin: '14px 0' }}>
                    <li><User />{b.trainerName || 'No trainer'}</li>
                    <li><Users />{b.studentCount} student{b.studentCount === 1 ? '' : 's'}</li>
                    {b.courseTitle && <li><BookOpen />{b.courseTitle}</li>}
                    {b.nextClassAt && <li><CalendarDays />Next: {formatDateTime(b.nextClassAt)}</li>}
                  </ul>
                  <div style={{ marginTop: 'auto' }}>
                    <p className="ui-hint" style={{ marginBottom: 6 }}>{b.completedCount} of {b.sessionCount} classes completed</p>
                    <div className="ui-progress"><span style={{ width: `${b.sessionCount ? (b.completedCount / b.sessionCount) * 100 : 0}%` }} /></div>
                  </div>
                </Link>
              ))}
            </div>
          </>}
      </main>
      {creating && <BatchForm role={role} onClose={() => setCreating(false)} onSaved={id => router.push(`${base}/${id}`)} />}
    </div>
  )
}
