import { useCallback, useEffect, useRef, useState } from 'react'
import { ELEMENT_KEYS, ELEMENT_LABELS } from '../domain/types'
import { failingFor, useStore } from '../state/store'
import { GcosThumb } from './GcosPanel'
import { SEEN_DWELL_MS } from './ElementCard'
import { MockTag } from './MockTag'
import { ElementCard } from './ElementCard'
import { ReuseDialog } from './ReuseDialog'

export function OutputPanel() {
  const { state, dispatch, busy, generateAll } = useStore()
  const [reuse, setReuse] = useState(false)
  const [note, setNote] = useState('')
  // Which items the current reader has actually looked at — the ten copy
  // elements plus 'image'. Deliberately not persisted: switching role or
  // reloading makes you look again.
  const [seen, setSeen] = useState<Set<string>>(new Set())
  const markSeen = useCallback((k: string) => setSeen((s) => (s.has(k) ? s : new Set(s).add(k))), [])
  if (!state.elements) return null
  const els = state.elements
  const creator = state.role === 'Creator'
  const reviewer = state.role === 'Reviewer'
  const outline =
    'acos-t border border-[var(--acos-line)] px-2.5 py-1 text-xs font-medium hover:border-[var(--acos-purple)] disabled:opacity-40'
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-base font-semibold">
          Generated content <MockTag kind="mocked" />
        </h2>
        <button
          disabled={!creator || busy.has('all')}
          onClick={generateAll}
          className={outline}
          title="Skips locked and approved elements"
        >
          {busy.has('all') ? 'Generating…' : 'Regenerate all unlocked'}
        </button>
        <button disabled={!creator} onClick={() => setReuse(true)} className={outline}>
          Reuse from…
        </button>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Version note"
          aria-label="Version note"
          className="w-32 border border-[var(--acos-line)] bg-[var(--acos-bg)] px-2 py-1 text-xs"
        />
        <button
          onClick={() => {
            dispatch({ type: 'saveVersion', note: note.trim() })
            setNote('')
          }}
          className="acos-t bg-[var(--acos-purple)] px-2.5 py-1 text-xs font-bold text-[var(--acos-on-purple)] hover:bg-[var(--acos-deep)]"
        >
          Save version
        </button>
      </div>
      {!creator && (
        <p className="bg-[var(--acos-tbd-bg)] px-2 py-1 text-xs text-[var(--acos-muted)]  ">
          Viewing as {state.role}. Editing and generation are Creator actions
          {state.role === 'Reviewer' ? '; you can approve individual elements.' : '; package approval happens in step 7.'}
        </p>
      )}
      {reviewer && <ApproveAllBar seen={seen} />}
      {ELEMENT_KEYS.map((k) => (
        <ElementCard key={k} el={els[k]} seen={seen.has(k)} onSeen={reviewer ? markSeen : undefined} />
      ))}
      <ImageReviewCard seen={seen.has('image')} onSeen={reviewer ? () => markSeen('image') : undefined} />
      {reuse && <ReuseDialog onClose={() => setReuse(false)} />}
    </div>
  )
}

/**
 * Bulk approval for the Reviewer. Two gates, both of which must be clear:
 * every element it would approve has been read, and no element fails a check.
 * The second gate is absolute – a single failing element blocks the lot.
 */
function ApproveAllBar({ seen }: { seen: Set<string> }) {
  const { state, dispatch } = useStore()
  const els = state.elements!
  const asset = state.asset
  const imagePending = !!asset && asset.status === 'delivered' && !asset.reviewed
  // The image counts as one more item to read and review, so the Reviewer
  // cannot sign off copy while ignoring the picture that ships beside it.
  const pending: string[] = [...ELEMENT_KEYS.filter((k) => !els[k].approved), ...(imagePending ? ['image'] : [])]
  const failing = ELEMENT_KEYS.filter((k) => failingFor(els, k))
  const unread = pending.filter((k) => !seen.has(k))
  const read = pending.length - unread.length
  const can = pending.length > 0 && !unread.length && !failing.length

  let why = ''
  if (!pending.length) why = asset ? 'Every element is approved and the image is reviewed.' : 'Every element is already approved.'
  else if (failing.length) why = `${failing.length} element${failing.length > 1 ? 's' : ''} still fail${failing.length > 1 ? '' : 's'} rule checks (${failing.map((k) => ELEMENT_LABELS[k]).join(', ')}). Fix them before approving anything.`
  else if (unread.length) why = `${unread.length} item${unread.length > 1 ? 's' : ''} not read yet${unread.includes('image') ? ', including the image' : ''}. Rest the pointer on each card, or tab through it.`

  const pct = pending.length ? Math.round((read / pending.length) * 100) : 100
  return (
    <div className="border border-[var(--acos-line)] p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => dispatch({ type: 'approveAll' })}
          disabled={!can}
          className="acos-t bg-[var(--acos-deep)] px-3 py-1.5 text-xs font-bold text-[var(--acos-on-purple)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Approve all{pending.length ? ` · ${read} of ${pending.length} read` : ''}
        </button>
        <div className="h-1.5 min-w-24 flex-1 overflow-hidden bg-[var(--acos-line-soft)]" aria-hidden>
          <div className="h-full transition-all duration-200" style={{ width: `${pct}%`, background: failing.length ? 'var(--acos-pink)' : 'var(--acos-purple)' }} />
        </div>
      </div>
      {why && (
        <p className="mt-1.5 text-xs text-[var(--acos-muted)]" role="status">
          {can ? '' : 'Blocked: '}
          {why}
        </p>
      )}
    </div>
  )
}

