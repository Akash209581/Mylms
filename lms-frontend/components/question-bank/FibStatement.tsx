'use client'

import React from 'react'
import MarkdownRenderer from '@/components/editor/MarkdownRenderer'

interface FibStatementProps {
  statement: string
  mode: 'input' | 'preview' | 'review'
  values?: string[]
  expectedValues?: string[]
  onChange?: (index: number, value: string) => void
  theme?: 'dark' | 'light'
}

type Segment =
  | { type: 'code'; lang: string; content: string }
  | { type: 'text'; content: string }

function splitByCodeBlocks(raw: string): Segment[] {
  const segments: Segment[] = []
  const regex = /```([^\n`]*)\n?([\s\S]*?)```/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: raw.slice(lastIndex, match.index) })
    }
    segments.push({
      type: 'code',
      lang: (match[1] || '').trim(),
      content: match[2].replace(/\n$/, ''),
    })
    lastIndex = regex.lastIndex
  }

  if (lastIndex < raw.length) {
    segments.push({ type: 'text', content: raw.slice(lastIndex) })
  }

  return segments
}

/** Counts how many [BLANK] placeholders appear in a statement (case-insensitive). */
export function countFibBlanks(text: string): number {
  if (!text) return 0
  const matches = text.match(/\[BLANK\]/gi)
  return matches ? matches.length : 0
}

export default function FibStatement({
  statement,
  mode,
  values = [],
  expectedValues = [],
  onChange,
  theme = 'dark',
}: FibStatementProps) {
  if (!statement?.trim()) {
    return (
      <p className={theme === 'light' ? 'text-slate-400 italic text-sm' : 'text-slate-400 italic text-sm'}>
        No statement provided.
      </p>
    )
  }

  const segments = splitByCodeBlocks(statement)
  let blankCursor = 0

  const renderBlankSlot = (blankIdx: number, inCode: boolean) => {
    const val = values[blankIdx] ?? ''
    const expected = expectedValues[blankIdx] ?? ''

    if (mode === 'input') {
      const widthCh = Math.max(10, Math.min(28, (val || '').length + 4))
      return (
        <input
          key={`blank-input-${blankIdx}`}
          type="text"
          value={val}
          onChange={(e) => onChange?.(blankIdx, e.target.value)}
          placeholder={`Blank ${blankIdx + 1}`}
          aria-label={`Blank ${blankIdx + 1}`}
          style={{ width: `${widthCh}ch` }}
          className={`inline-block align-baseline mx-1 px-2.5 py-0.5 rounded-lg border-2 font-mono text-sm font-semibold transition-all focus:outline-none ${
            inCode
              ? 'bg-slate-900 border-indigo-400/70 text-emerald-300 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/30'
              : theme === 'light'
                ? 'bg-white border-indigo-400 text-indigo-700 placeholder:text-slate-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20'
                : 'bg-slate-950 border-indigo-400/70 text-indigo-200 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/30'
          }`}
        />
      )
    }

    if (mode === 'preview') {
      return (
        <span
          key={`blank-preview-${blankIdx}`}
          className={`inline-flex items-center gap-1.5 mx-1 px-2.5 py-0.5 rounded-lg border font-mono text-xs sm:text-sm font-bold align-baseline ${
            inCode
              ? 'bg-indigo-500/25 border-indigo-400/60 text-indigo-200'
              : 'bg-indigo-50 border-indigo-300 text-indigo-700'
          }`}
          title={`Blank ${blankIdx + 1}: ${expected || 'Unset'}`}
        >
          <span className="text-[10px] opacity-75">#{blankIdx + 1}</span>
          <span>{expected || '______'}</span>
        </span>
      )
    }

    // review mode
    const isCorrect =
      expected !== '' && val.trim().toLowerCase() === expected.trim().toLowerCase()
    const isFilled = val.trim().length > 0

    return (
      <span
        key={`blank-review-${blankIdx}`}
        className={`inline-flex items-center gap-1 mx-1 px-2 py-0.5 rounded-md border font-mono text-xs font-bold align-baseline ${
          isCorrect
            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
            : isFilled
              ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
              : 'bg-slate-800 border-slate-600 text-slate-400'
        }`}
      >
        <span>#{blankIdx + 1}:</span>
        <span>{isFilled ? val : 'Skipped'}</span>
        {expected && !isCorrect && (
          <span className="text-emerald-400 font-semibold ml-1">(Ans: {expected})</span>
        )}
      </span>
    )
  }

  /** Renders a text segment that may contain inline backticks (`code`) and [BLANK] tokens */
  const renderTextWithBlanks = (text: string) => {
    // Split out inline code spans `...` first so backticks containing [BLANK] render cleanly inside <code>
    const inlineParts = text.split(/(`[^`\n]+`)/g)
    return inlineParts.map((chunk, cIdx) => {
      const isInlineCode = chunk.startsWith('`') && chunk.endsWith('`') && chunk.length >= 2
      const inner = isInlineCode ? chunk.slice(1, -1) : chunk
      const hasBlank = /\[BLANK\]/i.test(inner)

      if (!hasBlank) {
        if (isInlineCode) {
          return (
            <code
              key={`ic-${cIdx}`}
              className={`px-1.5 py-0.5 rounded font-mono text-xs border ${
                theme === 'light'
                  ? 'bg-slate-100 text-slate-800 border-slate-200'
                  : 'bg-slate-800 text-indigo-200 border-slate-700'
              }`}
            >
              {inner}
            </code>
          )
        }
        // Check if chunk has simple markdown (images, links, math, headings)
        if (/!\[|^\s*#{1,3}\s|\$\$|\[[^\]]+\]\([^)]+\)/m.test(inner)) {
          return <MarkdownRenderer key={`md-${cIdx}`} content={inner} className="inline-block w-full" />
        }
        return (
          <span key={`txt-${cIdx}`} className="whitespace-pre-wrap">
            {inner}
          </span>
        )
      }

      const blankParts = inner.split(/(\[BLANK\])/gi)
      const rendered = blankParts.map((part, pIdx) => {
        if (/^\[BLANK\]$/i.test(part)) {
          const idx = blankCursor++
          return renderBlankSlot(idx, isInlineCode)
        }
        if (!part) return null
        return <React.Fragment key={`p-${cIdx}-${pIdx}`}>{part}</React.Fragment>
      })

      if (isInlineCode) {
        return (
          <code
            key={`icb-${cIdx}`}
            className={`px-1.5 py-1 rounded font-mono text-xs sm:text-sm border inline-flex flex-wrap items-center gap-0.5 ${
              theme === 'light'
                ? 'bg-slate-100 text-slate-800 border-slate-200'
                : 'bg-slate-800 text-slate-100 border-slate-700'
            }`}
          >
            {rendered}
          </code>
        )
      }

      return (
        <span key={`tb-${cIdx}`} className="whitespace-pre-wrap">
          {rendered}
        </span>
      )
    })
  }

  return (
    <div className="space-y-4">
      {segments.map((seg, sIdx) => {
        if (seg.type === 'code') {
          const codeParts = seg.content.split(/(\[BLANK\])/gi)
          return (
            <div
              key={`seg-code-${sIdx}`}
              className="rounded-2xl overflow-hidden border border-slate-700/80 bg-slate-950 shadow-lg"
            >
              <div className="px-4 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                <span className="text-[11px] font-mono font-bold text-indigo-300 flex items-center gap-1.5">
                  <span>💻</span> Code Snippet
                </span>
                {seg.lang && (
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                    {seg.lang}
                  </span>
                )}
              </div>
              <pre className="p-4 sm:p-5 overflow-x-auto font-mono text-xs sm:text-sm text-slate-100 leading-loose whitespace-pre">
                <code>
                  {codeParts.map((part, pIdx) => {
                    if (/^\[BLANK\]$/i.test(part)) {
                      const idx = blankCursor++
                      return renderBlankSlot(idx, true)
                    }
                    return <React.Fragment key={`cp-${pIdx}`}>{part}</React.Fragment>
                  })}
                </code>
              </pre>
            </div>
          )
        }

        return (
          <div
            key={`seg-text-${sIdx}`}
            className={`text-base sm:text-lg leading-loose ${
              theme === 'light' ? 'text-slate-800' : 'text-slate-100'
            }`}
          >
            {renderTextWithBlanks(seg.content)}
          </div>
        )
      })}
    </div>
  )
}
