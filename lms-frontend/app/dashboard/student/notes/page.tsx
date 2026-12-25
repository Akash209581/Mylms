'use client'
import { FileText } from 'lucide-react'
import { NoteCard } from '@/components/batches/BatchNotes'
import { ErrorBox, StudentPage, useApi } from '@/components/campus/shared'
import { EmptyState, Loading } from '@/components/ui'

export default function StudentNotesPage() {
  const { data: notes, error } = useApi<any[]>('/student/notes', 'Could not load your notes.')
  return (
    <StudentPage eyebrow="Study material" title="Notes" description="Notes shared by your trainers.">
      {error ? <ErrorBox text={error} /> : !notes ? <Loading label="Loading notes" /> : notes.length === 0 ? <EmptyState icon={FileText} title="No notes yet">Notes your trainer shares show up here.</EmptyState> : <div style={{ display: 'grid', gap: 14 }}>{notes.map(n => <NoteCard key={n.id} note={n} />)}</div>}
    </StudentPage>
  )
}
