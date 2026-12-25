'use client'
import { useState } from 'react'
import { Briefcase, CalendarDays, ExternalLink, MapPin, Search } from 'lucide-react'
import { ErrorBox, StudentPage, useApi } from '@/components/campus/shared'
import { EmptyState, Loading } from '@/components/ui'
import { formatDateTime } from '@/components/batches/shared'

export default function StudentJobsPage() {
  const { data: jobs, error } = useApi<any[]>('/student/jobs', 'Could not load jobs.')
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const shown = (jobs || []).filter(j => [j.title, j.company, j.location, j.description].some(v => v?.toLowerCase().includes(term)))
  return (
    <StudentPage eyebrow="Placements" title="Jobs" description="Openings shared by your college.">
      {error ? <ErrorBox text={error} /> : !jobs ? <Loading label="Loading jobs" /> : jobs.length === 0 ? <EmptyState icon={Briefcase} title="No openings right now">New jobs show up here when your college shares them.</EmptyState> : <>
        <div className="ui-toolbar"><div className="ui-input-icon"><Search /><input className="ui-input" aria-label="Search jobs" placeholder="Title, company, skill or location" value={search} onChange={e => setSearch(e.target.value)} /></div></div>
        {shown.length === 0 && <p className="ui-muted">No jobs match your search.</p>}
        <div className="ui-grid">{shown.map(j => <article key={j.id} className="ui-card ui-card-pad"><h2 className="ui-card-title">{j.title}</h2><p className="ui-card-sub">{j.company}</p>
          <ul className="ui-meta" style={{ margin: '12px 0' }}>{j.location && <li><MapPin />{j.location}</li>}{j.closesAt && <li><CalendarDays />Apply by {formatDateTime(j.closesAt)}</li>}</ul>
          <p style={{ margin: 0, fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 220, overflowY: 'auto' }}>{j.description}</p>
          <div className="ui-card-footer"><a className="ui-btn ui-btn-primary" href={j.applyUrl} target="_blank" rel="noopener noreferrer" aria-label={`Apply for ${j.title} at ${j.company}`}><ExternalLink />Apply</a></div></article>)}</div></>}
    </StudentPage>
  )
}
