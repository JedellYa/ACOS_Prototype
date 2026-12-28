import { useState } from 'react'
import { DiffText } from '../components/DiffView'
import { RuleChecks } from '../components/ElementCard'
import { MockTag } from '../components/MockTag'
import { hasFail } from '../domain/rules'
import { ELEMENT_KEYS, ELEMENT_LABELS, type ElementKey } from '../domain/types'
import { checksFor, SCOPE_LABELS, scopeTargets, scopeWarnings, type PieceAction, type ScopeId } from '../domain/w2'
import { StatusDot } from './GroupBar'
import { GroupMatrix } from './GroupMatrix'
import { RetailerCompare } from './RetailerCompare'
import { useW2, type RegenResult } from './store'
import { Continue, outlineBtn, primaryBtn, StepFrame } from './ui'

const ACTION_LABEL: Record<PieceAction, string> = {
  generated: 'Generated',
  enhanced: 'Enhanced',
  kept: 'Kept as is',
  provider: 'From provider',
  empty: 'Empty',
}

function ActionBadge({ a }: { a: PieceAction }) {
  const c = a === 'empty' ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' : a === 'kept' ? 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100' : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200'
  return <span className={`rounded px-1.5 text-[10px] font-semibold ${c}`}>{ACTION_LABEL[a]}</span>
}

const SCOPE_ORDER: ScopeId[] = ['this', 'function', 'variant', 'functionVariant', 'all', 'selected']

