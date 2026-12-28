import { useState } from 'react'
import { MockTag, NotImplemented } from '../components/MockTag'
import { REJECTION_REASONS, RETAILERS } from '../data/sampleDataW2'
import { ELEMENT_KEYS, ELEMENT_LABELS } from '../domain/types'
import { fmtTime } from '../domain/versions'
import { StatusDot } from './GroupBar'
import { useW2 } from './store'
import { Continue, outlineBtn, primaryBtn, StepFrame } from './ui'

const attrs = (p: { function: string; variant: string; size: string }) => [p.function, p.variant, p.size].filter(Boolean).join(' · ')

export function PublishStep() {
  const { s, d, item, products, activeGtin, itemOf, statusOf, multi, lanesView, buildAllLanes } = useW2()
  const retailer = RETAILERS.find((r) => r.id === s.retailerId)
  const rname = retailer?.id === 'baseline' ? 'Generic' : (retailer?.name ?? '')
  const fileName = `${activeGtin}_${rname.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')}_v${item.version}`
  const laneToBuild = lanesView.reduce((n, lv) => n + products.filter((p) => lv.items[p.gtin]?.locked && !lv.items[p.gtin]?.fileReady).length, 0)
  const group = products.length > 1
  const approved = products.filter((p) => itemOf(p.gtin).locked)
  const toBuild = approved.filter((p) => !itemOf(p.gtin).fileReady)
  const readyCount = approved.filter((p) => itemOf(p.gtin).fileReady).length
  return (
    <StepFrame id="07" refs={['R17', 'R15']}>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Publish adapters turn the approved, locked version into the retailer file with the origin flag and approval flag set{group ? ', one file per GTIN' : ''}. The real format is the existing Syndigo EDS format; <b>the preview below is only an illustration of what travels, not that format.</b>
      </p>
      {group && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <table aria-label="Retailer files per GTIN" className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800"><tr><th className="px-2 py-1.5">GTIN</th><th className="px-2 py-1.5">Function · Variant · Size</th><th className="px-2 py-1.5">Approved</th><th className="px-2 py-1.5">Retailer file</th></tr></thead>
            <tbody>
              {products.map((p) => {
                const it = itemOf(p.gtin)
                return (
                  <tr key={p.gtin} className={`border-t border-slate-200 dark:border-slate-700 ${p.gtin === activeGtin ? 'bg-blue-50 dark:bg-blue-950/40' : ''}`}>
                    <td className="px-2 py-1 font-mono"><button className="underline" onClick={() => d({ type: 'setActive', gtin: p.gtin })}>{p.gtin}</button></td>
                    <td className="px-2 py-1">{attrs(p)}</td>
                    <td className="px-2 py-1"><StatusDot status={statusOf(p.gtin)} /> {it.locked ? `✓ version ${it.version}` : 'not approved'}</td>
                    <td className="px-2 py-1">{it.fileReady ? '✓ built' : it.locked ? 'not built' : '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {!item.fileReady ? (
          <button className={primaryBtn} disabled={!item.locked} title={item.locked ? undefined : 'Approve this GTIN first (step 06)'} onClick={() => d({ type: 'buildFile', gtins: [activeGtin] })}>
            Build retailer file{group ? ' (this GTIN)' : ''} (simulated)
          </button>
        ) : (
          <span className="text-sm text-emerald-700 dark:text-emerald-400">✓ File built for {activeGtin}</span>
        )}
        {group && (
          <button className={outlineBtn} disabled={toBuild.length === 0} onClick={() => d({ type: 'buildFile', gtins: toBuild.map((p) => p.gtin) })}>
            Build files for all approved ({toBuild.length})
          </button>
        )}
        {multi && (
          <button className={outlineBtn} disabled={laneToBuild === 0} onClick={buildAllLanes}>
            Build all approved lanes ({laneToBuild} file{laneToBuild === 1 ? '' : 's'})
          </button>
        )}
      </div>
      {!item.locked && <p className="text-sm text-amber-800 dark:text-amber-300">GTIN {activeGtin} is not approved yet, so no file can be built for it.</p>}
      {item.fileReady && (
        <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
          <div className="mb-2 flex items-center justify-between text-sm font-semibold">Retailer file preview{group ? ` · ${activeGtin}` : ''} <MockTag kind="illustrative">Not the EDS format</MockTag></div>
          <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[10rem_1fr]">
            <dt className="font-semibold">GTIN</dt><dd>{activeGtin}</dd>
            <dt className="font-semibold">File</dt><dd className="font-mono">{fileName}</dd>
            <dt className="font-semibold">Retailer</dt><dd>{retailer?.name}</dd>
            <dt className="font-semibold">Version</dt><dd>{item.version} (locked)</dd>
            <dt className="font-semibold">Origin flag (R17)</dt><dd>{s.route === 'B' ? 'Third-party provided' : 'Generated by ACOS'}</dd>
            <dt className="font-semibold">Approval flag (R15)</dt><dd>Approved{item.clientRequired ? ' (client confirmed)' : ''}</dd>
            <dt className="font-semibold">TAB asset IDs</dt><dd><MockTag kind="not-implemented" /> images come from GCOS</dd>
            {ELEMENT_KEYS.filter((k) => item.content?.[k].text).map((k) => (
              <div key={k} className="contents"><dt className="font-semibold">{ELEMENT_LABELS[k]}</dt><dd>{item.content![k].text}</dd></div>
            ))}
          </dl>
        </div>
      )}
      <Continue to="08" label={group ? `${readyCount} retailer file(s) ready: send` : 'Retailer file ready: send'} disabled={readyCount === 0} why="build at least one file first" />
    </StepFrame>
  )
}

export function SendStep() {
  const { d, item, products, activeGtin, itemOf, statusOf, multi, lanesView, sendAllLanes } = useW2()
  const laneSendable = lanesView.reduce((n, lv) => n + products.filter((p) => lv.items[p.gtin]?.fileReady && !lv.items[p.gtin]?.sent).length, 0)
  const [reason, setReason] = useState<'content' | 'attribute' | 'technical'>('content')
  const group = products.length > 1
  const sendable = products.filter((p) => itemOf(p.gtin).fileReady && !itemOf(p.gtin).sent)
  const sentCount = products.filter((p) => itemOf(p.gtin).sent).length
  const send = (g: string) => d({ type: 'send', gtins: [g] })
  return (
    <StepFrame id="08">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
          <h3 className="text-sm font-semibold">Orchestration <MockTag kind="simulated" /></h3>
          <p className="text-xs">Drops the file in Azure Blob; owns retries and the duplicate check{group ? '. Each GTIN is sent, rejected and resent on its own.' : '.'}</p>
          <div className="flex flex-wrap gap-2">
            <button className={primaryBtn} disabled={!item.fileReady} title={item.fileReady ? undefined : 'No retailer file for this GTIN yet (step 07)'} onClick={() => send(activeGtin)}>
              {item.sent ? 'Send again (duplicate check)' : item.attempts ? 'Resend' : `Drop file in Azure Blob${group ? ' (this GTIN)' : ''}`}
            </button>
            {group && (
              <button className={outlineBtn} disabled={sendable.length === 0} onClick={() => d({ type: 'send', gtins: sendable.map((p) => p.gtin) })}>
                Send all approved ({sendable.length})
              </button>
            )}
            {multi && (
              <button className={outlineBtn} disabled={laneSendable === 0} onClick={sendAllLanes}>
                Send all approved lanes ({laneSendable})
              </button>
            )}
          </div>
          <p className="text-sm" role="status">{item.sent ? `✓ Listing submitted (attempt ${item.attempts}).` : item.attempts ? 'Not sent – resend needed.' : 'Not sent yet.'}</p>
        </div>
        <NotImplemented title="Syndigo">EDS uses ACOS content for flagged SKUs; CES publishes to retailers. Not connected in this prototype.</NotImplemented>
      </div>

      {group && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <table aria-label="Send status per GTIN" className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800"><tr><th className="px-2 py-1.5">GTIN</th><th className="px-2 py-1.5">Function · Variant · Size</th><th className="px-2 py-1.5">Send status</th><th className="px-2 py-1.5">Syndigo</th></tr></thead>
            <tbody>
              {products.map((p) => {
                const it = itemOf(p.gtin)
                return (
                  <tr key={p.gtin} className={`border-t border-slate-200 dark:border-slate-700 ${p.gtin === activeGtin ? 'bg-blue-50 dark:bg-blue-950/40' : ''}`}>
                    <td className="px-2 py-1 font-mono"><button className="underline" onClick={() => d({ type: 'setActive', gtin: p.gtin })}>{p.gtin}</button></td>
                    <td className="px-2 py-1">{attrs(p)}</td>
                    <td className="px-2 py-1"><StatusDot status={statusOf(p.gtin)} /> {it.sent ? `sent (attempt ${it.attempts})` : it.fileReady ? 'ready to send' : it.locked ? 'no file yet' : 'not approved'}</td>
                    <td className="px-2 py-1">{it.rejection ? `${it.rejection.reason}` : '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="mb-1 text-sm font-semibold">11 · Syndigo feedback (manual) <MockTag kind="simulated" /></h3>
        <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Try the loop: a rejection with a reason (R29) is routed by Orchestration{group ? `. It applies to the open GTIN (${activeGtin}) only; the rest of the group is untouched` : ''}.</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm">Reason{' '}
            <select value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} className="rounded border border-slate-300 bg-white px-1 py-0.5 dark:border-slate-600 dark:bg-slate-900">
              {REJECTION_REASONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
          <button className={outlineBtn} disabled={!item.sent} onClick={() => d({ type: 'reject', reason })}>Simulate rejection{group ? ` (${activeGtin})` : ''}</button>
        </div>
        {item.rejection && <p role="status" className="mt-2 rounded bg-amber-50 p-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200"><b>{item.rejection.reason}{group ? ` (${activeGtin})` : ''}.</b> {item.rejection.routed}</p>}
      </section>
      <Continue to="09" label={group ? `${sentCount} listing(s) submitted: status` : 'Listing submitted: status'} disabled={sentCount === 0} why="send a file first" />
    </StepFrame>
  )
}

export function LiveStep() {
  const { s, d, products, activeGtin, itemOf, statusOf } = useW2()
  const group = products.length > 1
  const sent = products.filter((p) => itemOf(p.gtin).sent && !itemOf(p.gtin).liveDate)
  const live = products.filter((p) => itemOf(p.gtin).liveDate)
  const closed = products.length > 0 && live.length === products.length
  return (
    <StepFrame id="09" refs={['R27', 'R30']}>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
          <h3 className="text-sm font-semibold">Weekly report <MockTag kind="simulated" /></h3>
          <p className="text-xs">Syndigo's weekly report confirms what is live. People upload it into ACOS (interim step).{group ? ' Every sent GTIN in the report is marked live; GTINs not sent yet are left alone.' : ''}</p>
          <button className={primaryBtn} disabled={sent.length === 0} onClick={() => d({ type: 'reportLive', gtins: sent.map((p) => p.gtin), date: new Date().toISOString().slice(0, 10) })}>Upload sample weekly report{group ? ` (${sent.length} sent)` : ''}</button>
          {live.length > 0 && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">✓ {group ? `${live.length} of ${products.length} GTINs live` : `Live date ${itemOf(activeGtin).liveDate}`}.{closed ? ` Request ${s.requestId} closed.` : group ? ' Request stays open until every GTIN is live.' : ''}</p>}        </div>
        <NotImplemented title="Automatic live-page check (R30)">Marked “Next” in the process map. Not built.</NotImplemented>
      </div>
      {group && (
        <ul className="space-y-0.5 text-xs" aria-label="Live status per GTIN">
          {products.map((p) => (
            <li key={p.gtin}><StatusDot status={statusOf(p.gtin)} /> <span className="font-mono">{p.gtin}</span> · {attrs(p)}: {itemOf(p.gtin).liveDate ? `live ${itemOf(p.gtin).liveDate}` : itemOf(p.gtin).sent ? 'sent, waiting for the report' : 'not sent'}</li>
          ))}
        </ul>
      )}
      <Continue to="10" label={closed ? 'Request closed: post-flight' : 'Post-flight'} disabled={live.length === 0} why="upload the weekly report first" />
    </StepFrame>
  )
}

export function PostflightStep() {
  const { s, reset } = useW2()
  return (
    <StepFrame id="10" refs={['R26', 'R36']}>
      <NotImplemented title="Stackline measurement">Scores the live listing from the live date and produces recommendations. Marked “Next”; not part of this prototype.</NotImplemented>
      <p className="text-sm">Result in the real flow: baseline set, and recommendations feed the next round of generation (the “Stackline insight” input at step 03, currently TBD).</p>
      <section className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="mb-1 text-sm font-semibold">ACOS data warehouse: approved copy kept for reuse <MockTag kind="simulated">In-browser only</MockTag></h3>
        {s.warehouse.length === 0 ? <p className="text-xs">Nothing stored.</p> : (
          <ul className="text-xs">{s.warehouse.map((w) => <li key={w.id}>✓ {w.label}{w.gtin ? ` (${w.gtin})` : ''} · {fmtTime(w.ts)}</li>)}</ul>
        )}
      </section>
      <button className={outlineBtn} onClick={() => { if (confirm('Start a new request? This clears the current Workflow 2 request.')) reset() }}>Start a new request</button>
    </StepFrame>
  )
}
