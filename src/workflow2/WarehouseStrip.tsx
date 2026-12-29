import { useEffect, useRef, useState } from 'react'
import { fmtTime } from '../domain/versions'
import { useW2 } from './store'
import { Actor_ } from './ui'
import { Phase } from './StepCard'

/**
 * The slide's grey dashed "ACOS DATA WAREHOUSE — TBD" strip, here as a live
 * feed: every step logs who, what and when, and entries added since the last
 * render flash lilac briefly so you can see the write happen.
 */
export function WarehouseStrip({ rows = 5 }: { rows?: number }) {
  const { s } = useW2()
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const known = useRef<Set<string> | null>(null)

  useEffect(() => {
    const ids = new Set(s.log.map((l) => l.id))
    if (known.current === null) {
      known.current = ids
      return
    }
    const added = [...ids].filter((id) => !known.current!.has(id))
    known.current = ids
    if (!added.length) return
    setFresh(new Set(added))
    const t = window.setTimeout(() => setFresh(new Set()), 1200)
    return () => window.clearTimeout(t)
  }, [s.log])

  const shown = s.log.slice(0, rows)

  return (
    <section
      aria-label="ACOS data warehouse"
      className="border border-dashed border-[var(--acos-tbd-line)] bg-[var(--acos-tbd-bg)] p-2.5"
    >
      <div className="flex flex-wrap items-baseline gap-2">
        <Phase tone="tbd">TBD</Phase>
        <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--acos-deep)]">ACOS data warehouse</p>
        <p className="text-[11px] text-[var(--acos-muted)]">
          Stores sources of truth, versions, approvals and live dates; every step logs who, what, when.
        </p>
        <span className="ml-auto text-[11px] text-[var(--acos-muted)]">{s.log.length} entries</span>
      </div>
      {shown.length === 0 ? (
        <p className="mt-2 text-[11px] text-[var(--acos-muted)]">No entries yet.</p>
      ) : (
        <ul className="mt-2 space-y-px" aria-live="polite">
          {shown.map((l) => (
            <li
              key={l.id}
              className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 py-0.5 text-[11px] ${fresh.has(l.id) ? 'acos-enter' : ''}`}
            >
              <span className="font-mono text-[var(--acos-muted)]">{fmtTime(l.ts)}</span>
              <span className="font-mono font-bold text-[var(--acos-purple)]">{l.step}</span>
              <Actor_ a={l.actor} />
              {l.gtin && <span className="font-mono text-[var(--acos-muted)]">{l.gtin}</span>}
              {l.retailer && <span className="bg-[var(--acos-lilac)] px-1 text-[10px] font-bold text-[var(--acos-deep)]">{l.retailer}</span>}
              <span className="min-w-0 flex-1 truncate" title={l.text}>
                {l.text}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
