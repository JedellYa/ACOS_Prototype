import { useState } from 'react'
import { CLAIMS, GUIDELINES, RETAILER_RULES } from '../data/sampleData'
import { checkElement, hasFail } from '../domain/rules'
import { ELEMENT_LABELS, type Check, type Element, type ElementKey } from '../domain/types'
import { useStore } from '../state/store'
import { MockTag } from './MockTag'

const ICON = { pass: '✓', warn: '!', fail: '✕' } as const
const COLOR = {
  pass: 'text-emerald-700 dark:text-emerald-400',
  warn: 'text-amber-700 dark:text-amber-400',
  fail: 'text-rose-700 dark:text-rose-400',
} as const

export function RuleChecks({ checks }: { checks: Check[] }) {
  return (
    <ul className="space-y-0.5 text-xs" aria-label="Rule checks" aria-live="polite">
      {checks.map((c) => (
        <li key={c.id} className={`flex gap-1.5 ${COLOR[c.status]}`}>
          <span aria-hidden className="w-3 font-bold">
            {ICON[c.status]}
          </span>
          <span className="sr-only">{c.status}:</span>
          <span>
            <b>{c.label}</b> – {c.detail}
          </span>
        </li>
      ))}
    </ul>
  )
}

const btn =
  'rounded border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:hover:bg-slate-800'

export function ElementCard({ el }: { el: Element }) {
  const { state, dispatch, busy, regenerate } = useStore()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(el.text)
  const [showTools, setShowTools] = useState(false)
  const [note, setNote] = useState('')
  const [instr, setInstr] = useState('')
  const key: ElementKey = el.key
  const isBusy = busy.has(key) || busy.has('all')
  const creator = state.role === 'Creator'
  const reviewer = state.role === 'Reviewer'

  const liveText = editing ? draft : el.text
  const checks = checkElement(key, liveText, RETAILER_RULES, CLAIMS, GUIDELINES)
  const failing = hasFail(checks)
  const locked = el.locked
  const refs = el.sourceRefs

  const startEdit = () => {
    setDraft(el.text)
    setEditing(true)
  }
  const save = () => {
    dispatch({ type: 'edit', key, text: draft })
    setEditing(false)
  }

  return (
    <article
      aria-label={ELEMENT_LABELS[key]}
      className={`rounded-lg border bg-white p-3 dark:bg-slate-900 ${failing ? 'border-rose-300 dark:border-rose-800' : 'border-slate-200 dark:border-slate-700'}`}
    >
      <header className="mb-1.5 flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-semibold">{ELEMENT_LABELS[key]}</h4>
        {locked && <span className="rounded bg-slate-200 px-1.5 text-[10px] font-semibold dark:bg-slate-700">🔒 LOCKED</span>}
        {el.approved && (
          <span className="rounded bg-emerald-100 px-1.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            ✓ APPROVED
          </span>
        )}
        {isBusy && (
          <span className="text-xs text-blue-600 dark:text-blue-400">
            Generating… <MockTag kind="mocked" />
          </span>
        )}
      </header>

      {editing ? (
        <textarea
          autoFocus
          aria-label={`Edit ${ELEMENT_LABELS[key]}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(false)
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save()
          }}
          rows={key === 'description' ? 6 : 3}
          className="w-full rounded border border-blue-400 bg-white p-2 text-sm dark:bg-slate-950"
        />
      ) : (
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{el.text}</p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-1" aria-label="Based on">
        <span className="text-[11px] text-slate-500 dark:text-slate-400">Based on:</span>
        {refs.map((r) => (
          <button
            key={r}
            onMouseEnter={() => dispatch({ type: 'highlight', refs: [r] })}
            onFocus={() => dispatch({ type: 'highlight', refs: [r] })}
            onMouseLeave={() => dispatch({ type: 'highlight', refs: [] })}
            onBlur={() => dispatch({ type: 'highlight', refs: [] })}
            onClick={() => dispatch({ type: 'highlight', refs })}
            className="rounded-full border border-blue-300 bg-blue-50 px-2 py-0.5 font-mono text-[10px] text-blue-800 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200"
          >
            {r}
          </button>
        ))}
      </div>
      {el.note && (
        <p className="mt-1.5 rounded bg-yellow-50 px-2 py-1 text-xs text-yellow-900 dark:bg-yellow-950 dark:text-yellow-200">
          📝 Source note: {el.note}
        </p>
      )}

      <div className="mt-2">
        <RuleChecks checks={checks} />
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {editing ? (
          <>
            <button className={btn + ' !border-blue-600 !bg-blue-600 text-white'} onClick={save}>
              Save edit
            </button>
            <button className={btn} onClick={() => setEditing(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button
            className={btn}
            disabled={!creator || locked || isBusy}
            onClick={startEdit}
            title={!creator ? 'Switch to Creator to edit' : locked ? 'Unlock first' : undefined}
          >
            Edit
          </button>
        )}
        <button
          className={btn}
          disabled={!creator || locked || el.approved || isBusy}
          onClick={() => regenerate(key)}
          title={el.approved ? 'Withdraw approval first' : locked ? 'Unlock first' : 'Regenerate only this element'}
        >
          Regenerate
        </button>
        <button className={btn} disabled={!creator} onClick={() => dispatch({ type: 'lock', key })}>
          {locked ? 'Unlock' : 'Lock'}
        </button>
        <button className={btn} onClick={() => setShowTools((s) => !s)} aria-expanded={showTools}>
          Copywriter tools
        </button>
        {el.approved ? (
          <button className={btn} disabled={!reviewer && state.role !== 'Approver'} onClick={() => dispatch({ type: 'withdrawElement', key })}>
            Withdraw approval
          </button>
        ) : (
          <button
            className={btn + ' !border-emerald-600 text-emerald-800 dark:text-emerald-300'}
            disabled={!reviewer || failing || editing}
            onClick={() => dispatch({ type: 'approveElement', key })}
            title={!reviewer ? 'Switch to Reviewer to approve' : failing ? 'Blocked: fix failing checks' : undefined}
          >
            Approve element
          </button>
        )}
      </div>

      {showTools && (
        <div className="mt-2 grid gap-2 rounded border border-dashed border-slate-300 p-2 text-xs dark:border-slate-600 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-medium">Add source note</label>
            <div className="flex gap-1">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Scent wording from pack back panel"
                className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-600 dark:bg-slate-950"
              />
              <button
                className={btn}
                disabled={!note.trim()}
                onClick={() => {
                  dispatch({ type: 'note', key, note: note.trim() })
                  setNote('')
                }}
              >
                Add
              </button>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium">
              Rewrite this section <MockTag kind="mocked" />
            </label>
            <div className="flex gap-1">
              <input
                value={instr}
                onChange={(e) => setInstr(e.target.value)}
                placeholder='e.g. "make it shorter"'
                className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-600 dark:bg-slate-950"
              />
              <button
                className={btn}
                disabled={!creator || locked || el.approved || isBusy || !instr.trim()}
                onClick={() => {
                  regenerate(key, instr.trim())
                  setInstr('')
                }}
              >
                Rewrite
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  )
}