/**
 * The GCOS image, in the review list beside the copy. The full brief and slot
 * stay on the Imagery tab; this is the review touchpoint, so the image is
 * read, checked against the copy and signed off in the same pass.
 */
function ImageReviewCard({ seen, onSeen }: { seen: boolean; onSeen?: () => void }) {
  const { state, dispatch } = useStore()
  const asset = state.asset
  const els = state.elements!
  const dwell = useRef<number | null>(null)
  const clear = () => {
    if (dwell.current !== null) window.clearTimeout(dwell.current)
    dwell.current = null
  }
  useEffect(() => clear, [])
  const reviewer = state.role === 'Reviewer'

  if (!asset) {
    return (
      <article aria-label="Image" className="border border-dashed border-[var(--acos-tbd-line)] p-3 text-xs text-[var(--acos-muted)]">
        No image requested. Raise one on the <b>Imagery · GCOS</b> tab if this package needs artwork.
      </article>
    )
  }

  const stale = asset.titleAtRequest !== els.title.text
  const delivered = asset.status === 'delivered'

  return (
    <article
      aria-label="Image"
      onMouseEnter={() => {
        if (!onSeen || seen) return
        clear()
        dwell.current = window.setTimeout(onSeen, SEEN_DWELL_MS)
      }}
      onMouseLeave={clear}
      onFocusCapture={() => {
        clear()
        if (onSeen && !seen) onSeen()
      }}
      className={`acos-t border bg-[var(--acos-bg)] p-3 ${stale && delivered ? 'border-[var(--acos-pink)]' : 'border-[var(--acos-line)]'}`}
    >
      <header className="mb-1.5 flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-bold">Image</h4>
        <MockTag kind="mocked" />
        {onSeen && (
          <span className={`acos-t px-1.5 text-[10px] font-bold uppercase ${seen ? 'bg-[var(--acos-lilac)] text-[var(--acos-deep)]' : 'border border-dashed border-[var(--acos-tbd-line)] text-[var(--acos-muted)]'}`}>
            {seen ? 'Read' : 'Not read'}
          </span>
        )}
        {asset.reviewed && <span className="bg-[var(--acos-lilac)] px-1.5 text-[10px] font-bold uppercase text-[var(--acos-deep)]">✓ Reviewed</span>}
        {asset.approved && <span className="bg-[var(--acos-lilac)] px-1.5 text-[10px] font-bold uppercase text-[var(--acos-deep)]">✓ Approved</span>}
      </header>

      <div className="flex flex-wrap items-start gap-3">
        <GcosThumb delivered={delivered} />
        <div className="min-w-0 flex-1 text-xs">
          <p className="font-mono text-[var(--acos-muted)]">
            {asset.assetId ?? 'awaiting GCOS'} · {asset.spec.aspect} · {asset.spec.px}px · {asset.spec.retailer}
          </p>
          <ul className="mt-1 space-y-0.5">
            <li className={delivered ? 'text-[var(--acos-deep)]' : 'text-[var(--acos-muted)]'}>
              {delivered ? '✓ Delivered by GCOS (simulated)' : '· Requested, not delivered yet'}
            </li>
            <li className={stale ? 'font-bold text-[var(--acos-pink)]' : 'text-[var(--acos-deep)]'}>
              {stale ? '✕ Title has changed since this image was briefed' : '✓ Briefed from the current title'}
            </li>
          </ul>
          {stale && (
            <p className="mt-1 text-[var(--acos-muted)]">
              Briefed as: <i>{asset.titleAtRequest}</i>
            </p>
          )}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {asset.reviewed ? (
          <button
            className="acos-t border border-[var(--acos-line)] px-2 py-1 text-xs font-medium hover:border-[var(--acos-purple)] disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!reviewer}
            onClick={() => dispatch({ type: 'unreviewAsset' })}
            title={!reviewer ? 'Only the Reviewer can withdraw their review' : asset.approved ? 'This also withdraws the Approver sign-off' : undefined}
          >
            Withdraw review
          </button>
        ) : (
          <button
            className="acos-t border border-[var(--acos-deep)] px-2 py-1 text-xs font-bold text-[var(--acos-deep)] disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!reviewer || !delivered}
            onClick={() => dispatch({ type: 'reviewAsset' })}
            title={!reviewer ? 'Switch to Reviewer to review the image' : !delivered ? 'GCOS has not delivered it yet' : undefined}
          >
            Mark image reviewed
          </button>
        )}
        <span className="text-[11px] text-[var(--acos-muted)]">
          {asset.approved
            ? `Approved by ${asset.approvedBy}.`
            : asset.reviewed
              ? `Reviewed by ${asset.reviewedBy}. Waiting on the Approver in step 7.`
              : 'The Approver signs it off in step 7, once it has been reviewed here.'}
        </span>
      </div>
    </article>
  )
}
