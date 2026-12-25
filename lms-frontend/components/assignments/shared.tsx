'use client'
import { Check, X } from 'lucide-react'
import MarkdownRenderer from '@/components/editor/MarkdownRenderer'

export const DIFFICULTIES = [['VERY_EASY', 'Very easy'], ['EASY', 'Easy'], ['MEDIUM', 'Medium'], ['HARD', 'Hard'], ['VERY_HARD', 'Very hard']] as const
const TONE: Record<string, string> = { VERY_EASY: 'is-success', EASY: 'is-success', MEDIUM: 'is-warning', HARD: 'is-danger', VERY_HARD: 'is-danger' }

export function Difficulty({ value }: { value: string }) {
  return <span className={`ui-badge no-dot ${TONE[value] || 'is-neutral'}`}>{DIFFICULTIES.find(([key]) => key === value)?.[1] || value}</span>
}

export const kindLabel = (type: string) => type === 'PQ' ? 'Coding' : type === 'OP' ? 'Output' : 'MCQ'

/** Coding questions may store starter code per language as JSON; only choice questions show their snippet. */
export function QuestionText({ question }: { question: any }) {
  const { title, problemStatement: body, codeSnippet, type } = question
  return (
    <div style={{ display: 'grid', gap: 12, overflowWrap: 'anywhere' }}>
      <MarkdownRenderer content={title || ''} />
      {body && body !== title && <MarkdownRenderer content={body} />}
      {type !== 'PQ' && codeSnippet && <pre className="ui-num" style={{ margin: 0, padding: 14, overflowX: 'auto', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-raised)', color: 'var(--text-primary)', fontSize: 13 }}>{codeSnippet}</pre>}
    </div>
  )
}

export function Choices({ options, selected, correctIndex, onSelect, disabled, name }: { options: string[]; selected: number | null; correctIndex?: number; onSelect?: (index: number) => void; disabled?: boolean; name: string }) {
  const revealed = correctIndex !== undefined
  return (
    <div role="radiogroup" aria-label={name} style={{ display: 'grid', gap: 8 }}>
      {options.map((option, i) => {
        const right = revealed && i === correctIndex, wrong = revealed && i === selected && !right
        const tone = right ? 'var(--success)' : wrong ? 'var(--error)' : selected === i ? 'var(--accent)' : 'var(--border)'
        return (
          <label key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '11px 14px', borderRadius: 8, border: `1px solid ${tone}`, background: right ? 'var(--success-soft)' : wrong ? 'var(--error-soft)' : selected === i ? 'var(--accent-soft)' : 'var(--bg-surface)', cursor: revealed || disabled ? 'default' : 'pointer', fontSize: 14 }}>
            <input type="radio" name={name} checked={selected === i} disabled={revealed || disabled} onChange={() => onSelect?.(i)} style={{ marginTop: 3 }} />
            <span style={{ flex: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{String(option).replace(/\\n/g, '\n')}</span>
            {right && <span style={{ color: 'var(--success)', display: 'inline-flex', gap: 4, alignItems: 'center' }}><Check size={16} />Correct</span>}
            {wrong && <span style={{ color: 'var(--error)', display: 'inline-flex', gap: 4, alignItems: 'center' }}><X size={16} />Your answer</span>}
          </label>
        )
      })}
    </div>
  )
}
