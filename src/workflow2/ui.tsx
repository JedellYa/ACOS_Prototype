import type { ReactNode } from 'react'
import { RETAILERS } from '../data/sampleDataW2'
import type { Actor, StepId } from '../domain/w2'
import { useW2 } from './store'

export const ACTOR_STYLE: Record<Actor, string> = {
  Unilever: 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200',
  Orchestration: 'bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-slate-100',
  People: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  GCOS: 'bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200',
  Syndigo: 'bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200',
  Measurement: 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200',
}

export const Actor_ = ({ a }: { a: Actor }) => (
  <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${ACTOR_STYLE[a]}`}>■ {a}</span>
)

export const RRef = ({ children }: { children: ReactNode }) => (
  <span className="rounded border border-slate-300 px-1 font-mono text-[10px] text-slate-500 dark:border-slate-600 dark:text-slate-400">{children}</span>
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
      <header>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{m.part}</p>
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-sm text-white dark:bg-slate-100 dark:text-slate-900">{id}</span>
          {m.title}
          {refs?.map((r) => <RRef key={r}>{r}</RRef>)}
        </h2>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
          {m.actors.map((a) => <Actor_ key={a} a={a} />)}
          <span className="text-slate-500 dark:text-slate-400">→ {m.output}</span>
          {multi && (shared ? <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">shared by all retailers</span> : <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-900 dark:bg-blue-950 dark:text-blue-200">Retailer lane: {laneName}</span>)}
        </div>
      </header>
      {children}
    </section>
  )
}

export const primaryBtn = 'rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40'
export const outlineBtn = 'rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:hover:bg-slate-800'

export function Continue({ to, label, disabled, why }: { to: StepId; label: string; disabled?: boolean; why?: string }) {
  const { d } = useW2()
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className={primaryBtn} disabled={disabled} onClick={() => d({ type: 'go', step: to })}>
        {label} →
      </button>
      {disabled && why && <span role="status" className="text-sm text-slate-600 dark:text-slate-300">Blocked: {why}</span>}
    </div>
  )
}