function Row({ k, mode }: { k: ElementKey; mode: 'preflight' | 'edit' }) {
  const { d, parsed, requiredKeys, item, products, activeGtin, itemOf, regenerateField } = useW2()
  const [regen, setRegen] = useState<'idle' | 'busy' | RegenResult>('idle')
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [scope, setScope] = useState<ScopeId>('this')
  const [picked, setPicked] = useState<string[]>([])
  const [incl, setIncl] = useState(false)
  const piece = item.content![k]
  const inScope = requiredKeys.includes(k)
  const checks = checksFor(k, piece.text, parsed, item.exceptions)
  const raw = checksFor(k, piece.text, parsed, [])
  const claimFail = raw.some((c) => c.id === 'claim' && c.status === 'fail')
  const base = item.baseline[k]
  const showDiff = piece.action === 'enhanced' && base && base !== piece.text
  const group = products.length > 1
  const own = item.overrides.includes(k)

  // who a save applies to: scope targets, minus locked / empty packages, minus cells with their own text (unless ticked)
  const all = scopeTargets(products, activeGtin, scope, picked)
  const applied = all.filter((g) => {
    const it = itemOf(g)
    if (!it.content || it.locked) return false
    return g === activeGtin || incl || !it.overrides.includes(k)
  })
  const skipped = all.filter((g) => !applied.includes(g))
  const warnings = editing && scope !== 'this' ? scopeWarnings(draft, products, applied) : []
  const scopeCount = (sc: ScopeId) => scopeTargets(products, activeGtin, sc, picked).length
  const scopes = SCOPE_ORDER.filter((sc) => sc === 'this' || sc === 'all' || sc === 'selected' || scopeCount(sc) > 1)

  const close = () => {
    setEditing(false)
    setScope('this')
    setPicked([])
    setIncl(false)
  }

  return (
    <article aria-label={ELEMENT_LABELS[k]} className={`rounded-lg border bg-white p-3 dark:bg-slate-900 ${inScope && hasFail(checks) ? 'border-rose-300 dark:border-rose-800' : 'border-slate-200 dark:border-slate-700'} ${inScope ? '' : 'opacity-60'}`}>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-semibold">{ELEMENT_LABELS[k]}</h4>
        <ActionBadge a={piece.action} />
        {own && group && <span className="rounded bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200" title="Edited for this GTIN only; group edits skip it unless you tick 'include overridden'">✎ own text (overridden)</span>}
        {!inScope && <span className="text-[10px] text-slate-500">outside requested scope</span>}
      </div>
      {editing ? (
        <textarea aria-label={`Edit ${ELEMENT_LABELS[k]}`} autoFocus rows={k === 'description' ? 5 : 3} value={draft} onChange={(e) => setDraft(e.target.value)} className="w-full rounded border border-blue-400 bg-white p-2 text-sm dark:bg-slate-950" />
      ) : showDiff ? (
        <DiffText a={base!} b={piece.text} />
      ) : (
        <p className="whitespace-pre-wrap text-sm">{piece.text || <i className="text-slate-400">empty</i>}</p>
      )}
      {showDiff && !editing && <p className="mt-0.5 text-[11px] text-slate-500">Changes versus the existing text. <mark className="diff-add">added</mark> <span className="diff-del">removed</span></p>}
      {piece.sourceRefs.length > 0 && <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Based on: <span className="font-mono">{piece.sourceRefs.join(' ')}</span></p>}
      {inScope && <div className="mt-2"><RuleChecks checks={checks} /></div>}

      {editing && group && (
        <div className="mt-2 space-y-1.5 rounded border border-slate-200 p-2 text-xs dark:border-slate-700">
          <label className="flex flex-wrap items-center gap-2 font-medium">
            Apply to
            <select aria-label={`Apply ${ELEMENT_LABELS[k]} edit to`} value={scope} onChange={(e) => setScope(e.target.value as ScopeId)} className="rounded border border-slate-300 bg-white px-1 py-0.5 font-normal dark:border-slate-600 dark:bg-slate-900">
              {scopes.map((sc) => (
                <option key={sc} value={sc}>{SCOPE_LABELS[sc]}{sc === 'selected' ? '' : ` (${scopeCount(sc)})`}</option>
              ))}
            </select>
          </label>
          {scope === 'selected' && (
            <div className="flex flex-wrap gap-x-3 gap-y-0.5" role="group" aria-label="Selected GTINs">
              {products.filter((p) => p.gtin !== activeGtin).map((p) => (
                <label key={p.gtin} className="flex items-center gap-1">
                  <input type="checkbox" checked={picked.includes(p.gtin)} onChange={(e) => setPicked(e.target.checked ? [...picked, p.gtin] : picked.filter((x) => x !== p.gtin))} />
                  {[p.variant, p.function, p.size].filter(Boolean).join(' · ')} <span className="font-mono text-[10px] text-slate-500">{p.gtin}</span>
                </label>
              ))}
            </div>
          )}
          {scope !== 'this' && (
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={incl} onChange={(e) => setIncl(e.target.checked)} /> Include overridden (GTINs with their own text for this element)
            </label>
          )}
          <p role="status">
            Saves to {applied.length} GTIN{applied.length === 1 ? '' : 's'}: <span className="font-mono">{applied.join(', ')}</span>
            {skipped.length > 0 && <span className="block text-slate-500">Skipped {skipped.length}: {skipped.map((g) => `${g} (${!itemOf(g).content ? 'no content' : itemOf(g).locked ? 'locked' : 'own text'})`).join(', ')}</span>}
          </p>
          {warnings.length > 0 && (
            <ul role="alert" className="rounded border border-amber-300 bg-amber-50 p-1.5 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
              {warnings.slice(0, 4).map((w) => <li key={w}>⚠ {w}</li>)}
              {warnings.length > 4 && <li>…and {warnings.length - 4} more.</li>}
              <li>You can still save; each GTIN is re-validated on its own.</li>
            </ul>
          )}
        </div>
      )}

      <div className="mt-2 flex flex-wrap gap-1.5">
        {mode === 'preflight' && claimFail && inScope && (
          <button className={outlineBtn + ' !py-0.5 !text-xs'} onClick={() => d({ type: 'exception', key: k, on: !item.exceptions.includes(k) })}>
            {item.exceptions.includes(k) ? 'Withdraw claim exception' : 'Send claim exception to reviewer → grant'}
          </button>
        )}
        {mode === 'preflight' && inScope && hasFail(checks) && piece.action !== 'provider' && (
          <button
            className={outlineBtn + ' !py-0.5 !text-xs'}
            disabled={item.locked || regen === 'busy'}
            title={item.locked ? 'Version is locked' : 'Rewrite only this field; the other fields stay as they are'}
            onClick={async () => {
              setRegen('busy')
              setRegen(await regenerateField(k))
            }}
          >
            {regen === 'busy' ? 'Regenerating…' : `Regenerate ${ELEMENT_LABELS[k].toLowerCase()} only`}
          </button>
        )}
        {typeof regen === 'object' && (
          <span role="status" className={`self-center text-[11px] ${regen.remaining.length ? 'text-amber-800 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-400'}`}>
            {regen.remaining.length
              ? `${regen.changed ? 'Rewritten' : 'No other wording possible'}, but still failing: ${regen.remaining.join(' | ')}. The loaded sources cannot fix this; add source data or edit in step 06.`
              : `${regen.fixed.length ? `Fixed: ${regen.fixed.join(', ')}. ` : ''}${regen.changed ? 'Rewritten' : 'Unchanged'}; all checks pass. Other fields untouched.`}
          </span>
        )}
        {mode === 'edit' &&
          (editing ? (
            <>
              <button className={primaryBtn + ' !px-3 !py-1 !text-xs'} onClick={() => { d({ type: 'edit', key: k, text: draft, gtins: applied, mark: group && scope === 'this' }); close() }}>Save edit{group && scope !== 'this' ? ` to ${applied.length}` : ''}</button>
              <button className={outlineBtn + ' !py-0.5 !text-xs'} onClick={close}>Cancel</button>
            </>
          ) : (
            <button className={outlineBtn + ' !py-0.5 !text-xs'} disabled={item.locked} onClick={() => { setDraft(piece.text); setEditing(true) }} title={item.locked ? 'Version is locked' : undefined}>
              Edit
            </button>
          ))}
      </div>
    </article>
  )
}

