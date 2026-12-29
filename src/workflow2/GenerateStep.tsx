import { MockTag } from '../components/MockTag'
import { EXISTING_CATALOGUE, RETAILERS } from '../data/sampleDataW2'
import { WORK_LABELS } from '../domain/w2'
import { ELEMENT_LABELS } from '../domain/types'
import { GenerationStrip } from './GenerationStrip'
import { StatusDot } from './GroupBar'
import { ACTOR_COLOR } from './mapStyle'
import { Simulated } from './StepCard'
import { useW2 } from './store'
import { Continue, outlineBtn, primaryBtn, RRef, StepFrame } from './ui'

export function GenerateStep() {
  const { s, d, parsed, generate, generating, products, activeGtin, item, itemOf, statusOf, multi, lanesView, generateAllLanes } = useW2()
  const retailer = RETAILERS.find((r) => r.id === s.retailerId)
  const ex = EXISTING_CATALOGUE.find((p) => p.gtin === activeGtin)
  const group = products.length > 1
  const open = products.filter((p) => !itemOf(p.gtin).locked)
  const anyContent = products.some((p) => itemOf(p.gtin).content)
  return (
    <StepFrame id="03" refs={['R23']}>
      {multi && (
        <div role="status" className="border border-[var(--acos-purple)] bg-[var(--acos-lilac)] p-2 text-sm  ">
          Writing for <b>{retailer?.id === 'baseline' ? 'Generic (all other retailers)' : retailer?.name}</b>: its own guidelines set the limits, avoid-terms and mandatory rules. The other {lanesView.length - 1} lane(s) keep their own content. Use "Generate for {lanesView.length} retailers" to write every lane at once.
        </div>
      )}
      <p className="text-sm text-[var(--acos-muted)]">
        <b>{retailer?.agent}</b> writes <b>{s.workType ? WORK_LABELS[s.workType].toLowerCase() : ''}</b>
        {s.workType === 'partial' && <> for: {s.partialKeys.map((k) => ELEMENT_LABELS[k]).join(', ')}</>}, using the generation inputs below{group ? ', once per GTIN with that GTIN\'s own facts, Function, Variant and Size' : ''}. The map notes the prototype starts from the Copilot agent; here it is a template. <MockTag kind="mocked" />
      </p>
      <GenerationStrip
        running={generating}
        agent={retailer?.agent ?? 'Retailer agent'}
        sources={[
          { label: 'Product info', used: true, detail: `${parsed.facts.length} facts for ${parsed.productName}${group ? ` (GTIN ${activeGtin})` : ''}` },
          { label: 'Brand guidelines', used: true, detail: `${parsed.guidelines.length} lines, ${parsed.guidelines.reduce((n, g) => n + g.avoidTerms.length, 0)} avoid-terms` },
          { label: 'Channel guidelines', used: true, detail: `Latest guidelines supplied at intake for ${retailer?.name ?? ''}` },
          { label: 'Retailer rules', used: true, detail: `Title ≤ ${parsed.rules.limits.title.max}, bullets ≤ ${parsed.rules.limits.bullet1.max}, description ≤ ${parsed.rules.limits.description.max}; ${parsed.rules.avoidTerms.length} avoid-terms` },
          { label: 'Stackline insight', used: false, detail: 'TBD in the process map. Not read by this prototype.' },
          { label: 'Approved copy', used: true, detail: ex ? `Last submitted ${ex.lastSubmitted} (existing content)` : 'None yet (new product)' },
        ]}
      />
      <p className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--acos-muted)]">
        <span aria-hidden className="inline-block h-2 w-2 shrink-0" style={{ background: ACTOR_COLOR.GCOS }} />
        <b className="text-[var(--acos-ink)]">GCOS</b> images by TAB asset ID <RRef>R23</RRef>
        <Simulated>Not implemented</Simulated>
      </p>

      {multi && (
        <div className="overflow-x-auto border border-[var(--acos-line)] bg-[var(--acos-bg)]">
          <table aria-label="Generation status per retailer" className="w-full text-left text-xs">
            <thead className="bg-[var(--acos-tbd-bg)]">
              <tr><th className="px-2 py-1.5">Retailer</th>{products.map((p) => <th key={p.gtin} className="px-2 py-1.5 font-mono font-normal">{p.gtin}</th>)}<th className="px-2 py-1.5">Title limit</th></tr>
            </thead>
            <tbody>
              {lanesView.map((lv) => (
                <tr key={lv.id} className={`border-t border-[var(--acos-line-soft)] ${lv.active ? 'bg-[var(--acos-lilac)]/40' : ''}`}>
                  <td className="px-2 py-1"><button className="underline" onClick={() => d({ type: 'switchLane', id: lv.id })}>{lv.id === 'baseline' ? 'Generic' : lv.name}</button></td>
                  {products.map((p) => <td key={p.gtin} className="px-2 py-1"><StatusDot status={lv.statusOf(p.gtin)} /> {lv.items[p.gtin]?.content ? 'written' : '–'}</td>)}
                  <td className="px-2 py-1">{Object.values(lv.parsedBy)[0]?.rules.limits.title.max ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {group && (
        <div className="overflow-x-auto border border-[var(--acos-line)] bg-[var(--acos-bg)]">
          <table aria-label="Generation status per GTIN" className="w-full text-left text-xs">
            <thead className="bg-[var(--acos-tbd-bg)]"><tr><th className="px-2 py-1.5">GTIN</th><th className="px-2 py-1.5">Function · Variant · Size</th><th className="px-2 py-1.5">Status</th><th className="px-2 py-1.5">Version</th></tr></thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.gtin} className={`border-t border-[var(--acos-line-soft)] ${p.gtin === activeGtin ? 'bg-[var(--acos-lilac)]/40' : ''}`}>
                  <td className="px-2 py-1 font-mono"><button className="underline" onClick={() => d({ type: 'setActive', gtin: p.gtin })}>{p.gtin}</button></td>
                  <td className="px-2 py-1">{[p.function, p.variant, p.size].filter(Boolean).join(' · ')}</td>
                  <td className="px-2 py-1"><StatusDot status={statusOf(p.gtin)} /> {itemOf(p.gtin).locked ? 'Locked (kept as is)' : itemOf(p.gtin).content ? 'Content generated' : 'Not generated'}</td>
                  <td className="px-2 py-1">{itemOf(p.gtin).version}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {multi && (
          <button className={primaryBtn} disabled={generating} onClick={() => void generateAllLanes()}>
            {generating ? 'Generating…' : `Generate for ${lanesView.length} retailers`}
          </button>
        )}
        {group && (
          <button className={multi ? outlineBtn : primaryBtn} disabled={generating || open.length === 0} onClick={() => void generate('all')}>
            {generating ? 'Generating…' : `${anyContent ? 'Regenerate' : 'Generate'} all (${open.length} GTIN${open.length === 1 ? '' : 's'}${multi ? ', this retailer' : ''})`}
          </button>
        )}
        <button className={group || multi ? outlineBtn : primaryBtn} disabled={generating || item.locked} title={item.locked ? 'Version is locked; open a new version in step 06' : undefined} onClick={() => void generate('active')}>
          {generating ? 'Generating…' : group ? `${item.content ? 'Regenerate' : 'Generate'} this GTIN only` : item.content ? 'Regenerate content package' : 'Generate content package'}
        </button>
        {generating && <span role="status" className="h-1.5 w-40 animate-pulse bg-[var(--acos-lilac)]0" />}
        {s.loops > 0 && <span className="text-xs text-[var(--acos-muted)]">Loops back so far: {s.loops}</span>}
      </div>
      {anyContent && <Continue to="04" label="Content package ready: pre-flight" />}
    </StepFrame>
  )
}
