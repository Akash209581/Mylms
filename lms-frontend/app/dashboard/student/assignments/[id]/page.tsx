'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check } from 'lucide-react'
import StudentReferenceShell from '@/components/layout/StudentReferenceShell'
import MarkdownRenderer from '@/components/editor/MarkdownRenderer'
import CodeSolver from '@/components/assignments/CodeSolver'
import { Choices, QuestionText } from '@/components/assignments/shared'
import { Loading } from '@/components/ui'
import { errorText, formatDateTime } from '@/components/batches/shared'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'

export default function AssignmentPage({ params }: { params: { id: string } }) {
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState('')
  const [index, setIndex] = useState(0)
  const [saving, setSaving] = useState(false)
  const load = useCallback(() => api.get(`/student/assignments/${params.id}`).then(r => { setData(r.data); setError('') }).catch(e => setError(errorText(e, 'Could not load this assignment.'))), [params.id])
  useEffect(() => { load() }, [load])
  const q = data?.questions[index]
  const choose = async (selected: number) => {
    setSaving(true)
    try {
      await api.post(`/student/assignments/${params.id}/questions/${q.id}/answer`, { selected })
      setData((d: any) => ({ ...d, questions: d.questions.map((x: any) => x.id === q.id ? { ...x, selected, answered: true } : x) }))
    } catch (e) { toast.error(errorText(e)); load() } finally { setSaving(false) }
  }
  return (
    <div className="portal-page"><StudentReferenceShell /><main id="student-main" tabIndex={-1} className="portal-main">
      <Link href="/dashboard/student/assignments" className="ui-back"><ArrowLeft />All assignments</Link>
      {error ? <div role="alert" className="portal-error">{error}</div> : !data ? <Loading label="Loading assignment" /> : <>
        <div className="ui-section-head"><div><h1 className="ui-section-title" style={{ fontSize: 28 }}>{data.title}</h1><p className="ui-section-sub">{data.batchName} · {data.closed ? 'Closed' : 'Due'} {formatDateTime(data.dueAt)}{!data.closed && '. Answers save as you go.'}</p></div></div>
        {data.description && <p style={{ whiteSpace: 'pre-wrap', marginBottom: 16 }}>{data.description}</p>}
        <nav className="ui-tabs" aria-label="Questions" style={{ marginBottom: 20 }}>{data.questions.map((x: any, i: number) => <button key={x.id} className={`ui-tab ${i === index ? 'is-active' : ''}`} aria-current={i === index} aria-label={`Question ${i + 1}${x.answered ? ', answered' : ''}`} onClick={() => setIndex(i)}>{i + 1}{x.answered && <Check size={14} color="var(--success)" />}</button>)}</nav>
        {q.type === 'PQ' ? <>{q.best !== null && <p className="ui-hint" style={{ marginBottom: 10 }}>Your best result: {Math.round(q.best * 100)}%</p>}<CodeSolver key={q.id} question={q} path={`/student/assignments/${params.id}/questions/${q.id}`} closed={data.closed} onGraded={load} /></>
          : <div className="ui-card ui-card-pad" style={{ gap: 18, maxWidth: 860 }}><QuestionText question={q} />
            <Choices key={q.id} name={`Question ${index + 1}`} options={q.options} selected={q.selected} correctIndex={q.correctIndex} disabled={saving} onSelect={choose} />
            {q.explanation && <div><h2 className="ui-label">Explanation</h2><MarkdownRenderer content={q.explanation} /></div>}</div>}
        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}><button className="ui-btn ui-btn-secondary" disabled={index === 0} onClick={() => setIndex(i => i - 1)}>Previous</button><button className="ui-btn ui-btn-secondary" disabled={index === data.questions.length - 1} onClick={() => setIndex(i => i + 1)}>Next question</button></div>
      </>}
    </main></div>
  )
}
