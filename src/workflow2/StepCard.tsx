import type { ReactNode } from 'react'
import type { Actor } from '../domain/w2'
import { ACTOR_COLOR, ACTOR_LABEL } from './mapStyle'

/**
 * The slide's box, as a component: purple step number, bold title, phase pill,
 * owner lines led by a coloured square marker, and the "→ output" line in
 * #7500C0. Square corners, one thin rule, no shadow.
 */

/** Coloured square marker + bold owner name, as the slide draws it. */
export function Owner({ a }: { a: Actor }) {
  return (
    <span title={ACTOR_LABEL[a]} className="inline-flex items-center gap-1 whitespace-nowrap">
      <span aria-hidden className="inline-block h-2 w-2 shrink-0" style={{ background: ACTOR_COLOR[a] }} />
      <b className="font-bold">{a}</b>
    </span>
  )
}

/** Lilac phase pill: R1, Next, TBD. */
export function Phase({ children, tone = 'lilac' }: { children: ReactNode; tone?: 'lilac' | 'tbd' }) {
  return (
    <span
      className={`px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none ${
        tone === 'tbd'
          ? 'border border-[var(--acos-tbd-line)] bg-[var(--acos-tbd-bg)] text-[var(--acos-muted)]'
          : 'bg-[var(--acos-lilac)] text-[var(--acos-deep)]'
      }`}
    >
      {children}
    </span>
  )
}

/** Small grey tag for anything the prototype only simulates. */
export const Simulated = ({ children = 'Simulated' }: { children?: ReactNode }) => (
  <span className="border border-[var(--acos-tbd-line)] px-1 py-px text-[9px] font-medium uppercase leading-none text-[var(--acos-muted)]">{children}</span>
)

/**
 * Detail that would otherwise crowd the screen. One short line stays visible;
 * everything else lives behind this.
 */
export function Info({ children, label = 'More detail' }: { children: ReactNode; label?: string }) {
  return (
    <details className="group inline-block align-middle">
      <summary
        aria-label={label}
        title={label}
        className="inline-flex h-4 w-4 cursor-pointer list-none items-center justify-center border border-[var(--acos-line)] text-[10px] font-bold text-[var(--acos-muted)] acos-t hover:border-[var(--acos-purple)] hover:text-[var(--acos-purple)]"
      >
        i
      </summary>
      <div className="mt-1.5 border border-[var(--acos-line)] bg-[var(--acos-bg)] p-2 text-[12px] leading-snug text-[var(--acos-muted)]">{children}</div>
    </details>
  )
}

/** The R-number reference from the map. */
export const Rref = ({ children }: { children: ReactNode }) => (
  <span className="font-mono text-[10px] text-[var(--acos-muted)]">({children})</span>
)

/** One "■ Owner  does something" line. */
export function OwnerLine({ a, children }: { a: Actor; children: ReactNode }) {
  return (
    <li className="flex gap-1.5 leading-snug">
      <span className="mt-[5px] inline-block h-2 w-2 shrink-0" style={{ background: ACTOR_COLOR[a] }} aria-hidden />
      <span>
        <b>{a}</b> <span className="text-[var(--acos-ink)]">{children}</span>
      </span>
    </li>
  )
}

export interface StepCardProps {
  id: string
  title: string
  phase?: ReactNode
  /** short grey note beside the phase pill, e.g. "client request" */
  note?: string
  children?: ReactNode
  output?: ReactNode
  /** dashed purple frame, for grouped steps like the approval gate */
  framed?: boolean
  /** pink rule, used by the Syndigo feedback step */
  tone?: 'default' | 'feedback'
  className?: string
}

export function StepCard({ id, title, phase, note, children, output, framed, tone = 'default', className = '' }: StepCardProps) {
  return (
    <section
      aria-label={`${id} ${title}`}
      className={`${framed ? 'border border-dashed border-[var(--acos-purple)] p-2' : ''} ${className}`}
    >
      <div className={`border bg-[var(--acos-bg)] p-3 ${tone === 'feedback' ? 'border-[var(--acos-pink)]' : 'border-[var(--acos-line)]'}`}>
        <h2 className="flex flex-wrap items-baseline gap-2">
          <span className={`font-mono text-sm font-bold ${tone === 'feedback' ? 'text-[var(--acos-pink)]' : 'text-[var(--acos-purple)]'}`}>{id}</span>
          <span className="text-base font-bold">{title}</span>
        </h2>
        {(phase || note) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {phase}
            {note && <span className="text-[11px] text-[var(--acos-muted)]">{note}</span>}
          </div>
        )}
        {children && <ul className="mt-2 space-y-1 text-[13px]">{children}</ul>}
        {output && (
          <p className="mt-2 border-t border-[var(--acos-line-soft)] pt-1.5 text-[13px] font-bold text-[var(--acos-output)]">→ {output}</p>
        )}
      </div>
    </section>
  )
}
