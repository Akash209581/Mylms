'use client'
import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { ArrowLeft, Play, Send } from 'lucide-react'
import StudentReferenceShell from '@/components/layout/StudentReferenceShell'
import MarkdownRenderer from '@/components/editor/MarkdownRenderer'
import { Difficulty } from '@/components/assignments/shared'
import { errorText } from '@/components/batches/shared'
import { ErrorBox, useApi } from '@/components/campus/shared'
import ResultTable from '@/components/sql/ResultTable'
import { Loading } from '@/components/ui'
import { api } from '@/lib/api'

const Editor = dynamic(() => import('@monaco-editor/react'), { ssr: false, loading: () => <div className="ui-loading">Loading editor…</div> })

export default function SqlQuestionPage({ params }: { params: { id: string } }) {
  const { data: q, error: loadError } = useApi(`/student/sql/${params.id}`, 'Could not load this question.')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null)
  const [response, setResponse] = useState<any>(null)
  const [error, setError] = useState('')
  useEffect(() => { if (q?.last) setQuery(q.last.query) }, [q])
  const send = async (action: 'run' | 'submit') => {
    setBusy(action); setError(''); setResponse(null)
    try { const { data } = await api.post(`/student/sql/${params.id}/${action}`, { query }); setResponse(action === 'run' ? { outcome: data } : data) } catch (e) { setError(errorText(e)) } finally { setBusy(null) }
  }
  const outcome = response?.outcome
  return (
    <div className="portal-page"><StudentReferenceShell /><main id="student-main" tabIndex={-1} className="portal-main">
      <Link href="/dashboard/student/sql" className="ui-back"><ArrowLeft />SQL Practice</Link>
      {loadError ? <ErrorBox text={loadError} /> : !q ? <Loading label="Loading question" /> : <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', alignItems: 'start' }}>
        <div className="ui-card ui-card-pad" style={{ gap: 16, minWidth: 0 }}><div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><h1 className="ui-section-title">{q.title}</h1><Difficulty value={q.difficulty} /></div>
          <MarkdownRenderer content={q.description} />{q.orderMatters && <p className="ui-hint">The order of the rows matters.</p>}
          <div><h2 className="ui-label">Expected result</h2>{q.expected ? <ResultTable result={q.expected} label="Expected result" /> : <p className="ui-muted">Not available</p>}</div>
          <details><summary className="ui-label" style={{ cursor: 'pointer' }}>Tables and data</summary><pre style={{ margin: '10px 0 0', padding: 12, borderRadius: 8, background: 'var(--bg-raised)', color: 'var(--text-primary)', fontSize: 13, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 320, overflowY: 'auto' }}>{q.setupSql}</pre></details></div>
        <div style={{ display: 'grid', gap: 14, minWidth: 0 }}><div className="ui-card" style={{ overflow: 'hidden' }}><div style={{ display: 'flex', gap: 8, padding: 12, alignItems: 'center', justifyContent: 'flex-end' }}><span className="ui-hint" style={{ marginRight: 'auto' }}>SQLite</span>
            <button className="ui-btn ui-btn-secondary" disabled={!!busy || !query.trim()} onClick={() => send('run')}><Play />{busy === 'run' ? 'Running…' : 'Run'}</button><button className="ui-btn ui-btn-primary" disabled={!!busy || !query.trim()} onClick={() => send('submit')}><Send />{busy === 'submit' ? 'Checking…' : 'Submit'}</button></div>
            <Editor height="260px" theme="vs-dark" language="sql" value={query} onChange={v => setQuery(v || '')} options={{ minimap: { enabled: false }, fontSize: 14, scrollBeyondLastLine: false, automaticLayout: true, ariaLabel: 'SQL editor' }} /></div>
          <div aria-live="polite" style={{ display: 'grid', gap: 12, minWidth: 0 }}>{error && <ErrorBox text={error} />}
            {response && 'correct' in response && <div className={`ui-alert ${response.correct ? 'is-success' : 'is-danger'}`}>{response.correct ? 'Correct! Well done.' : !outcome.ok ? 'Your query has an error.' : response.visibleOk ? 'This matches the sample data but not other data. Make sure you query the tables instead of typing the values.' : 'Not correct yet. Compare your result with the expected one.'}</div>}
            {outcome && (outcome.ok ? <ResultTable result={outcome.result} label="Your result" /> : <ErrorBox text={outcome.error} />)}</div></div>
      </div>}
    </main></div>
  )
}
