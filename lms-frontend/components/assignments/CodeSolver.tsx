'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Play, Send } from 'lucide-react'
import MarkdownRenderer from '@/components/editor/MarkdownRenderer'
import { StatusBadge } from '@/components/ui'
import { errorText, formatDateTime } from '@/components/batches/shared'
import { api } from '@/lib/api'
import { RUNTIME_LANG_KEYS, starterForLanguage, toRuntimeLang } from '@/lib/starter-code'
import { QuestionText } from './shared'

const Editor = dynamic(() => import('@monaco-editor/react'), { ssr: false, loading: () => <div className="ui-loading">Loading editor…</div> })
const LANGUAGES: Record<string, string> = { python: 'Python 3', java: 'Java', c: 'C', cpp: 'C++', javascript: 'JavaScript' }
const RESULT: Record<string, [string, string]> = {
  PENDING: ['PENDING', 'Grading'], ACCEPTED: ['PASSED', 'All tests passed'], PARTIAL: ['PENDING', 'Some tests passed'],
  WRONG_ANSWER: ['FAILED', 'Wrong answer'], COMPILATION_ERROR: ['FAILED', 'Did not compile'], RUNTIME_ERROR: ['FAILED', 'Crashed'],
  TIME_LIMIT_EXCEEDED: ['FAILED', 'Too slow'], MEMORY_LIMIT_EXCEEDED: ['FAILED', 'Too much memory'], SYSTEM_ERROR: ['INACTIVE', 'Not graded'],
}
export const ResultBadge = ({ status }: { status: string }) => { const [tone, label] = RESULT[status] || ['DRAFT', status]; return <StatusBadge status={tone} label={label} /> }

const Output = ({ label, children }: { label: string; children?: string }) => (
  <div><span className="ui-hint">{label}</span><pre style={{ margin: '4px 0 0', padding: 10, borderRadius: 8, background: 'var(--bg-raised)', color: 'var(--text-primary)', fontSize: 13, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 220, overflowY: 'auto' }}>{children || '(empty)'}</pre></div>
)

