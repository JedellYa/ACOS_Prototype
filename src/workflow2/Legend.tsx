import type { Actor } from '../domain/w2'
import { ACTOR_COLOR, ACTOR_LABEL } from './mapStyle'
import { useW2 } from './store'

/**
 * The slide's top-right legend: system colours in two columns, the Route A/B
 * key, and the phase pills. The active route is lit from live state, so the
 * legend doubles as a reminder of which way this request went.
 */
const ORDER: Actor[] = ['Orchestration', 'Measurement', 'GCOS', 'People', 'Syndigo', 'Unilever']

export function Legend() {
  const { s } = useW2()
  return (
    <aside aria-label="Legend" className="border border-[var(--acos-line)] p-2 text-[10px] leading-tight">
      <div className="grid grid-cols-2 gap-x-3 gap-y-1">
        {ORDER.map((a) => (
          <span key={a} className="flex items-center gap-1 whitespace-nowrap">
            <span aria-hidden className="inline-block h-2 w-2 shrink-0" style={{ background: ACTOR_COLOR[a] }} />
            {ACTOR_LABEL[a]}
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--acos-line-soft)] pt-1.5">
        <span className={`flex items-center gap-1 whitespace-nowrap acos-t ${s.route && s.route !== 'A' ? 'opacity-40' : ''}`}>
          <span aria-hidden className="inline-block h-0.5 w-4 shrink-0" style={{ background: 'var(--acos-purple)' }} />
          Route A — ACOS
        </span>
        <span className={`flex items-center gap-1 whitespace-nowrap acos-t ${s.route && s.route !== 'B' ? 'opacity-40' : ''}`}>
          <span aria-hidden className="inline-block h-2.5 w-4 shrink-0 border border-dashed border-[var(--acos-purple)] bg-[var(--acos-lilac)]" />
          Route B — third party
        </span>
        <span className="flex items-center gap-1 whitespace-nowrap">
          <span className="bg-[var(--acos-lilac)] px-1 py-px font-bold text-[var(--acos-deep)]">R1</span>
          phase 1
        </span>
        <span className="flex items-center gap-1 whitespace-nowrap">
          <span className="bg-[var(--acos-lilac)] px-1 py-px font-bold text-[var(--acos-deep)]">Next</span>
          later phase
        </span>
        <span className="flex items-center gap-1 whitespace-nowrap">
          <span className="border border-[var(--acos-tbd-line)] bg-[var(--acos-tbd-bg)] px-1 py-px font-bold text-[var(--acos-muted)]">TBD</span>
          not defined
        </span>
      </div>
    </aside>
  )
}
