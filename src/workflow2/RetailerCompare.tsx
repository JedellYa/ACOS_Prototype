import { hasFail } from '../domain/rules'
import { ELEMENT_KEYS, ELEMENT_LABELS } from '../domain/types'
import { checksFor } from '../domain/w2'
import { laneName } from './LaneTabs'
import { useW2 } from './store'

const norm = (t: string) => t.trim().replace(/\s+/g, ' ').toLowerCase()

/** The open GTIN, element by element, in every retailer lane: wording, length against that retailer's limit, pass/fail. Click to open that lane at the element. */
export function RetailerCompare({ step }: { step: '04' | '06' }) {
  const { d, lanesView, activeGtin, requiredKeys, multi } = useW2()
  if (!multi || !activeGtin) return null
  const withContent = lanesView.filter((lv) => lv.items[activeGtin]?.content)
  return (
    <details open className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">Compare retailers · GTIN {activeGtin}</summary>
      <p className="px-3 text-[11px] text-slate-500 dark:text-slate-400">Same product, each retailer's wording, length against that retailer's limit and checks. Look for claims that differ between retailers.</p>
      <div className="overflow-x-auto px-2 pb-2">
        <table aria-label="Retailer comparison" className="mt-1 w-full min-w-max text-left text-xs">
          <thead>
            <tr>
              <th className="px-2 py-1">Element</th>
              {lanesView.map((lv) => (
                <th key={lv.id} className={`px-2 py-1 font-semibold ${lv.active ? 'text-blue-700 dark:text-blue-300' : ''}`}>{laneName(lv.id, lv.name)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ELEMENT_KEYS.map((k) => {
              const inScope = requiredKeys.includes(k)
              const texts = lanesView.map((lv) => lv.items[activeGtin]?.content?.[k].text ?? '')
              return (
                <tr key={k} className={`border-t border-slate-200 align-top dark:border-slate-700 ${inScope ? '' : 'opacity-50'}`}>
                  <th scope="row" className="whitespace-nowrap px-2 py-1 font-medium">{ELEMENT_LABELS[k]}</th>
                  {lanesView.map((lv, i) => {
                    const it = lv.items[activeGtin]
                    const t = texts[i]
                    const src = lv.parsedBy[activeGtin]
                    if (!it?.content || !src) return <td key={lv.id} className="px-2 py-1 text-slate-400">no content yet</td>
                    const bad = inScope && hasFail(checksFor(k, t, src, it.exceptions))
                    const max = src.rules.limits[k]?.max
                    const same = t.trim() ? texts.filter((x, j) => j !== i && norm(x) === norm(t)).length : 0
                    return (
                      <td key={lv.id} className={`px-1 py-0.5 ${lv.active ? 'bg-blue-50 dark:bg-blue-950/40' : ''}`}>
                        <button onClick={() => d({ type: 'switchLane', id: lv.id, gtin: activeGtin, step })} aria-label={`Open ${laneName(lv.id, lv.name)}, ${ELEMENT_LABELS[k]}`} className="block w-52 rounded px-1 py-0.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                          <span className={bad ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}>{!t.trim() ? '○' : bad ? '✕' : '✓'}</span>{' '}
                          <span>{t.trim() ? (t.length > 90 ? `${t.slice(0, 89)}…` : t) : <i className="text-slate-400">empty</i>}</span>
                          <span className="block text-[10px] text-slate-500 dark:text-slate-400">{t.length}{max ? ` / ${max}` : ''} chars{same > 0 ? ` · same as ${same} other` : ''}</span>
                        </button>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {withContent.length < lanesView.length && <p className="px-3 pb-2 text-[11px] text-amber-800 dark:text-amber-300">{lanesView.length - withContent.length} lane(s) have no content for this GTIN yet: use "Generate for {lanesView.length} retailers" in step 03.</p>}
    </details>
  )
}
