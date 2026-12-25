'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import StudentReferenceShell from '@/components/layout/StudentReferenceShell'
import CodeSolver from '@/components/assignments/CodeSolver'
import { Loading } from '@/components/ui'
import { errorText } from '@/components/batches/shared'
import { api } from '@/lib/api'

export default function PracticeProblemPage({ params }: { params: { id: string } }) {
  const [question, setQuestion] = useState<any>(null)
  const [error, setError] = useState('')
  useEffect(() => { api.get(`/student/practice/coding/${params.id}`).then(r => setQuestion(r.data)).catch(e => setError(errorText(e, 'Could not load this problem.'))) }, [params.id])
  return (
    <div className="portal-page"><StudentReferenceShell /><main id="student-main" tabIndex={-1} className="portal-main">
      <Link href="/dashboard/student/practice" className="ui-back"><ArrowLeft />Practice</Link>
      <h1 className="sr-only">Practice problem</h1>
      {error ? <div role="alert" className="portal-error">{error}</div> : !question ? <Loading label="Loading problem" /> : <CodeSolver question={question} path={`/student/practice/coding/${params.id}`} />}
    </main></div>
  )
}
