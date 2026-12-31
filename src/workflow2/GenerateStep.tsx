import type { ReactNode } from 'react'
import { MockTag, NotImplemented } from '../components/MockTag'
import { EXISTING_CATALOGUE, RETAILERS } from '../data/sampleDataW2'
import { WORK_LABELS } from '../domain/w2'
import { ELEMENT_LABELS } from '../domain/types'
import { StatusDot } from './GroupBar'
import { useW2 } from './store'
import { ComparisonView } from './ComparisonView'
import { EnrichmentPanel } from './EnrichmentPanel'
import { Continue, outlineBtn, primaryBtn, StepFrame } from './ui'

const Box = ({ title, tag, children }: { title: string; tag: 'mocked' | 'illustrative' | 'placeholder' | 'not-implemented'; children: ReactNode }) => (
  <div className={`rounded-lg border p-2 text-sm ${tag === 'not-implemented' ? 'border-2 border-dashed border-slate-400' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'}`}>
    <div className="mb-0.5 flex items-center justify-between gap-2 font-semibold">{title} <MockTag kind={tag} /></div>
    <div className="text-xs text-slate-600 dark:text-slate-300">{children}</div>
  </div>
)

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
        <div role="status" className="rounded border border-blue-300 bg-blue-50 p-2 text-sm dark:border-blue-800 dark:bg-blue-950">
          Writing for <b>{retailer?.id === 'baseline' ? 'Generic (all other retailers)' : retailer?.name}</b>: its own guidelines set the limits, avoid-terms and mandatory rules. The other {lanesView.length - 1} lane(s) keep their own content. Use "Generate for {lanesView.length} retailers" to write every lane at once.
        </div>
      )}
      <p className="text-sm text-slate-600 dark:text-slate-300">
        <b>{retailer?.agent}</b> writes <b>{s.workType ? WORK_LABELS[s.workType].toLowerCase() : ''}</b>
        {s.workType === 'partial' && <> for: {s.partialKeys.map((k) => ELEMENT_LABELS[k]).join(', ')}</>}, using the generation inputs below{group ? ', once per GTIN with that GTIN\'s own facts, Function, Variant and Size' : ''}. The map notes the prototype starts from the Copilot agent; here it is a template. <MockTag kind="mocked" />
      </p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <Box title="Product info" tag="mocked">{parsed.facts.length} facts for {parsed.productName}{group ? ` (GTIN ${activeGtin})` : ''}</Box>
        <Box title="Brand guidelines" tag="illustrative">{parsed.guidelines.length} lines, {parsed.guidelines.reduce((n, g) => n + g.avoidTerms.length, 0)} avoid-terms</Box>
        <Box title="Channel guidelines" tag="placeholder">Latest guidelines supplied at intake for {retailer?.name}</Box>
        <Box title="Retailer rules" tag="placeholder">Title ≤ {parsed.rules.limits.title.max}, bullets ≤ {parsed.rules.limits.bullet1.max}, description ≤ {parsed.rules.limits.description.max}; {parsed.rules.avoidTerms.length} avoid-terms</Box>
        <Box title="Stackline insight" tag="not-implemented">TBD in the process map. Not used here.</Box>
        <Box title="Approved copy" tag="mocked">{ex ? `Last submitted ${ex.lastSubmitted} (existing content)` : 'None yet (new product)'}</Box>
      </div>
      <NotImplemented title="GCOS · images by TAB asset ID (R23)">Image production is outside this prototype.</NotImplemented>

      {multi && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <table aria-label="Generation status per retailer" className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800">
              <tr><th className="px-2 py-1.5">Retailer</th>{products.map((p) => <th key={p.gtin} className="px-2 py-1.5 font-mono font-normal">{p.gtin}</th>)}<th className="px-2 py-1.5">Title limit</th></tr>
            </thead>
            <tbody>
              {lanesView.map((lv) => (
                <tr key={lv.id} className={`border-t border-slate-200 dark:border-slate-700 ${lv.active ? 'bg-blue-50 dark:bg-blue-950/40' : ''}`}>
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
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <table aria-label="Generation status per GTIN" className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800"><tr><th className="px-2 py-1.5">GTIN</th><th className="px-2 py-1.5">Function · Variant · Size</th><th className="px-2 py-1.5">Status</th><th className="px-2 py-1.5">Version</th></tr></thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.gtin} className={`border-t border-slate-200 dark:border-slate-700 ${p.gtin === activeGtin ? 'bg-blue-50 dark:bg-blue-950/40' : ''}`}>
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
        {generating && <span role="status" className="h-1.5 w-40 animate-pulse rounded bg-blue-500" />}
        {s.loops > 0 && <span className="text-xs text-slate-500">Loops back so far: {s.loops}</span>}
      </div>

      {anyContent && <EnrichmentPanel />}
      {anyContent && <ComparisonView />}

      {anyContent && <Continue to="04" label="Content package ready: pre-flight" />}
    </StepFrame>
  )
}
