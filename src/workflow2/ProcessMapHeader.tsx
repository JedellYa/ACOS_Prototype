import { useEffect, useRef, useState } from 'react'
import type { StepId } from '../domain/w2'
import { useW2 } from './store'
import { PINK, PURPLE } from './mapStyle'
import { STEP_META } from './ui'

/**
 * Compact, live version of the slide's loop. Groups follow the slide: Part 0
 * intake inside a dashed purple frame, the route split after 01, the approval
 * gate framed the same way, then publish and the Syndigo feedback loop back
 * to 00. The current step is lit purple, completed steps carry a deep-purple
 * tick, and the chosen route stays drawn while the unchosen one fades.
 */

type Group = { part: string; steps: StepId[]; framed?: boolean }

const ROUTE_B: StepId[] = ['B1', 'B2']

const GROUPS: Group[] = [
  { part: 'Part 0 · Intake', steps: ['00', '01', '02'], framed: true },
  { part: 'Part 1 · Generate and evaluate', steps: ['04'] },
  { part: 'Part 2 · Validation and approval gate', steps: ['05', '06'], framed: true },
  { part: 'Part 3 · Publish and measure', steps: ['07', '08', '09', '10'] },
]

export function ProcessMapHeader() {
  const { s, itemOf, products } = useW2()
  const needsContent: StepId[] = ['04', '05', '06', '07', '08', '09', '10']
  const hasContent = products.some((p) => itemOf(p.gtin).content)
  const blocked = (id: StepId) => !s.reached.includes(id) || (needsContent.includes(id) && !hasContent)

  // Flash the connector the flow just moved along.
  const [moved, setMoved] = useState(0)
  const prev = useRef(s.step)
  useEffect(() => {
    if (prev.current !== s.step) {
      prev.current = s.step
      setMoved((n) => n + 1)
    }
  }, [s.step])

  return (
    <nav aria-label="Process map" className="border border-[var(--acos-line)] bg-[var(--acos-bg)] px-3 py-2.5">
      <div className="flex items-start gap-2 overflow-x-auto pb-1">
        <Group g={GROUPS[0]} blocked={blocked} moved={moved} />
        <RouteSplit />
        <Group g={GROUPS[1]} blocked={blocked} moved={moved} />
        <Arrow moved={moved} />
        <Group g={GROUPS[2]} blocked={blocked} moved={moved} />
        <Arrow moved={moved} />
        <Group g={GROUPS[3]} blocked={blocked} moved={moved} />
        <Feedback />
      </div>
      <Loops />
    </nav>
  )
}

/**
 * The slide's return paths. Each lights when its loop actually fires: the
 * review-comment loop on s.loops, the rejection loop when one is routed.
 */
function Loops() {
  const { s } = useW2()
  // A rejection lives on the item, not the request, so count across all GTINs.
  const rejectCount = Object.values(s.items).filter((i) => i?.rejection).length
  const [fired, setFired] = useState<'review' | 'reject' | null>(null)
  const loops = useRef(s.loops)
  const rejected = useRef(rejectCount)

  useEffect(() => {
    if (s.loops !== loops.current) {
      loops.current = s.loops
      setFired('review')
    }
    if (rejectCount !== rejected.current) {
      const grew = rejectCount > rejected.current
      rejected.current = rejectCount
      if (grew) setFired('reject')
    }
  }, [s.loops, rejectCount])

  useEffect(() => {
    if (!fired) return
    const t = window.setTimeout(() => setFired(null), 1400)
    return () => window.clearTimeout(t)
  }, [fired])

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-[var(--acos-line-soft)] pt-1.5 text-[10px]">
      <Loop on={fired === 'review'} label="review comments addressed" from="06" to="05" count={s.loops} />
      <Loop on={fired === 'reject'} label="rejections" from="11" to="00" count={rejectCount} tone={PINK} />
    </div>
  )
}

function Loop({ on, label, from, to, count, tone }: { on: boolean; label: string; from: string; to: string; count?: number; tone?: string }) {
  const colour = tone ?? 'var(--acos-purple)'
  return (
    <span className={`acos-t flex items-center gap-1.5 whitespace-nowrap ${on ? '' : 'opacity-55'}`} style={{ color: colour }}>
      <svg width="30" height="10" viewBox="0 0 30 10" aria-hidden className="shrink-0">
        <polygon points="0,5 5,2 5,8" style={{ fill: colour }} />
        <path d="M5 5 H24 V9" style={{ stroke: colour, fill: 'none' }} strokeWidth="1.2" strokeDasharray="40" className={on ? 'acos-flow' : ''} />
      </svg>
      <span className="font-mono font-bold">{from}</span>
      <span>→</span>
      <span className="font-mono font-bold">{to}</span>
      <span>{label}</span>
      {count !== undefined && count > 0 && <span className="font-bold">· {count} so far</span>}
    </span>
  )
}

