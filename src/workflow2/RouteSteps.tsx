import { MockTag, NotImplemented } from '../components/MockTag'
import { INITIAL_DRAFT } from '../data/sampleData'
import { EXISTING_CATALOGUE, RETAILERS } from '../data/sampleDataW2'
import { existingGaps, priorityRank, WORK_LABELS } from '../domain/w2'
import { ELEMENT_KEYS, ELEMENT_LABELS } from '../domain/types'
import { useW2 } from './store'
import { Continue, outlineBtn, primaryBtn, StepFrame } from './ui'

export function RouteStep() {
  const { s, d } = useW2()
  const retailer = RETAILERS.find((r) => r.id === s.retailerId)
  const choose = (route: 'A' | 'B') => {
    d({ type: 'patch', patch: { route } })
    d({ type: 'log', actor: 'Orchestration', step: '01', text: `Picked ${retailer?.agent}; work type: ${s.workType ? WORK_LABELS[s.workType] : '-'}; Route ${route} ${route === 'A' ? '(content needed from ACOS)' : '(content provided by third party)'}` })
    d({ type: 'go', step: '02' })
  }
  return (
    <StepFrame id="01">
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Orchestration picks the retailer agent (<b>{retailer?.agent}</b>) and the work type (<b>{s.workType ? WORK_LABELS[s.workType] : '-'}</b>). Who supplies the copy?
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <button onClick={() => choose('A')} className={`rounded-lg border-2 p-4 text-left hover:border-blue-500 ${s.route === 'A' ? 'border-blue-600 bg-blue-50 dark:bg-blue-950' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'}`}>
          <b>A · Content needed from ACOS</b>
          <span className="block text-sm text-slate-600 dark:text-slate-300">ACOS workflow begins: the retailer agent writes the content at step 03.</span>
        </button>
        <button onClick={() => choose('B')} className={`rounded-lg border-2 p-4 text-left hover:border-blue-500 ${s.route === 'B' ? 'border-blue-600 bg-blue-50 dark:bg-blue-950' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'}`}>
          <b>B · Content provided by a third party</b>
          <span className="block text-sm text-slate-600 dark:text-slate-300">E.g. Azoma (pilot) or another provider. No content is generated; the copy joins at 04.</span>
        </button>
      </div>
      <NotImplemented title="General content: Global API → Syndigo">The Global API → Syndigo bypass is not part of this prototype. Copy that is not retailer-specific is written in the <b>Generic (all other retailers)</b> lane: tick it under "Retailers for this request" at intake.</NotImplemented>
    </StepFrame>
  )
}

