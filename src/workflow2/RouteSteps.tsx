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
      <p className="text-sm text-[var(--acos-muted)]">
        Orchestration picks the retailer agent (<b>{retailer?.agent}</b>) and the work type (<b>{s.workType ? WORK_LABELS[s.workType] : '-'}</b>). Who supplies the copy?
      </p>
      {/* The slide's split: two tagged exits from 01, the chosen one stays lit. */}
      <div className="grid gap-3 md:grid-cols-2">
        <RouteExit
          tag="A"
          on={s.route === 'A'}
          dimmed={s.route === 'B'}
          title="Content needed from ACOS"
          detail="ACOS workflow begins: the retailer agent writes the content at step 03."
          output="ACOS workflow begins"
          onPick={() => choose('A')}
        />
        <RouteExit
          tag="B"
          on={s.route === 'B'}
          dimmed={s.route === 'A'}
          lilac
          title="Content provided by a third party"
          detail="Azoma (pilot) or another provider supplies finished copy. No content is generated; the copy joins at 04."
          output="Joins at 04"
          onPick={() => choose('B')}
        />
      </div>
      <NotImplemented title="General content: Global API → Syndigo">The Global API → Syndigo bypass is not part of this prototype. Copy that is not retailer-specific is written in the <b>Generic (all other retailers)</b> lane: tick it under "Retailers for this request" at intake.</NotImplemented>
    </StepFrame>
  )
}

