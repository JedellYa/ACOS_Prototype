import { useState } from 'react'
import { ELEMENT_KEYS } from '../domain/types'
import { useStore } from '../state/store'
import { MockTag } from './MockTag'
import { ElementCard } from './ElementCard'
import { ReuseDialog } from './ReuseDialog'

export function OutputPanel() {
  const { state, dispatch, busy, generateAll } = useStore()
  const [reuse, setReuse] = useState(false)
  const [note, setNote] = useState('')
  if (!state.elements) return null
  const els = state.elements
  const creator = state.role === 'Creator'
  const outline =
    'rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-600 dark:hover:bg-slate-800'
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
          className="w-32 rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-950"
        />
        <button
          onClick={() => {
            dispatch({ type: 'saveVersion', note: note.trim() })
            setNote('')
          }}
          className="rounded border border-blue-600 bg-blue-600 px-2.5 py-1 text-xs font-medium text-white"
        >
          Save version
        </button>
      </div>
      {!creator && (
        <p className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          Viewing as {state.role}. Editing and generation are Creator actions
          {state.role === 'Reviewer' ? '; you can approve individual elements.' : '; package approval happens in step 7.'}
        </p>
      )}
      {ELEMENT_KEYS.map((k) => (
        <ElementCard key={k} el={els[k]} />
      ))}
      {reuse && <ReuseDialog onClose={() => setReuse(false)} />}
    </div>
  )
}
