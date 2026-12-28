import { useState } from 'react'
import { MockTag, type MockKind } from '../components/MockTag'
import { fmtTime } from '../domain/versions'
import type { StepId } from '../domain/w2'
import { GenerateStep } from './GenerateStep'
import { GroupBar } from './GroupBar'
import { IntakeStep } from './IntakeStep'
import { LaneTabs } from './LaneTabs'
import { LiveStep, PostflightStep, PublishStep, SendStep } from './PublishSteps'
import { ApprovalStep, PreflightStep, ValidateStep } from './QualitySteps'
import { PriorityStep, ProviderSendsStep, RouteStep, UploadStep } from './RouteSteps'
import { useW2 } from './store'
import { Actor_, STEP_META } from './ui'

const COVERAGE: { step: string; what: string; kind: MockKind; note: string }[] = [
  { step: '00', what: 'Intake checks (R07, R05, R38)', kind: 'works', note: 'One request can have a lane per retailer (Amazon, Walmart, Target, Generic): shared GTINs, product info and claims, own guidelines per retailer. Real checks on what you type, per GTIN row (format, duplicates, missing function / variant / size); a request holds a group of GTINs (tick, paste or Excel/CSV upload); Workfront request is not connected' },
  { step: '01', what: 'Who provides content?', kind: 'works', note: 'Route A / B choice; Global API → Syndigo bypass not shown' },
  { step: '02', what: 'Rules and priority (R02, R06, R19)', kind: 'simulated', note: 'Ranked work list, one row per GTIN. Gap check is real; priority ranking and route are illustrative' },
  { step: '03', what: 'Generate content (R23)', kind: 'simulated', note: 'Template text per GTIN from its own facts plus Function / Variant / Size; no Copilot / Brand Brain; GCOS images and Stackline input not implemented' },
  { step: 'B1–B3', what: 'Route B third-party copy (R08, R18)', kind: 'works', note: 'Paste/upload stands in for the provider file' },
  { step: '04', what: 'Pre-flight quality (R14, R13)', kind: 'works', note: 'Checks your claims list, not MMLD; score is “Next”' },
  { step: '05', what: 'Pre-send validation (R20)', kind: 'works', note: 'Limits, avoid-terms, claims, GTIN format, version; loops back on failure' },
  { step: '06', what: 'Human approval', kind: 'simulated', note: 'Per retailer lane; compare wording across retailers. Edit (write once, apply to a GTIN subset by function / variant / size), comment, re-check, lock per GTIN; client approval is a checkbox' },
  { step: '07', what: 'Publish adapters (R17, R15)', kind: 'simulated', note: 'One illustrative file per GTIN, not the EDS format' },
  { step: '08', what: 'Send and syndicate', kind: 'simulated', note: 'Per-GTIN send or send all approved; Azure Blob drop, retries, duplicate check simulated; Syndigo not connected' },
  { step: '09', what: 'Status and live check (R27, R30)', kind: 'simulated', note: 'Sample report marks every sent GTIN live; automatic live check not built' },
  { step: '10', what: 'Post-flight (R26, R36)', kind: 'not-implemented', note: 'Stackline measurement not built' },
  { step: '11', what: 'Syndigo feedback (R29)', kind: 'simulated', note: 'Rejection applies to one GTIN and is routed alone (content → 00 for that row, attribute → PIM, technical → resend)' },
]

function Body({ step }: { step: StepId }) {
  switch (step) {
    case '00': return <IntakeStep />
    case '01': return <RouteStep />
    case '02': return <PriorityStep />
    case '03': return <GenerateStep />
    case 'B1': return <ProviderSendsStep />
    case 'B2': return <UploadStep />
    case '04': return <PreflightStep />
    case '05': return <ValidateStep />
    case '06': return <ApprovalStep />
    case '07': return <PublishStep />
    case '08': return <SendStep />
    case '09': return <LiveStep />
    case '10': return <PostflightStep />
  }
}