function Group({ g, blocked, moved }: { g: Group; blocked: (id: StepId) => boolean; moved: number }) {
  return (
    <div className="shrink-0">
      <p className="mb-1 whitespace-nowrap text-[10px] font-bold uppercase tracking-wide">
        <span className="text-[var(--acos-purple)]">{g.part.split(' · ')[0]}</span>{' '}
        <span className="font-normal text-[var(--acos-muted)]">{g.part.split(' · ')[1]}</span>
      </p>
      <div className={`flex items-center gap-1.5 p-1.5 ${g.framed ? 'border border-dashed border-[var(--acos-purple)]' : ''}`}>
        {g.steps.map((id, i) => (
          <div key={id} className="flex items-center gap-1.5">
            {i > 0 && <Arrow moved={moved} small />}
            <StepChip id={id} blocked={blocked(id)} />
          </div>
        ))}
      </div>
    </div>
  )
}

function StepChip({ id, blocked }: { id: StepId; blocked: boolean }) {
  const { s, d } = useW2()
  const active = s.step === id
  const done = s.reached.includes(id) && !active
  const meta = STEP_META[id]
  return (
    <button
      disabled={blocked}
      aria-current={active ? 'step' : undefined}
      onClick={() => d({ type: 'go', step: id })}
      title={`${id} ${meta.title}${blocked ? ' — not reached yet' : ''}`}
      className={`acos-t flex items-center gap-1.5 border px-2 py-1 text-left ${
        active
          ? 'border-[var(--acos-purple)] bg-[var(--acos-purple)] text-[var(--acos-on-purple)]'
          : blocked
            ? 'cursor-not-allowed border-[var(--acos-line-soft)] text-[var(--acos-line)]'
            : 'border-[var(--acos-line)] text-[var(--acos-ink)] hover:border-[var(--acos-purple)]'
      }`}
    >
      <span className={`font-mono text-xs font-bold ${active ? 'text-white' : done ? 'text-[var(--acos-deep)]' : blocked ? '' : 'text-[var(--acos-purple)]'}`}>{id}</span>
      <span className="whitespace-nowrap text-[11px] font-medium">{meta.title}</span>
      {done && <span className="acos-tick text-[10px] font-bold text-[var(--acos-deep)]">✓</span>}
    </button>
  )
}

/** The 01 route split: two tagged exits, the chosen one left drawn. */
function RouteSplit() {
  const { s } = useW2()
  const route = s.route
  const bBlocked = (id: StepId) => !s.reached.includes(id)
  return (
    <div className="shrink-0">
      <p className="mb-1 whitespace-nowrap text-[10px] font-bold uppercase tracking-wide text-[var(--acos-purple)]">Route</p>
      <div className="flex flex-col gap-1 p-1.5">
        <div className={`acos-t flex items-center gap-1.5 ${route === 'B' ? 'opacity-45' : ''}`}>
          <RouteTag tag="A" on={route === 'A'} />
          <StepChip id="03" blocked={bBlocked('03')} />
        </div>
        <div className="flex items-center gap-1.5">
          <RouteTag tag="B" on={route === 'B'} />
          <div className={`acos-t flex items-center gap-1.5 border border-dashed border-[var(--acos-purple)] p-1 ${route === 'B' ? 'bg-[var(--acos-lilac)]' : 'opacity-45'}`}>
            {ROUTE_B.map((id) => (
              <StepChip key={id} id={id} blocked={bBlocked(id)} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function RouteTag({ tag, on }: { tag: 'A' | 'B'; on: boolean }) {
  return (
    <span
      title={tag === 'A' ? 'Route A — content generated by ACOS' : 'Route B — content provided by a third party'}
      className={`acos-t flex h-5 w-5 shrink-0 items-center justify-center border text-[11px] font-bold ${
        on ? 'border-[var(--acos-purple)] bg-[var(--acos-purple)] text-[var(--acos-on-purple)]' : 'border-[var(--acos-line)] text-[var(--acos-muted)]'
      }`}
    >
      {tag}
    </span>
  )
}

function Arrow({ moved, small }: { moved: number; small?: boolean }) {
  return (
    <svg key={moved} width={small ? 14 : 22} height="8" viewBox={`0 0 ${small ? 14 : 22} 8`} aria-hidden className="shrink-0">
      <line
        x1="0"
        y1="4"
        x2={small ? 9 : 17}
        y2="4"
        style={{ stroke: PURPLE }}
        strokeWidth="1.2"
        strokeDasharray="24"
        className="acos-flow"
      />
      <polygon points={small ? '9,1 14,4 9,7' : '17,1 22,4 17,7'} style={{ fill: PURPLE }} />
    </svg>
  )
}

/** 11 Syndigo feedback: a loop, not a screen, so it is shown but not clickable. */
function Feedback() {
  return (
    <div className="shrink-0 self-stretch">
      <p className="mb-1 whitespace-nowrap text-[10px] font-bold uppercase tracking-wide text-[var(--acos-muted)]">Loop</p>
      <div className="flex h-[calc(100%-1.25rem)] items-center p-1.5">
        <div className="flex items-center gap-1.5 border border-[var(--acos-pink)] px-2 py-1" title="Rejections route back to 00, PIM or a resend">
          <span className="font-mono text-xs font-bold text-[var(--acos-pink)]">11</span>
          <span className="whitespace-nowrap text-[11px] font-medium">Syndigo feedback</span>
          <span className="border border-[var(--acos-tbd-line)] px-1 text-[9px] uppercase text-[var(--acos-muted)]">Simulated</span>
        </div>
      </div>
    </div>
  )
}