/** One exit from the 01 split, drawn like the slide's purple A / B boxes. */
function RouteExit({
  tag,
  on,
  dimmed,
  lilac,
  title,
  detail,
  output,
  onPick,
}: {
  tag: 'A' | 'B'
  on: boolean
  dimmed: boolean
  lilac?: boolean
  title: string
  detail: string
  output: string
  onPick: () => void
}) {
  return (
    <button
      onClick={onPick}
      aria-pressed={on}
      className={`acos-t border p-3 text-left ${lilac ? 'border-dashed' : ''} ${
        on ? 'border-[var(--acos-purple)]' : 'border-[var(--acos-line)] hover:border-[var(--acos-purple)]'
      } ${dimmed ? 'opacity-50' : ''}`}
      style={lilac && on ? { background: 'var(--acos-lilac)' } : undefined}
    >
      <span className="flex items-center gap-2">
        <span
          className={`acos-t flex h-6 w-6 shrink-0 items-center justify-center border text-sm font-bold ${
            on ? 'border-[var(--acos-purple)] bg-[var(--acos-purple)] text-[var(--acos-on-purple)]' : 'border-[var(--acos-line)] text-[var(--acos-muted)]'
          }`}
        >
          {tag}
        </span>
        <b className="text-sm">{title}</b>
      </span>
      <span className="mt-1.5 block text-[13px] text-[var(--acos-muted)]">{detail}</span>
      <span className="mt-1.5 block border-t border-[var(--acos-line-soft)] pt-1.5 text-[13px] font-bold text-[var(--acos-output)]">→ {output}</span>
    </button>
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
      <section className="border border-[var(--acos-line-soft)] bg-white p-3  ">
        <h3 className="mb-1 text-sm font-semibold">Ranked work list: SKU × retailer × fix (R06) <MockTag kind="simulated" /></h3>
        <p className="mb-2 text-xs text-[var(--acos-muted)]">
          {multi ? `One row per GTIN × retailer (${lanesView.map((l) => l.name).join(', ')})` : `One row per GTIN for ${retailerName}`}, work type {s.workType ? WORK_LABELS[s.workType] : '-'}. Illustrative rule: nothing exists or 5+ gaps = High, 2–4 = Medium, otherwise Low. The real ranking logic is still to be defined. Click a row to see its detail below.
        </p>
        <div className="overflow-x-auto">
          <table aria-label="Ranked work list" className="w-full text-left text-xs">
            <thead className="bg-[var(--acos-tbd-bg)]">
              <tr><th className="px-2 py-1.5">#</th>{multi && <th className="px-2 py-1.5">Retailer</th>}<th className="px-2 py-1.5">GTIN</th><th className="px-2 py-1.5">Function · Variant · Size</th><th className="px-2 py-1.5">Gaps</th><th className="px-2 py-1.5">In scope</th><th className="px-2 py-1.5">Priority</th></tr>
            </thead>
            <tbody>
              {ranked.map((r, i) => {
                const p = products.find((x) => x.gtin === r.g)!
                return (
                  <tr key={`${r.lane}:${r.g}`} className={`cursor-pointer border-t border-[var(--acos-line-soft)] ${r.g === activeGtin && r.lane === s.retailerId ? 'bg-[var(--acos-lilac)]/40' : 'hover:bg-[var(--acos-tbd-bg)] '}`} onClick={() => d({ type: 'switchLane', id: r.lane, gtin: r.g })}>
                    <td className="px-2 py-1">{i + 1}</td>
                    {multi && <td className="px-2 py-1">{r.lane === 'baseline' ? 'Generic' : (lanesView.find((l) => l.id === r.lane)?.name ?? r.lane)}</td>}
                    <td className="px-2 py-1 font-mono">
                      <button className="underline" onClick={() => d({ type: 'switchLane', id: r.lane, gtin: r.g })}>{r.g}</button>
                    </td>
                    <td className="px-2 py-1">{[p.function, p.variant, p.size].filter(Boolean).join(' · ') || p.name}</td>
                    <td className="px-2 py-1">{r.hasEx ? `${r.gaps} gap(s)` : 'new: all gaps'}</td>
                    <td className="px-2 py-1">{r.wanted} element(s)</td>
                    <td className={`px-2 py-1 font-semibold ${r.rank === 'High' ? 'text-[var(--acos-pink)]' : r.rank === 'Medium' ? 'text-[var(--acos-deep)] ' : 'text-[var(--acos-deep)]'}`}>{r.rank}</td>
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
          <p className="border border-dashed border-[var(--acos-tbd-line)] p-3 text-sm">New product: nothing exists yet, so every element is a gap.</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-[var(--acos-muted)]">Last submitted version ({ex.lastSubmitted}) is the reference (R02). <MockTag kind="mocked" /></p>
            <div className="overflow-x-auto border border-[var(--acos-line)] bg-[var(--acos-bg)]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--acos-tbd-bg)]">
                  <tr><th className="px-2 py-1.5">Element</th><th className="px-2 py-1.5">Existing text</th><th className="px-2 py-1.5">Status</th></tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.k} className="border-t border-[var(--acos-line-soft)]">
                      <td className="px-2 py-1 font-medium">{ELEMENT_LABELS[r.k]}</td>
                      <td className="px-2 py-1">{r.t || <i className="text-[var(--acos-muted)]">empty</i>}</td>
                      <td className={`px-2 py-1 ${r.state === 'ok' ? 'text-[var(--acos-deep)]' : 'text-[var(--acos-pink)]'}`}>{r.state === 'ok' ? '✓' : '✕'} {r.why}</td>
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
      <p className="text-sm text-[var(--acos-muted)]">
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
      {products.length > 1 && <p className="text-xs text-[var(--acos-muted)]">Copy received for {filled} of {products.length} GTINs (editing {activeGtin}).</p>}
      <div className="grid gap-2 md:grid-cols-2">
        {ELEMENT_KEYS.map((k) => (
          <label key={k} className="block text-xs font-medium">
            {ELEMENT_LABELS[k]} {s.workType === 'partial' && !requiredKeys.includes(k) && <span className="font-normal text-[var(--acos-muted)]">(not requested)</span>}
            <textarea rows={2} value={item.providerCopy[k] ?? ''} onChange={(e) => d({ type: 'patchItem', patch: { providerCopy: { ...item.providerCopy, [k]: e.target.value } } })} className="mt-0.5 w-full border border-[var(--acos-line)] bg-white p-1.5 text-sm font-normal  " />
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
      <p className="bg-[var(--acos-tbd-bg)] p-2 text-sm ">
        <b>B3 · Skip generation.</b> No content is generated. The copy goes straight to pre-flight at 04 and then follows the same checks, validation, approval and syndication as Route A.
      </p>
      <button className={primaryBtn} disabled={withCopy.length === 0} onClick={() => d({ type: 'uploadProvider' })}>
        Upload into ACOS and go to pre-flight →
      </button>
    </StepFrame>
  )
}