export function PreflightStep() {
  const { parsed, requiredKeys, item } = useW2()
  if (!item.content) return <p className="text-sm">No content package yet for this GTIN. Go back to the generation step.</p>
  const missing = requiredKeys.filter((k) => !item.content![k].text.trim())
  const claimFails = requiredKeys.filter((k) => checksFor(k, item.content![k].text, parsed, item.exceptions).some((c) => c.id === 'claim' && c.status === 'fail'))
  const allChecks = requiredKeys.flatMap((k) => checksFor(k, item.content![k].text, parsed, item.exceptions))
  const score = allChecks.length ? Math.round((allChecks.filter((c) => c.status === 'pass').length / allChecks.length) * 100) : 0
  return (
    <StepFrame id="04" refs={['R14', 'R13']}>
      <RetailerCompare step="04" />
      <GroupMatrix />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Completeness (R14)</div>
          <div className={`text-lg font-semibold ${missing.length ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{missing.length ? `${missing.length} missing` : '✓ Complete'}</div>
          {missing.length > 0 && <div className="text-xs">{missing.map((k) => ELEMENT_LABELS[k]).join(', ')}</div>}
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Claims vs approved list (R13)</div>
          <div className={`text-lg font-semibold ${claimFails.length ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{claimFails.length ? `${claimFails.length} need a reviewer` : '✓ No exceptions'}</div>
          <div className="text-xs">Checked against your claims list <MockTag kind="mocked">not MMLD</MockTag></div>
        </div>
        <div className="rounded-lg border border-dashed border-slate-400 p-3">
          <div className="text-xs text-slate-500">Pre-flight quality score <MockTag kind="placeholder">Next · not built</MockTag></div>
          <div className="text-lg font-semibold">{score}%</div>
          <div className="text-xs">Illustrative: share of checks passing.</div>
        </div>
      </div>
      {claimFails.length > 0 && <p className="text-sm text-slate-600 dark:text-slate-300">Claim exceptions go to a reviewer (People). Granting one waives that claim failure at validation; it is logged. Or fix the text in step 06.</p>}
      <div className="space-y-2">
        {ELEMENT_KEYS.map((k) => <Row key={k} k={k} mode="preflight" />)}
      </div>
      <Continue to="05" label="Package fit for validation" disabled={missing.length > 0} why={`${missing.map((k) => ELEMENT_LABELS[k]).join(', ')} still empty. Go back and add source data or regenerate.`} />
    </StepFrame>
  )
}

export function ValidateStep() {
  const { s, d, validation, requiredKeys, item, products, itemOf, validationFor, statusOf, activeGtin } = useW2()
  if (!item.content || !validation) return <p className="text-sm">No content package yet for this GTIN.</p>
  const failKeys = requiredKeys.filter((k) => validation.perElement[k] && hasFail(validation.perElement[k]!))
  const back = s.route === 'B' ? 'B1' : '03'
  const group = products.length > 1
  return (
    <StepFrame id="05" refs={['R20']}>
      <GroupMatrix />
      <p className="text-sm text-slate-600 dark:text-slate-300">Orchestration checks every mandatory field, format, limit, GTIN and version{group ? ', separately for each GTIN' : ''}. It runs again after review comments.</p>
      {group && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <table aria-label="Validation per GTIN" className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800"><tr><th className="px-2 py-1.5">GTIN</th><th className="px-2 py-1.5">Function · Variant · Size</th><th className="px-2 py-1.5">Result</th><th className="px-2 py-1.5">Status</th></tr></thead>
            <tbody>
              {products.map((p) => {
                const v = validationFor(p.gtin)
                return (
                  <tr key={p.gtin} className={`border-t border-slate-200 dark:border-slate-700 ${p.gtin === activeGtin ? 'bg-blue-50 dark:bg-blue-950/40' : ''}`}>
                    <td className="px-2 py-1 font-mono"><button className="underline" onClick={() => d({ type: 'setActive', gtin: p.gtin })}>{p.gtin}</button></td>
                    <td className="px-2 py-1">{[p.function, p.variant, p.size].filter(Boolean).join(' · ')}</td>
                    <td className={`px-2 py-1 ${!v ? '' : v.failing ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{!v ? 'No content' : v.failing ? `✕ ${v.failCount} failure(s)` : '✓ Pass'}</td>
                    <td className="px-2 py-1"><StatusDot status={statusOf(p.gtin)} /> {itemOf(p.gtin).locked ? 'Approved' : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="mb-1 text-sm font-semibold">Package checks{group ? ` · GTIN ${activeGtin}` : ''}</h3>
        <ul className="space-y-0.5 text-xs">
          {validation.pkg.map((c) => <li key={c.id} className={c.status === 'pass' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>{c.status === 'pass' ? '✓' : '✕'} <b>{c.label}</b> – {c.detail}</li>)}
        </ul>
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-100 dark:bg-slate-800"><tr><th className="px-2 py-1.5">Element</th><th className="px-2 py-1.5">Result</th><th className="px-2 py-1.5">Detail</th></tr></thead>
          <tbody>
            {requiredKeys.map((k) => {
              const ch = validation.perElement[k]!
              const f = ch.filter((c) => c.status === 'fail')
              return (
                <tr key={k} className="border-t border-slate-200 dark:border-slate-700">
                  <td className="px-2 py-1 font-medium">{ELEMENT_LABELS[k]}</td>
                  <td className={`px-2 py-1 ${f.length ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{f.length ? '✕ Fail' : '✓ Pass'}</td>
                  <td className="px-2 py-1">{f.length ? f.map((c) => `${c.label}: ${c.detail}`).join(' ') : 'All checks pass'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {validation.failing ? (
        <div role="alert" className="space-y-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm dark:border-rose-800 dark:bg-rose-950">
          <p><b>{validation.failCount} failure(s)</b>{failKeys.length ? ` in: ${failKeys.map((k) => ELEMENT_LABELS[k]).join(', ')}` : ''}{group ? ` for GTIN ${activeGtin}` : ''}. Failures go back to {s.route === 'B' ? 'the provider' : '03'}.</p>
          <div className="flex flex-wrap gap-2">
            <button className={primaryBtn} onClick={() => d({ type: 'sendBack', to: back, why: `Validation failed (${validation.failCount}); sent back to ${s.route === 'B' ? 'provider (B1)' : '03'} (R20)` })}>
              {s.route === 'B' ? 'Return to provider (B1)' : 'Send back to 03'}
            </button>
            <button className={outlineBtn} onClick={() => d({ type: 'go', step: '06' })}>Fix in copywriter review (06) instead</button>
          </div>
          <p className="text-xs">The second option is a prototype shortcut: edits are re-validated live and approval stays blocked until everything passes.{group ? ' Other GTINs are not affected.' : ''}</p>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="font-semibold text-emerald-700 dark:text-emerald-400">✓ Validated package{group ? ` (GTIN ${activeGtin})` : ''}</p>
          <Continue to="06" label="Go to human approval" />
        </div>
      )}
    </StepFrame>
  )
}

export function ApprovalStep() {
  const { d, validation, item, products, activeGtin, itemOf, blockedWhy, approveAllPassing, multi, lanesView, approveAllLanes } = useW2()
  const [comment, setComment] = useState('')
  if (!item.content || !validation) return <p className="text-sm">No content package yet for this GTIN.</p>
  const group = products.length > 1
  const label = products.find((p) => p.gtin === activeGtin)?.name || activeGtin
  const blocked = blockedWhy(activeGtin)
  const approvable = products.filter((p) => !itemOf(p.gtin).locked && !blockedWhy(p.gtin))
  const lockedCount = products.filter((p) => itemOf(p.gtin).locked).length
  return (
    <StepFrame id="06">
      <RetailerCompare step="06" />
      <GroupMatrix />
      <p className="text-sm text-slate-600 dark:text-slate-300">
        The copywriter reviews and edits; the client approves where needed. Edits and comments go back to 05 and are re-checked. Approval locks version {item.version}; approved copy is kept for reuse.
        {group && ' In a group, an edit can be applied to a subset of GTINs (pick the scope next to Save); each GTIN is re-validated and approved on its own.'}
      </p>
      <div className={`rounded-lg border p-2 text-sm ${validation.failing ? 'border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950' : 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950'}`} role="status">
        Re-check (05){group ? ` · GTIN ${activeGtin}` : ''}: {validation.failing ? `✕ ${validation.failCount} failure(s)` : '✓ all checks pass'}
        {item.locked && <b className="ml-2">🔒 Version {item.version} locked</b>}
      </div>
      <div className="space-y-2">{ELEMENT_KEYS.map((k) => <Row key={k} k={k} mode="edit" />)}</div>

      <section className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="mb-1 text-sm font-semibold">Review comments{group ? ` · GTIN ${activeGtin}` : ''}</h3>
        <div className="flex gap-2">
          <input aria-label="Review comment" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="e.g. Please soften bullet 2" className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-950" />
          <button className={outlineBtn} disabled={!comment.trim() || item.locked} onClick={() => { d({ type: 'comment', text: comment.trim() }); setComment('') }}>Add comment and re-check</button>
        </div>
        <ul className="mt-2 space-y-0.5 text-xs">{item.comments.map((c) => <li key={c.id}>💬 {c.text}</li>)}</ul>
      </section>

      <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={item.clientRequired} disabled={item.locked} onChange={(e) => d({ type: 'patchItem', patch: { clientRequired: e.target.checked, clientConfirmed: false } })} />
          Client approval required{group ? ' for this GTIN' : ' for this request'} <MockTag kind="simulated" />
        </label>
        {item.clientRequired && (
          <label className="ml-6 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={item.clientConfirmed} disabled={item.locked} onChange={(e) => d({ type: 'patchItem', patch: { clientConfirmed: e.target.checked } })} />
            Client has confirmed (simulated)
          </label>
        )}
        {!item.locked ? (
          <div className="flex flex-wrap items-center gap-3">
            <button className={primaryBtn} disabled={!!blocked} onClick={() => d({ type: 'approve', gtins: [activeGtin] })}>
              Approve and lock version {item.version}{group ? ' (this GTIN)' : ''}
            </button>
            {blocked && <span role="status" className="text-sm text-slate-600 dark:text-slate-300">Blocked: {blocked}</span>}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Continue to="07" label={`Approved${group ? ` ${label}` : ''}: publish adapters`} />
            <button className={outlineBtn} onClick={() => d({ type: 'newVersion' })}>Open version {item.version + 1} for changes</button>
          </div>
        )}
      </section>

      {group && (
        <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900" aria-label="Group approval">
          <h3 className="text-sm font-semibold">Group approval</h3>
          <ul className="space-y-0.5 text-xs">
            {products.map((p) => {
              const why = blockedWhy(p.gtin)
              return (
                <li key={p.gtin} className={itemOf(p.gtin).locked ? 'text-emerald-700 dark:text-emerald-400' : why ? 'text-rose-700 dark:text-rose-400' : ''}>
                  <span className="font-mono">{p.gtin}</span> · {[p.variant, p.function, p.size].filter(Boolean).join(' · ')}: {itemOf(p.gtin).locked ? `🔒 approved (version ${itemOf(p.gtin).version})` : why ? `✕ ${why}` : '✓ ready to approve'}
                </li>
              )
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <button className={primaryBtn} disabled={approvable.length === 0} onClick={approveAllPassing}>Approve all passing ({approvable.length})</button>
            {lockedCount > 0 && <Continue to="07" label={`${lockedCount} approved: publish adapters`} />}
          </div>
          <p className="text-xs text-slate-500">GTINs that fail validation are left out; they do not block the others.</p>
        </section>
      )}
      {multi && (
        <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900" aria-label="Approval across retailers">
          <h3 className="text-sm font-semibold">Approval across retailers</h3>
          <p className="text-xs text-slate-500">Each retailer lane is approved and locked on its own; locking one does not lock the others.</p>
          <ul className="space-y-0.5 text-xs">
            {lanesView.map((lv) => {
              const locked = products.filter((p) => lv.items[p.gtin]?.locked).length
              const ready = products.filter((p) => { const it = lv.items[p.gtin]; const v = lv.validations[p.gtin]; return !!it?.content && !!v && !it.locked && !v.failing && !(it.clientRequired && !it.clientConfirmed) }).length
              return <li key={lv.id}><b>{lv.id === 'baseline' ? 'Generic' : lv.name}</b>: {locked}/{products.length} locked · {ready} ready to approve · {lv.failCount} failing check(s)</li>
            })}
          </ul>
          <button className={primaryBtn} disabled={lanesView.every((lv) => products.every((p) => { const it = lv.items[p.gtin]; const v = lv.validations[p.gtin]; return !it?.content || !v || it.locked || v.failing || (it.clientRequired && !it.clientConfirmed) }))} onClick={approveAllLanes}>Approve all passing in every lane</button>
        </section>
      )}
    </StepFrame>
  )
}
