import { useEffect, useRef, useState } from 'react'
import { CLAIMS, GUIDELINES, RETAILER_RULES } from '../data/sampleData'
import { checkElement, hasFail } from '../domain/rules'
import { ELEMENT_LABELS, type Check, type Element, type ElementKey } from '../domain/types'
import { useStore } from '../state/store'
import { MockTag } from './MockTag'

const ICON = { pass: '✓', warn: '!', fail: '✕' } as const
const COLOR = {
  pass: 'text-[var(--acos-deep)]',
  warn: 'text-[var(--acos-deep)] ',
  fail: 'text-[var(--acos-pink)] font-bold',
} as const

/**
 * Rule checks. Failures take the slide's var(--acos-pink); pass `onJump` and a failure
 * becomes a button that moves to the field it is about.
 */
export function RuleChecks({ checks, onJump }: { checks: Check[]; onJump?: () => void }) {
  return (
    <ul className="space-y-0.5 text-xs" aria-label="Rule checks" aria-live="polite">
      {checks.map((c) => {
        const body = (
          <>
            <span aria-hidden className="w-3 font-bold">
              {ICON[c.status]}
            </span>
            <span className="sr-only">{c.status}:</span>
            <span>
              <b>{c.label}</b> – {c.detail}
            </span>
          </>
        )
        const jumpable = onJump && c.status === 'fail'
        return (
          <li key={c.id} className={`flex gap-1.5 ${COLOR[c.status]}`}>
            {jumpable ? (
              <button type="button" onClick={onJump} className="flex gap-1.5 text-left underline underline-offset-2" title="Go to this field">
                {body}
              </button>
            ) : (
              body
            )}
          </li>
        )
      })}
    </ul>
  )
}

const btn =
  'acos-t border border-[var(--acos-line)] px-2 py-1 text-xs font-medium hover:border-[var(--acos-purple)] disabled:cursor-not-allowed disabled:opacity-40'

/** How long the pointer must rest on a card before it counts as read. */
export const SEEN_DWELL_MS = 800

export function ElementCard({ el, seen, onSeen }: { el: Element; seen?: boolean; onSeen?: (key: ElementKey) => void }) {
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

  // Dwell timer: a pointer passing over the card while scrolling should not
  // count as having read it, so the mark only lands after SEEN_DWELL_MS.
  const dwell = useRef<number | null>(null)
  const clearDwell = () => {
    if (dwell.current !== null) {
      window.clearTimeout(dwell.current)
      dwell.current = null
    }
  }
  useEffect(() => clearDwell, [])
  const startDwell = () => {
    if (!onSeen || seen) return
    clearDwell()
    dwell.current = window.setTimeout(() => onSeen(key), SEEN_DWELL_MS)
  }
  // Keyboard and screen-reader users never hover, so focus counts immediately.
  const markNow = () => {
    clearDwell()
    if (onSeen && !seen) onSeen(key)
  }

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
      onMouseEnter={startDwell}
      onMouseLeave={clearDwell}
      onFocusCapture={markNow}
      className={`acos-t border bg-[var(--acos-bg)] p-3 ${failing ? 'border-[var(--acos-pink)]' : 'border-[var(--acos-line)]'}`}
    >
      <header className="mb-1.5 flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-bold">{ELEMENT_LABELS[key]}</h4>
        {onSeen && (
          <span
            title={seen ? 'You have looked at this element' : `Rest the pointer here for ${SEEN_DWELL_MS / 1000}s to mark it read`}
            className={`acos-t px-1.5 text-[10px] font-bold uppercase ${seen ? 'bg-[var(--acos-lilac)] text-[var(--acos-deep)]' : 'border border-dashed border-[var(--acos-tbd-line)] text-[var(--acos-muted)]'}`}
          >
            {seen ? 'Read' : 'Not read'}
          </span>
        )}
        {locked && <span className="bg-[var(--acos-tbd-bg)] px-1.5 text-[10px] font-bold uppercase text-[var(--acos-muted)]">Locked</span>}
        {el.approved && (
          <span className="bg-[var(--acos-lilac)] px-1.5 text-[10px] font-bold uppercase text-[var(--acos-deep)]">✓ Approved</span>
        )}
        {isBusy && (
          <span className="text-xs text-[var(--acos-purple)]">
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
          className="w-full border border-[var(--acos-purple)] bg-[var(--acos-bg)] p-2 text-sm"
        />
      ) : (
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{el.text}</p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-1" aria-label="Based on">
        <span className="text-[11px] text-[var(--acos-muted)]">Based on:</span>
        {refs.map((r) => (
          <button
            key={r}
            onMouseEnter={() => dispatch({ type: 'highlight', refs: [r] })}
            onFocus={() => dispatch({ type: 'highlight', refs: [r] })}
            onMouseLeave={() => dispatch({ type: 'highlight', refs: [] })}
            onBlur={() => dispatch({ type: 'highlight', refs: [] })}
            onClick={() => dispatch({ type: 'highlight', refs })}
            className="acos-t bg-[var(--acos-lilac)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--acos-deep)] hover:bg-[var(--acos-purple)] hover:text-[var(--acos-on-purple)]"
          >
            {r}
          </button>
        ))}
      </div>
      {el.note && (
        <p className="mt-1.5 bg-[var(--acos-lilac-light)] px-2 py-1 text-xs text-[var(--acos-deep)]">
          Source note: {el.note}
        </p>
      )}

      <div className="mt-2">
        <RuleChecks checks={checks} />
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {editing ? (
          <>
            <button className={btn + ' !border-[var(--acos-purple)] bg-[var(--acos-purple)] text-[var(--acos-on-purple)]'} onClick={save}>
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
            className={btn + ' !border-[var(--acos-deep)] font-bold text-[var(--acos-deep)]'}
            disabled={!reviewer || failing || editing}
            onClick={() => dispatch({ type: 'approveElement', key })}
            title={!reviewer ? 'Switch to Reviewer to approve' : failing ? 'Blocked: fix failing checks' : undefined}
          >
            Approve element
          </button>
        )}
      </div>

      {showTools && (
        <div className="mt-2 grid gap-2 border border-dashed border-[var(--acos-line)] p-2 text-xs  sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-medium">Add source note</label>
            <div className="flex gap-1">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Scent wording from pack back panel"
                className="min-w-0 flex-1 border border-[var(--acos-line)] bg-white px-2 py-1  "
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
                className="min-w-0 flex-1 border border-[var(--acos-line)] bg-white px-2 py-1  "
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
