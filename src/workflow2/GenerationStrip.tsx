import { useEffect, useState } from 'react'
import { PURPLE } from './mapStyle'
import { Simulated } from './StepCard'

/**
 * The slide's bottom strip: "CONTENT GENERATION INSIDE ACOS", the six sources
 * of truth, then → Brand Brain → Retailer agent. While the agent runs, each
 * source ticks on in turn, so you can see what it is drawing on.
 */
export interface Source {
  label: string
  detail: string
  /** false for sources the prototype does not actually read */
  used: boolean
}

export function GenerationStrip({ sources, running, agent }: { sources: Source[]; running: boolean; agent: string }) {
  const [lit, setLit] = useState(0)

  useEffect(() => {
    if (!running) {
      setLit(0)
      return
    }
    setLit(0)
    const timers = sources.map((_, i) => window.setTimeout(() => setLit(i + 1), 140 * (i + 1)))
    return () => timers.forEach(window.clearTimeout)
  }, [running, sources.length])

  const on = (i: number) => (running ? i < lit : true)

  return (
    <section aria-label="Content generation inside ACOS" className="border border-[var(--acos-line)] p-2.5">
      <p className="text-[10px] font-bold uppercase tracking-wide">
        <span className="text-[var(--acos-deep)]">Content generation inside ACOS</span>{' '}
        <span className="font-normal text-[var(--acos-muted)]">used by step 03 (Route A)</span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        {sources.map((src, i) => (
          <span key={src.label} title={src.detail} className={`acos-t flex items-center gap-1.5 whitespace-nowrap text-[11px] ${on(i) ? '' : 'opacity-30'}`}>
            <span
              aria-hidden
              className="acos-t inline-block h-2 w-2 shrink-0"
              style={{ background: src.used ? 'var(--acos-purple)' : 'var(--acos-tbd-line)' }}
            />
            <span className={src.used ? '' : 'text-[var(--acos-muted)]'}>{src.label}</span>
            {!src.used && <Simulated>Not used</Simulated>}
          </span>
        ))}
        <span className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-bold text-[var(--acos-deep)]">
          <Flow on={running ? lit >= sources.length : true} />
          Brand Brain
          <Flow on={running ? lit >= sources.length : true} />
          {agent}
        </span>
      </div>
    </section>
  )
}

function Flow({ on }: { on: boolean }) {
  return (
    <svg width="18" height="8" viewBox="0 0 18 8" aria-hidden className={`acos-t shrink-0 ${on ? '' : 'opacity-25'}`}>
      <line x1="0" y1="4" x2="13" y2="4" style={{ stroke: PURPLE }} strokeWidth="1.2" strokeDasharray="24" className={on ? 'acos-flow' : ''} />
      <polygon points="13,1 18,4 13,7" style={{ fill: PURPLE }} />
    </svg>
  )
}
