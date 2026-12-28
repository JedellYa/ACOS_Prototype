import { useState } from 'react'
import { RETAILERS } from '../data/sampleDataW2'
import { STEP_META } from './ui'
import { useW2, type LaneView } from './store'
import { outlineBtn } from './ui'

/** Short label for a lane's progress: the furthest outcome across its GTINs. */
export function laneChip(lv: LaneView, gtins: string[]): { text: string; tone: 'bad' | 'ok' | 'info' | 'idle' } {
  const st = gtins.map((g) => lv.statusOf(g))
  if (st.length && st.every((x) => x === 'live')) return { text: 'live', tone: 'ok' }
  if (st.length && st.every((x) => x === 'sent' || x === 'live')) return { text: 'sent', tone: 'ok' }
  if (lv.failCount > 0) return { text: `${lv.failCount} failing`, tone: 'bad' }
  if (st.length && st.every((x) => x === 'approved' || x === 'sent' || x === 'live')) return { text: 'approved', tone: 'ok' }
  if (st.some((x) => x === 'approved')) return { text: `${st.filter((x) => x === 'approved').length}/${st.length} approved`, tone: 'info' }
  if (st.some((x) => x === 'generated')) return { text: `step ${lv.step}`, tone: 'info' }
  return { text: lv.step === '00' ? 'not started' : `step ${lv.step}`, tone: 'idle' }
}
const TONE = {
  bad: 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200',
  ok: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  info: 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200',
  idle: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
}
export const laneName = (id: string, name: string) => (id === 'baseline' ? 'Generic (all other retailers)' : name)

/** One tab per retailer lane; each lane keeps its own content, checks, approval and step. Shown for requests with 2+ retailers. */
export function LaneTabs() {
  const { s, d, lanesView, products } = useW2()
  const [menu, setMenu] = useState(false)
  if (lanesView.length < 2) return null
  const gtins = products.map((p) => p.gtin)
  const addable = RETAILERS.filter((r) => !s.retailerIds.includes(r.id))
  return (
    <section aria-label="Retailer lanes" className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
        <b>One request, {lanesView.length} retailer lanes</b>
        <span className="text-slate-500 dark:text-slate-400">Each retailer has its own guidelines, content, checks, approval, file and send. GTINs, product info, claims and brand guidelines are shared.</span>
      </div>
      <div role="tablist" aria-label="Retailers in this request" className="flex flex-wrap items-stretch gap-1">
        {lanesView.map((lv) => {
          const chip = laneChip(lv, gtins)
          return (
            <button
              key={lv.id}
              role="tab"
              aria-selected={lv.active}
              title={`${lv.name} · step ${lv.step} ${STEP_META[lv.step].title}`}
              onClick={() => d({ type: 'switchLane', id: lv.id })}
              className={`min-w-max rounded border px-2.5 py-1 text-left text-xs ${lv.active ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 hover:border-blue-500 dark:border-slate-600'}`}
            >
              <span className="font-semibold">{laneName(lv.id, lv.name)}</span>
              <span className={`ml-2 rounded px-1.5 text-[10px] font-semibold ${lv.active ? 'bg-white/90 text-slate-900' : TONE[chip.tone]}`}>{chip.text}</span>
            </button>
          )
        })}
        <div className="relative">
          <button className={outlineBtn + ' !px-2 !py-1 !text-xs'} aria-expanded={menu} disabled={addable.length === 0} onClick={() => setMenu(!menu)}>+ Add retailer</button>
          {menu && (
            <ul role="menu" className="absolute left-0 z-10 mt-1 max-h-60 w-60 overflow-auto rounded border border-slate-300 bg-white p-1 text-xs shadow dark:border-slate-600 dark:bg-slate-900">
              {addable.map((r) => (
                <li key={r.id}>
                  <button role="menuitem" className="w-full rounded px-2 py-1 text-left hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => { d({ type: 'addRetailer', id: r.id }); setMenu(false) }}>{laneName(r.id, r.name)}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
