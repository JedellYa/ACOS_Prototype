import type { ReactNode } from 'react'
import { RETAILERS } from '../data/sampleDataW2'
import type { Actor, StepId } from '../domain/w2'
import { ACTOR_COLOR, ACTOR_LABEL } from './mapStyle'
import { useW2 } from './store'

/** Owner marker: a small coloured square before the bold name, as on the slide. */
export const Actor_ = ({ a }: { a: Actor }) => (
  <span title={ACTOR_LABEL[a]} className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-bold">
    <span aria-hidden className="inline-block h-2 w-2 shrink-0" style={{ background: ACTOR_COLOR[a] }} />
    {a}
  </span>
)

export const RRef = ({ children }: { children: ReactNode }) => (
  <span className="font-mono text-[10px] text-[var(--acos-muted)]">({children})</span>
)

export interface StepMeta {
  id: StepId
  title: string
  part: string
  output: string
  actors: Actor[]
}

export const STEP_META: Record<StepId, StepMeta> = {
  '00': { id: '00', title: 'Intake checks', part: 'Part 0 · Intake', output: 'Checked request', actors: ['Unilever', 'Orchestration', 'People'] },
  '01': { id: '01', title: 'Who provides content?', part: 'Part 0 · Intake', output: 'Route A (ACOS) or Route B (third party)', actors: ['Orchestration', 'Unilever'] },
  '02': { id: '02', title: 'Rules and priority', part: 'Part 0 · Intake', output: 'Prioritised work (both routes)', actors: ['Orchestration'] },
  '03': { id: '03', title: 'Generate content', part: 'Part 1 · ACOS workflow (Route A)', output: 'Content package, version 1', actors: ['Orchestration', 'GCOS'] },
  B1: { id: 'B1', title: 'Provider sends copy', part: 'Route B · Third-party content', output: 'Finished copy from provider', actors: ['Unilever'] },
  B2: { id: 'B2', title: 'Upload to ACOS (skip generation)', part: 'Route B · Third-party content', output: 'Copy goes straight to pre-flight at 04', actors: ['People'] },
  '04': { id: '04', title: 'Pre-flight quality', part: 'Part 1 · Generate and evaluate', output: 'Package fit for validation', actors: ['Orchestration', 'People'] },
  '05': { id: '05', title: 'Pre-send validation', part: 'Part 2 · Validation and approval gate', output: 'Validated package', actors: ['Orchestration'] },
  '06': { id: '06', title: 'Human approval', part: 'Part 2 · Validation and approval gate', output: 'Approved, locked version', actors: ['People', 'Orchestration'] },
  '07': { id: '07', title: 'Publish adapters', part: 'Part 3 · Publish and measure', output: 'Retailer file', actors: ['Orchestration'] },
  '08': { id: '08', title: 'Send and syndicate', part: 'Part 3 · Publish and measure', output: 'Listing submitted', actors: ['Orchestration', 'Syndigo'] },
  '09': { id: '09', title: 'Status and live check', part: 'Part 3 · Publish and measure', output: 'Live date; request closed', actors: ['Syndigo', 'People', 'Orchestration'] },
  '10': { id: '10', title: 'Post-flight', part: 'Part 3 · Publish and measure', output: 'Baseline set; result feeds the next cycle', actors: ['Measurement'] },
}

export function StepFrame({ id, children, refs }: { id: StepId; children: ReactNode; refs?: string[] }) {
  const m = STEP_META[id]
  const { multi, s } = useW2()
  const shared = ['00', '01', '02'].includes(id)
  const laneName = s.retailerId === 'baseline' ? 'Generic (all other retailers)' : (RETAILERS.find((r) => r.id === s.retailerId)?.name ?? '')
  return (
    <section aria-label={`Step ${id} ${m.title}`} className="space-y-4">
      <header className="border-l-0 border-[var(--acos-line)]">
        <p className="text-[10px] font-bold uppercase tracking-wide">
          <span className="text-[var(--acos-purple)]">{m.part.split(' · ')[0]}</span>{' '}
          <span className="font-normal text-[var(--acos-muted)]">{m.part.split(' · ')[1]}</span>
        </p>
        <h2 className="mt-0.5 flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-lg font-bold text-[var(--acos-purple)]">{id}</span>
          <span className="text-lg font-bold">{m.title}</span>
          {refs?.map((r) => <RRef key={r}>{r}</RRef>)}
        </h2>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          {m.actors.map((a) => <Actor_ key={a} a={a} />)}
          {multi &&
            (shared ? (
              <span className="bg-[var(--acos-lilac)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--acos-deep)]">Shared by all retailers</span>
            ) : (
              <span className="bg-[var(--acos-lilac)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--acos-deep)]">Lane: {laneName}</span>
            ))}
        </div>
        <p className="mt-1.5 border-t border-[var(--acos-line-soft)] pt-1.5 text-[13px] font-bold text-[var(--acos-output)]">→ {m.output}</p>
      </header>
      {children}
    </section>
  )
}

export const primaryBtn =
  'bg-[var(--acos-purple)] px-4 py-2 text-sm font-bold text-[var(--acos-on-purple)] acos-t hover:bg-[var(--acos-deep)] disabled:cursor-not-allowed disabled:opacity-40'
export const outlineBtn =
  'border border-[var(--acos-line)] px-3 py-1.5 text-sm font-medium acos-t hover:border-[var(--acos-purple)] disabled:cursor-not-allowed disabled:opacity-40'

export function Continue({ to, label, disabled, why }: { to: StepId; label: string; disabled?: boolean; why?: string }) {
  const { d } = useW2()
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className={primaryBtn} disabled={disabled} onClick={() => d({ type: 'go', step: to })}>
        {label} →
      </button>
      {disabled && why && <span role="status" className="text-sm text-[var(--acos-muted)]">Blocked: {why}</span>}
    </div>
  )
}
