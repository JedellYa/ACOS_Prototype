import { classifyGroup } from '../domain/w2'
import { useW2, type GtinStatus } from './store'

export const STATUS_META: Record<GtinStatus, { label: string; dot: string }> = {
  none: { label: 'No content yet', dot: 'bg-slate-300 dark:bg-slate-600' },
  generated: { label: 'Generated', dot: 'bg-blue-500' },
  failing: { label: 'Failing checks', dot: 'bg-rose-500' },
  approved: { label: 'Approved and locked', dot: 'bg-emerald-500' },
  sent: { label: 'Sent', dot: 'bg-violet-500' },
  rejected: { label: 'Rejected by Syndigo', dot: 'bg-amber-500' },
  live: { label: 'Live', dot: 'bg-teal-500' },
}

export const StatusDot = ({ status }: { status: GtinStatus }) => (
  <span className="inline-flex items-center gap-1">
    <span aria-hidden className={`inline-block h-2.5 w-2.5 rounded-full ${STATUS_META[status].dot}`} />
    <span className="sr-only">{STATUS_META[status].label}</span>
  </span>
)

/** GTIN tabs with a status dot each. Hidden for a single product. */
export function GroupBar() {
  const { s, products, activeGtin, d, statusOf } = useW2()
  if (products.length < 2) return null
  const shape = classifyGroup(products)
  return (
    <section aria-label="GTIN group" className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
        <b title={`Request for ${s.brand || 'no brand'}: ${products.length} GTINs`}>{s.brand ? `${s.brand}: ` : ''}Group of {products.length} GTINs</b>
        <span className="text-slate-600 dark:text-slate-300">{shape.label}</span>
        <span className="ml-auto flex flex-wrap gap-x-2 text-[10px] text-slate-500 dark:text-slate-400">
          {(['none', 'generated', 'failing', 'approved', 'sent', 'rejected', 'live'] as const).map((k) => (
            <span key={k} className="inline-flex items-center gap-1">
              <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${STATUS_META[k].dot}`} />
              {STATUS_META[k].label}
            </span>
          ))}
        </span>
      </div>
      <div role="tablist" aria-label="GTINs in this request" className="flex gap-1 overflow-x-auto pb-1">
        {products.map((p) => {
          const active = p.gtin === activeGtin
          return (
            <button
              key={p.gtin}
              role="tab"
              aria-selected={active}
              title={`${p.name || p.gtin} · ${STATUS_META[statusOf(p.gtin)].label}`}
              onClick={() => d({ type: 'setActive', gtin: p.gtin })}
              className={`min-w-max rounded border px-2 py-1 text-left text-xs ${active ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 hover:border-blue-500 dark:border-slate-600'}`}
            >
              <span className="flex items-center gap-1.5">
                <StatusDot status={statusOf(p.gtin)} />
                <span className="font-medium">{[p.variant, p.function, p.size].filter(Boolean).join(' · ') || 'GTIN'}</span>
              </span>
              <span className={`block font-mono text-[10px] ${active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>{p.gtin}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