export function PriorityStep() {
  const { s, d, products, activeGtin, parsedFor, parsed, multi, lanesView } = useW2()
  const catalogueOf = (g: string) => EXISTING_CATALOGUE.find((p) => p.gtin === g)
  const rank = (g: string, lane?: string) => {
    const ex = catalogueOf(g)
    const hasEx = !!ex && Object.values(ex.existing).some((t) => t?.trim())
    const src = (lane && lanesView.find((l) => l.id === lane)?.parsedBy[g]) || parsedFor(g)
    const gaps = existingGaps(ex?.existing, src).filter((r) => r.state !== 'ok')
    const wanted = s.workType === 'partial' ? s.partialKeys.length : s.workType === 'enhance' ? gaps.length : ELEMENT_KEYS.length
    return { g, lane: lane ?? s.retailerId ?? '', hasEx, gaps: gaps.length, wanted, rank: priorityRank(hasEx, gaps.length) }
  }
  const order = { High: 0, Medium: 1, Low: 2 } as const
  const ranked = (multi ? lanesView.flatMap((lv) => products.map((p) => rank(p.gtin, lv.id))) : products.map((p) => rank(p.gtin))).sort((x, y) => order[x.rank] - order[y.rank] || y.gaps - x.gaps)
  const ex = catalogueOf(activeGtin)
  const rows = existingGaps(ex?.existing, parsed)
  const cur = rank(activeGtin)
  const row = products.find((p) => p.gtin === activeGtin)
  const retailerName = RETAILERS.find((r) => r.id === s.retailerId)?.name
  return (
    <StepFrame id="02" refs={['R02', 'R06', 'R19']}>
      <section className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="mb-1 text-sm font-semibold">Ranked work list: SKU × retailer × fix (R06) <MockTag kind="simulated" /></h3>
        <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
          {multi ? `One row per GTIN × retailer (${lanesView.map((l) => l.name).join(', ')})` : `One row per GTIN for ${retailerName}`}, work type {s.workType ? WORK_LABELS[s.workType] : '-'}. Illustrative rule: nothing exists or 5+ gaps = High, 2–4 = Medium, otherwise Low. The real ranking logic is still to be defined. Click a row to see its detail below.
        </p>
        <div className="overflow-x-auto">
          <table aria-label="Ranked work list" className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800">
              <tr><th className="px-2 py-1.5">#</th>{multi && <th className="px-2 py-1.5">Retailer</th>}<th className="px-2 py-1.5">GTIN</th><th className="px-2 py-1.5">Function · Variant · Size</th><th className="px-2 py-1.5">Gaps</th><th className="px-2 py-1.5">In scope</th><th className="px-2 py-1.5">Priority</th></tr>
            </thead>
            <tbody>
              {ranked.map((r, i) => {
                const p = products.find((x) => x.gtin === r.g)!
                return (
                  <tr key={`${r.lane}:${r.g}`} className={`cursor-pointer border-t border-slate-200 dark:border-slate-700 ${r.g === activeGtin && r.lane === s.retailerId ? 'bg-blue-50 dark:bg-blue-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`} onClick={() => d({ type: 'switchLane', id: r.lane, gtin: r.g })}>
                    <td className="px-2 py-1">{i + 1}</td>
                    {multi && <td className="px-2 py-1">{r.lane === 'baseline' ? 'Generic' : (lanesView.find((l) => l.id === r.lane)?.name ?? r.lane)}</td>}
                    <td className="px-2 py-1 font-mono">
                      <button className="underline" onClick={() => d({ type: 'switchLane', id: r.lane, gtin: r.g })}>{r.g}</button>
                    </td>
                    <td className="px-2 py-1">{[p.function, p.variant, p.size].filter(Boolean).join(' · ') || p.name}</td>
                    <td className="px-2 py-1">{r.hasEx ? `${r.gaps} gap(s)` : 'new: all gaps'}</td>
                    <td className="px-2 py-1">{r.wanted} element(s)</td>
                    <td className={`px-2 py-1 font-semibold ${r.rank === 'High' ? 'text-rose-700 dark:text-rose-400' : r.rank === 'Medium' ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{r.rank}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <fieldset className="mt-3">
          <legend className="text-sm font-semibold">Publish route (R19, whole request) <MockTag kind="simulated" /></legend>
          <div className="mt-1 flex gap-4">
            {(['Syndigo', 'Export', 'Manual'] as const).map((r) => (
              <label key={r} className="flex items-center gap-1 text-sm">
                <input type="radio" name="proute" checked={s.priorityRoute === r} onChange={() => d({ type: 'patch', patch: { priorityRoute: r } })} />
                {r}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section>
        <h3 className="mb-1 text-sm font-semibold">What exists vs retailer requirements{products.length > 1 && row ? ` · GTIN ${row.gtin}` : ''}</h3>
        {!ex ? (
          <p className="rounded border border-dashed border-slate-400 p-3 text-sm">New product: nothing exists yet, so every element is a gap.</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Last submitted version ({ex.lastSubmitted}) is the reference (R02). <MockTag kind="mocked" /></p>
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800">
                  <tr><th className="px-2 py-1.5">Element</th><th className="px-2 py-1.5">Existing text</th><th className="px-2 py-1.5">Status</th></tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.k} className="border-t border-slate-200 dark:border-slate-700">
                      <td className="px-2 py-1 font-medium">{ELEMENT_LABELS[r.k]}</td>
                      <td className="px-2 py-1">{r.t || <i className="text-slate-400">empty</i>}</td>
                      <td className={`px-2 py-1 ${r.state === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>{r.state === 'ok' ? '✓' : '✕'} {r.why}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-1 text-sm">GTIN {activeGtin} → <b>{cur.rank} priority</b>, {cur.wanted} element(s) in scope, {cur.gaps} gap(s) found.</p>
          </>
        )}
      </section>
      <Continue
        to={s.route === 'B' ? 'B1' : '03'}
        label={s.route === 'B' ? 'Prioritised: provider sends copy' : 'Prioritised: generate content'}
      />
    </StepFrame>
  )
}

const SAMPLE_COPY = () => Object.fromEntries(ELEMENT_KEYS.map((k) => [k, INITIAL_DRAFT[k].text]))
const copyCount = (c: Partial<Record<string, string>>) => ELEMENT_KEYS.filter((k) => c[k]?.trim()).length

export function ProviderSendsStep() {
  const { s, d, requiredKeys, item, products, itemOf, activeGtin } = useW2()
  const filled = products.filter((p) => copyCount(itemOf(p.gtin).providerCopy) > 0).length
  return (
    <StepFrame id="B1" refs={['R08']}>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        The provider (Azoma pilot or another) supplies finished copy{products.length > 1 ? ' for each GTIN; pick a GTIN above and paste its copy' : ''}. Paste it below to stand in for their file. <MockTag kind="mocked" />
      </p>
      <div className="flex flex-wrap gap-2">
        <button className={outlineBtn} onClick={() => d({ type: 'patchItem', patch: { providerCopy: SAMPLE_COPY() } })}>
          Load sample provider copy{products.length > 1 ? ' for this GTIN' : ''}
        </button>
        {products.length > 1 && (
          <button className={outlineBtn} onClick={() => products.forEach((p) => d({ type: 'patchItem', gtin: p.gtin, patch: { providerCopy: SAMPLE_COPY() } }))}>
            Load sample copy for all GTINs
          </button>
        )}
        <button className={outlineBtn} onClick={() => d({ type: 'patchItem', patch: { providerCopy: {} } })}>Clear{products.length > 1 ? ' this GTIN' : ''}</button>
      </div>
      {products.length > 1 && <p className="text-xs text-slate-500">Copy received for {filled} of {products.length} GTINs (editing {activeGtin}).</p>}
      <div className="grid gap-2 md:grid-cols-2">
        {ELEMENT_KEYS.map((k) => (
          <label key={k} className="block text-xs font-medium">
            {ELEMENT_LABELS[k]} {s.workType === 'partial' && !requiredKeys.includes(k) && <span className="font-normal text-slate-500">(not requested)</span>}
            <textarea rows={2} value={item.providerCopy[k] ?? ''} onChange={(e) => d({ type: 'patchItem', patch: { providerCopy: { ...item.providerCopy, [k]: e.target.value } } })} className="mt-0.5 w-full rounded border border-slate-300 bg-white p-1.5 text-sm font-normal dark:border-slate-600 dark:bg-slate-950" />
          </label>
        ))}
      </div>
      <Continue to="B2" label="Provider copy received" disabled={filled === 0} why="enter at least one element" />
    </StepFrame>
  )
}

export function UploadStep() {
  const { d, products, itemOf } = useW2()
  const withCopy = products.filter((p) => copyCount(itemOf(p.gtin).providerCopy) > 0)
  return (
    <StepFrame id="B2" refs={['R18']}>
      <p className="text-sm">
        An analyst uploads the provider file into ACOS:{' '}
        {products.length > 1 ? <><b>{withCopy.length}</b> of {products.length} GTINs have copy ({products.map((p) => `${p.gtin}: ${copyCount(itemOf(p.gtin).providerCopy)}/${ELEMENT_KEYS.length}`).join(' · ')}).</> : <><b>{copyCount(itemOf(products[0]?.gtin ?? '').providerCopy)}</b> of {ELEMENT_KEYS.length} elements present.</>}
      </p>
      <p className="rounded bg-slate-100 p-2 text-sm dark:bg-slate-800">
        <b>B3 · Skip generation.</b> No content is generated. The copy goes straight to pre-flight at 04 and then follows the same checks, validation, approval and syndication as Route A.
      </p>
      <button className={primaryBtn} disabled={withCopy.length === 0} onClick={() => d({ type: 'uploadProvider' })}>
        Upload into ACOS and go to pre-flight →
      </button>
    </StepFrame>
  )
}
