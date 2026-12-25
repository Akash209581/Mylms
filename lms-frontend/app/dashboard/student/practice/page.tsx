'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, Code2, ListChecks } from 'lucide-react'
import StudentReferenceShell from '@/components/layout/StudentReferenceShell'
import MarkdownRenderer from '@/components/editor/MarkdownRenderer'
import { Choices, Difficulty, DIFFICULTIES, QuestionText } from '@/components/assignments/shared'
import { EmptyState, Loading } from '@/components/ui'
import { errorText } from '@/components/batches/shared'
import { api } from '@/lib/api'

type Kind = 'MCQ' | 'CODING'
type Filter = { topic: string; company: string; difficulty: string }
const clean = (f: object) => Object.fromEntries(Object.entries(f).filter(([, v]) => v))

function Quiz({ filter, onExit }: { filter: Filter; onExit: () => void }) {
  const [round, setRound] = useState(0)
  const [questions, setQuestions] = useState<any[] | null>(null)
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    setQuestions(null); setAnswers({}); setResult(null); setError('')
    api.get('/student/practice/mcq', { params: { ...clean(filter), count: 10 } }).then(r => { if (active) setQuestions(r.data) }).catch(e => { if (active) setError(errorText(e, 'Could not load questions.')) })
    return () => { active = false }
  }, [filter, round])
  const check = async () => {
    setBusy(true); setError('')
    try { const { data } = await api.post('/student/practice/mcq/check', { answers: Object.entries(answers).map(([id, selected]) => ({ questionId: Number(id), selected })) }); setResult(data); window.scrollTo(0, 0) }
    catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  const count = Object.keys(answers).length
  return (
    <div style={{ display: 'grid', gap: 18, maxWidth: 860, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {result && <div className={`ui-result ${result.correct / result.total >= 0.5 ? 'is-pass' : 'is-fail'}`} role="status"><span>You got {result.correct} of {result.total} right</span><span className="ui-result-score">{Math.round((result.correct / result.total) * 100)}%</span></div>}
      {error && <div className="ui-alert is-danger" role="alert">{error}</div>}
      {!questions ? !error && <Loading label="Loading questions" /> : questions.length === 0 ? <EmptyState icon={ListChecks} title="No questions match">Try a different topic, company or difficulty.</EmptyState> : questions.map((q, i) => { const r = result?.results.find((x: any) => x.questionId === q.id); return (
        <article key={q.id} className="ui-card ui-card-pad" style={{ gap: 16 }}><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><strong>Question {i + 1}</strong><Difficulty value={q.difficulty} />{result && !r && <span className="ui-hint">Skipped</span>}</div>
          <QuestionText question={q} /><Choices name={`Question ${i + 1}`} options={q.options} selected={answers[q.id] ?? null} correctIndex={r?.correctIndex} disabled={!!result || busy} onSelect={s => setAnswers(a => ({ ...a, [q.id]: s }))} />
          {r?.explanation && <div><h3 className="ui-label">Explanation</h3><MarkdownRenderer content={r.explanation} /></div>}</article>) })}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}><button className="ui-btn ui-btn-secondary" onClick={onExit}>Back to practice</button>
        {result ? <button className="ui-btn ui-btn-primary" onClick={() => setRound(n => n + 1)}>More questions</button> : !!questions?.length && <button className="ui-btn ui-btn-primary" disabled={busy || count === 0} onClick={check}>{busy ? 'Checking…' : `Check ${count} answer${count === 1 ? '' : 's'}`}</button>}</div>
    </div>
  )
}

export default function PracticePage() {
  const [kind, setKind] = useState<Kind>('MCQ')
  const [filter, setFilter] = useState<Filter>({ topic: '', company: '', difficulty: '' })
  const [choices, setChoices] = useState<any>(null)
  const [problems, setProblems] = useState<any[] | null>(null)
  const [quiz, setQuiz] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    setChoices(null); setError('')
    api.get('/student/practice/filters', { params: { kind } }).then(r => { if (active) setChoices(r.data) }).catch(e => { if (active) setError(errorText(e, 'Could not load practice.')) })
    return () => { active = false }
  }, [kind])
  useEffect(() => {
    if (kind !== 'CODING') return
    let active = true
    setProblems(null)
    api.get('/student/practice/coding', { params: clean(filter) }).then(r => { if (active) setProblems(r.data) }).catch(e => { if (active) setError(errorText(e, 'Could not load problems.')) })
    return () => { active = false }
  }, [kind, filter])
  const select = (key: 'topic' | 'company', label: string, list?: any[]) => <label className="ui-field"><span className="ui-label">{label}</span><select className="ui-select" value={filter[key]} onChange={e => setFilter(f => ({ ...f, [key]: e.target.value }))}><option value="">All</option>{list?.map(x => <option key={x.name} value={x.name}>{x.name} ({x.count})</option>)}</select></label>
  const solved = problems?.filter(p => p.best === 1).length || 0
  return (
    <div className="portal-page"><StudentReferenceShell /><main id="student-main" tabIndex={-1} className="portal-main">
      <div className="portal-page-heading"><div><p className="portal-eyebrow">Interview preparation</p><h1>Practice</h1><p>Practise by topic or by company. It never affects your grades.</p></div></div>
      {quiz ? <Quiz filter={filter} onExit={() => setQuiz(false)} /> : <>
        <div className="ui-tabs" role="tablist" aria-label="Practice type" style={{ marginBottom: 20 }}>{([['MCQ', 'MCQ'], ['CODING', 'Coding']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={kind === k} className="ui-tab" onClick={() => { setKind(k); setFilter({ topic: '', company: '', difficulty: '' }) }}>{l}</button>)}</div>
        {error && <div className="ui-alert is-danger" role="alert" style={{ marginBottom: 16 }}>{error}</div>}
        <div className="ui-card ui-card-pad" style={{ marginBottom: 24, gap: 18 }}><div className="ui-form-grid">{select('topic', 'Topic', choices?.topics)}{select('company', 'Company', choices?.companies)}
          <label className="ui-field"><span className="ui-label">Difficulty</span><select className="ui-select" value={filter.difficulty} onChange={e => setFilter(f => ({ ...f, difficulty: e.target.value }))}><option value="">Any</option>{DIFFICULTIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label></div>
          {kind === 'MCQ' && <button className="ui-btn ui-btn-primary" style={{ justifySelf: 'start', alignSelf: 'flex-start' }} disabled={!choices} onClick={() => setQuiz(true)}>Start 10 questions</button>}</div>
        {kind === 'CODING' && (!problems ? !error && <Loading label="Loading problems" /> : problems.length === 0 ? <EmptyState icon={Code2} title="No coding problems match">Try a different topic, company or difficulty.</EmptyState> : <>
          <p className="ui-hint" style={{ marginBottom: 10 }}>{solved} of {problems.length} solved</p>
          <div className="ui-table-wrap"><table className="ui-table"><thead><tr><th>Problem</th><th>Difficulty</th><th>Status</th></tr></thead><tbody>{problems.map(p => <tr key={p.id}><td style={{ minWidth: 200 }}><Link href={`/dashboard/student/practice/${p.id}`}><strong>{p.title}</strong></Link><br /><span className="ui-muted">{p.topicNames}</span></td><td><Difficulty value={p.difficulty} /></td><td>{p.best === 1 ? <span style={{ color: 'var(--success)', display: 'inline-flex', gap: 5, alignItems: 'center' }}><Check size={16} />Solved</span> : p.best !== null ? 'Tried' : <span className="ui-muted">New</span>}</td></tr>)}</tbody></table></div></>)}
      </>}
    </main></div>
  )
}