/** `path` is the question's API base: `${path}/code` submits and `${path}/history` lists past submissions. */
export default function CodeSolver({ question, path, closed, onGraded }: { question: any; path: string; closed?: boolean; onGraded?: () => void }) {
  const allowed: string[] = Array.from(new Set((question.allowedLanguages?.length ? question.allowedLanguages : RUNTIME_LANG_KEYS).map((l: string) => toRuntimeLang(l))))
  const [language, setLanguage] = useState(allowed[0])
  const [code, setCode] = useState('')
  const [stdin, setStdin] = useState(question.samples?.[0]?.input || '')
  const [run, setRun] = useState<any>(null)
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null)
  const [result, setResult] = useState<any>(null)
  const [history, setHistory] = useState<any[]>([])
  const [error, setError] = useState('')
  const alive = useRef(true)
  const draftKey = (lang: string) => `code-draft:${path}:${lang}`

  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => {
    let draft: string | null = null
    try { draft = localStorage.getItem(draftKey(language)) } catch { /* storage unavailable */ }
    setCode(draft ?? starterForLanguage(question.codeSnippet, language))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, path])
  const loadHistory = useCallback(() => api.get(`${path}/history`).then(r => { if (alive.current) setHistory(r.data) }).catch(() => { /* history is optional */ }), [path])
  useEffect(() => { loadHistory() }, [loadHistory])

  const change = (value = '') => { setCode(value); try { localStorage.setItem(draftKey(language), value) } catch { /* storage unavailable */ } }

  const runCode = async () => {
    setBusy('run'); setError(''); setRun(null); setResult(null)
    try { const { data } = await api.post('/compiler/run', { language, code, stdin }); if (alive.current) setRun(data) }
    catch (e) { if (alive.current) setError(errorText(e, 'Could not run your code.')) }
    finally { if (alive.current) setBusy(null) }
  }
  const submit = async () => {
    setBusy('submit'); setError(''); setRun(null); setResult(null)
    try {
      const { data } = await api.post(`${path}/code`, { language, code })
      let latest: any = { status: 'PENDING' }
      while (alive.current && latest.status === 'PENDING') {
        await new Promise(resolve => setTimeout(resolve, 2000))
        latest = (await api.get(`/student/submissions/${data.id}`)).data
      }
      if (alive.current) { setResult(latest); loadHistory(); onGraded?.() }
    } catch (e) { if (alive.current) setError(errorText(e, 'Could not submit your code.')) }
    finally { if (alive.current) setBusy(null) }
  }

  return (
    <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', alignItems: 'start' }}>
      <div className="ui-card ui-card-pad" style={{ gap: 16, minWidth: 0 }}>
        <QuestionText question={question} />
        {[['Input format', question.inputFormat], ['Output format', question.outputFormat], ['Constraints', question.constraints]].map(([label, text]) => text && <div key={label}><h3 className="ui-label">{label}</h3><MarkdownRenderer content={text} /></div>)}
        {question.samples?.map((s: any, i: number) => <div key={i} style={{ display: 'grid', gap: 8 }}><h3 className="ui-label">Example {i + 1}</h3><Output label="Input">{s.input}</Output><Output label="Output">{s.output}</Output>{s.explanation && <p className="ui-hint">{s.explanation}</p>}</div>)}
      </div>
      <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
        <div className="ui-card" style={{ overflow: 'hidden' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: 12, alignItems: 'center' }}>
            <select className="ui-select" aria-label="Language" style={{ width: 'auto' }} value={language} disabled={!!busy} onChange={e => setLanguage(e.target.value)}>{allowed.map(l => <option key={l} value={l}>{LANGUAGES[l]}</option>)}</select>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
              <button className="ui-btn ui-btn-secondary" disabled={!!busy || !code.trim()} onClick={runCode}><Play />{busy === 'run' ? 'Running…' : 'Run'}</button>
              {!closed && <button className="ui-btn ui-btn-primary" disabled={!!busy || !code.trim()} onClick={submit}><Send />{busy === 'submit' ? 'Grading…' : 'Submit'}</button>}
            </div>
          </div>
          <Editor height="380px" theme="vs-dark" language={language} value={code} onChange={change} options={{ minimap: { enabled: false }, fontSize: 14, scrollBeyondLastLine: false, automaticLayout: true, ariaLabel: 'Code editor' }} />
        </div>
        <label className="ui-field"><span className="ui-label">Input for Run</span><textarea className="ui-textarea" style={{ minHeight: 64, fontFamily: 'monospace' }} value={stdin} onChange={e => setStdin(e.target.value)} /></label>
        <div aria-live="polite" style={{ display: 'grid', gap: 12 }}>
          {error && <div className="ui-alert is-danger" role="alert">{error}</div>}
          {run && <div className="ui-card ui-card-pad" style={{ gap: 10 }}>{run.stdout && <Output label="Output">{run.stdout}</Output>}{(run.compilationError || run.stderr || run.error) ? <Output label="Errors">{run.compilationError || run.stderr || run.error}</Output> : !run.stdout && <Output label="Output">{run.message}</Output>}</div>}
          {result && <div className="ui-card ui-card-pad" style={{ gap: 12 }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><ResultBadge status={result.status} />{result.total > 0 && <span className="ui-num">{result.passed} of {result.total} tests passed</span>}</div>
            {result.status === 'SYSTEM_ERROR' && <p className="ui-muted">The code runner had a problem, so this attempt does not count. Please submit again.</p>}
            {result.result?.compilationError && <Output label="Compiler message">{result.result.compilationError}</Output>}
            {(() => { const failed = result.result?.cases?.find((c: any) => !c.passed)
              return failed ? <><Output label="Input">{failed.input}</Output><Output label="Expected">{failed.expected}</Output><Output label="Your output">{failed.actual}</Output>{failed.stderr && <Output label="Errors">{failed.stderr}</Output>}</>
                : result.passed < result.total && !result.result?.compilationError && <p className="ui-muted">The examples pass, but a hidden test does not. Check edge cases.</p> })()}
          </div>}
        </div>
        {history.length > 0 && <details className="ui-card ui-card-pad"><summary style={{ cursor: 'pointer', fontWeight: 600 }}>Past submissions ({history.length})</summary>
          <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>{history.map(h => <div key={h.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', fontSize: 13 }}><ResultBadge status={h.status} /><span className="ui-num">{h.total ? `${h.passed}/${h.total}` : ''}</span><span className="ui-muted">{LANGUAGES[h.language]} · {formatDateTime(h.createdAt)}</span>
            {allowed.includes(h.language) && <button className="ui-btn ui-btn-sm ui-btn-ghost" style={{ marginLeft: 'auto' }} disabled={!!busy} onClick={() => { try { localStorage.setItem(draftKey(h.language), h.code) } catch { /* storage unavailable */ } if (h.language === language) setCode(h.code); else setLanguage(h.language) }}>Load code</button>}</div>)}</div></details>}
      </div>
    </div>
  )
}
