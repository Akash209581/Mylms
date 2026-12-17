'use client'

import React, { useRef, useState } from 'react'
import MarkdownRenderer from '@/components/editor/MarkdownRenderer'

interface MatchItemInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  label?: string
}

/**
 * Input field for Matching Question (MQ) options on both Left and Right sides (and distractors).
 * Supports plain text, inline code, and fenced multi-line code snippets with quick-insert buttons.
 */
export function MatchItemInput({
  value,
  onChange,
  placeholder = 'Enter text or code snippet...',
  label,
}: MatchItemInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [showPreview, setShowPreview] = useState(false)

  const insertSnippet = (before: string, after: string, fallback: string) => {
    const el = textareaRef.current
    if (!el) {
      onChange((value ? value + '\n' : '') + before + fallback + after)
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const selected = value.slice(start, end) || fallback
    const next = value.slice(0, start) + before + selected + after + value.slice(end)
    onChange(next)
    setTimeout(() => {
      el.focus()
      el.setSelectionRange(start + before.length, start + before.length + selected.length)
    }, 0)
  }

  const hasCodeOrMd = Boolean(
    value && (value.includes('```') || value.includes('`') || value.includes('\n'))
  )

  return (
    <div className="space-y-1.5 w-full">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {label ? (
          <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
            {label}
          </span>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => insertSnippet('```\n', '\n```', 'code snippet')}
            className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/30 transition-colors"
            title="Insert multi-line code snippet block"
          >
            &lt;/&gt; Code Block
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('`', '`', 'code')}
            className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 transition-colors"
            title="Insert inline code"
          >
            `inline`
          </button>
          {hasCodeOrMd && (
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors ${
                showPreview
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
              }`}
            >
              {showPreview ? 'Edit' : 'Preview'}
            </button>
          )}
        </div>
      </div>

      {showPreview ? (
        <div className="p-3 rounded-xl border border-slate-700 bg-slate-950/80 min-h-[56px]">
          <RichMatchContent content={value} theme="dark" />
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onInput={(e: any) => {
            e.target.style.height = 'auto'
            e.target.style.height = e.target.scrollHeight + 'px'
          }}
          placeholder={placeholder}
          rows={value?.includes('\n') ? Math.min(8, value.split('\n').length + 1) : 2}
          className="input-field text-sm font-mono pt-2.5 leading-relaxed w-full"
        />
      )}
    </div>
  )
}

/** Formats raw markdown / fenced code snippets into a single-line preview for <select> options */
export function formatMatchSelectLabel(raw: string, maxLength = 60): string {
  if (!raw) return ''
  const cleaned = raw
    .replace(/```[a-zA-Z0-9_+-]*\n?/g, '')
    .replace(/```/g, '')
    .replace(/`/g, '')
    .replace(/\s*\n+\s*/g, ' ↵ ')
    .trim()
  if (cleaned.length <= maxLength) return cleaned
  return `${cleaned.slice(0, maxLength - 3)}...`
}

interface RichMatchContentProps {
  content: string
  theme?: 'dark' | 'light'
}

/**
 * Renders a Matching Question option (Left or Right side) supporting
 * fenced code snippets, inline code, markdown, and images.
 */
export function RichMatchContent({ content, theme = 'dark' }: RichMatchContentProps) {
  if (!content) return null
  const trimmed = content.trim()
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3003'

  const isDirectImg =
    /^(https?:\/\/|data:image\/|\/uploads\/).+(\.(png|jpg|jpeg|gif|webp|svg)|;base64)/i.test(trimmed) ||
    /^\/uploads\/questions\/.+/i.test(trimmed) ||
    /\.(png|jpg|jpeg|gif|webp|svg)(\?.*)?$/i.test(trimmed)

  if (isDirectImg) {
    const fullSrc = trimmed.startsWith('/uploads/') ? `${API_URL}${trimmed}` : trimmed
    return (
      <img
        src={fullSrc}
        alt="Matching option visual"
        className="max-h-40 max-w-full rounded-xl object-contain border border-slate-700 bg-slate-950/70 p-1.5"
      />
    )
  }

  // If explicit fenced code block or inline markdown code/formatting is present, use MarkdownRenderer
  if (
    trimmed.includes('```') ||
    trimmed.includes('`') ||
    trimmed.includes('**') ||
    /^!\[.*?\]\(.*?\)/.test(trimmed)
  ) {
    return (
      <MarkdownRenderer
        content={trimmed}
        className={`text-xs sm:text-sm [&_pre]:!my-1.5 [&_pre]:!p-3 [&_pre]:!rounded-xl [&_pre]:!text-xs [&_p]:!mb-1 last:[&_p]:!mb-0 ${
          theme === 'light' ? 'text-slate-800' : 'text-slate-100'
        }`}
      />
    )
  }

  // Multi-line text without explicit ``` fences: render in clean monospace pre-wrap so code indentation is preserved
  if (trimmed.includes('\n')) {
    return (
      <pre
        className={`p-2.5 rounded-xl font-mono text-xs overflow-x-auto whitespace-pre-wrap leading-relaxed border ${
          theme === 'light'
            ? 'bg-slate-100 text-slate-800 border-slate-200'
            : 'bg-slate-950/90 text-slate-200 border-slate-800'
        }`}
      >
        {trimmed}
      </pre>
    )
  }

  return (
    <span
      className={`text-xs sm:text-sm font-medium whitespace-pre-wrap break-words leading-snug ${
        theme === 'light' ? 'text-slate-800' : 'text-slate-100'
      }`}
    >
      {trimmed}
    </span>
  )
}