export function Workflow2() {
  const { s, d, steps, itemOf, products } = useW2()
  const [panel, setPanel] = useState<'log' | 'coverage' | null>(null)
  const needsContent: StepId[] = ['04', '05', '06', '07', '08', '09', '10']
  const showBar = !['00', '01'].includes(s.step)
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-blue-300 bg-blue-50 p-3 text-sm dark:border-blue-800 dark:bg-blue-950">
        <b>Workflow 2 · End-to-end request, following process map v10.</b> The map is a working draft, not approved architecture. Steps are tagged with the actor who owns them and the R-numbers from the map.
      </div>
      <LaneTabs />
      <nav aria-label="Process map steps" className="overflow-x-auto">
        <ol className="flex min-w-max gap-1">
          {steps.map((id) => {
            const active = s.step === id
            const reached = s.reached.includes(id)
            const blocked = !reached || (needsContent.includes(id) && !products.some((p) => itemOf(p.gtin).content))
            return (
              <li key={id}>
                <button disabled={blocked} aria-current={active ? 'step' : undefined} onClick={() => d({ type: 'go', step: id })} title={STEP_META[id].title}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${active ? 'border-blue-600 bg-blue-600 text-white' : blocked ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600' : 'border-slate-300 bg-white hover:border-blue-500 dark:border-slate-600 dark:bg-slate-800'}`}>
                  <span className="font-mono">{id}</span> {STEP_META[id].title}
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-500">Actors:</span>
        {(['Unilever', 'Orchestration', 'People', 'GCOS', 'Syndigo', 'Measurement'] as const).map((a) => <Actor_ key={a} a={a} />)}
        <span className="ml-auto flex gap-1.5">
          <button aria-pressed={panel === 'log'} onClick={() => setPanel(panel === 'log' ? null : 'log')} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-600">Data warehouse log ({s.log.length})</button>
          <button aria-pressed={panel === 'coverage'} onClick={() => setPanel(panel === 'coverage' ? null : 'coverage')} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-600">Process map coverage</button>
        </span>
      </div>

      {panel === 'log' && (
        <section aria-label="Data warehouse log" className="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <p className="border-b border-slate-200 p-2 text-xs text-slate-500 dark:border-slate-700">ACOS data warehouse: every step logs who, what, when. <MockTag kind="simulated">In-browser only</MockTag></p>
          <table className="w-full text-left text-xs">
            <tbody>
              {s.log.length === 0 && <tr><td className="p-2">No entries yet.</td></tr>}
              {s.log.map((l) => (
                <tr key={l.id} className="border-t border-slate-200 dark:border-slate-700">
                  <td className="whitespace-nowrap px-2 py-1">{fmtTime(l.ts)}</td>
                  <td className="px-2 py-1"><Actor_ a={l.actor} /></td>
                  <td className="px-2 py-1 font-mono">{l.step}</td>
                  <td className="whitespace-nowrap px-2 py-1 text-slate-500"><span className="font-mono">{l.gtin ?? ''}</span>{l.retailer ? <span className="ml-1 rounded bg-slate-100 px-1 text-[10px] dark:bg-slate-800">{l.retailer}</span> : null}</td>
                  <td className="px-2 py-1">{l.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {panel === 'coverage' && (
        <section aria-label="Process map coverage" className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800"><tr><th className="px-2 py-1.5">Step</th><th className="px-2 py-1.5">Process map step</th><th className="px-2 py-1.5">In this prototype</th><th className="px-2 py-1.5">Note</th></tr></thead>
            <tbody>
              {COVERAGE.map((c) => (
                <tr key={c.step} className="border-t border-slate-200 dark:border-slate-700">
                  <td className="px-2 py-1 font-mono">{c.step}</td>
                  <td className="px-2 py-1">{c.what}</td>
                  <td className="px-2 py-1"><MockTag kind={c.kind} /></td>
                  <td className="px-2 py-1">{c.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <div className="mx-auto max-w-4xl space-y-4">{showBar && products.length > 1 && <GroupBar />}<Body step={s.step} /></div>
    </div>
  )
}
