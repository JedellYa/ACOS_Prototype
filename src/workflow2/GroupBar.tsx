import { classifyGroup } from '../domain/w2'
import { useW2, type GtinStatus } from './store'

export const STATUS_META: Record<GtinStatus, { label: string; dot: string }> = {
  none: { label: 'No content yet', dot: 'bg-[var(--acos-line)]' },
  generated: { label: 'Generated', dot: 'bg-[var(--acos-lilac)]0' },
  failing: { label: 'Failing checks', dot: 'bg-[var(--acos-pink)]' },
  approved: { label: 'Approved and locked', dot: 'bg-[var(--acos-deep)]' },
  sent: { label: 'Sent', dot: 'bg-[var(--acos-output)]' },
  rejected: { label: 'Rejected by Syndigo', dot: 'bg-[var(--acos-purple)]' },
  live: { label: 'Live', dot: 'bg-teal-500' },
}

export const StatusDot = ({ status }: { status: GtinStatus }) => (
  <span className="inline-flex items-center gap-1">
    <span aria-hidden className={`inline-block h-2.5 w-2.5 ${STATUS_META[status].dot}`} />
    <span className="sr-only">{STATUS_META[status].label}</span>
  </span>
)

/** GTIN tabs with a status dot each. Hidden for a single product. */
export function GroupBar() {
  const { s, products, activeGtin, d, statusOf } = useW2()
  if (products.length < 2) return null
  const shape = classifyGroup(products)
  return (
    <section aria-label="GTIN group" className="border border-[var(--acos-line-soft)] bg-white p-2  ">
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
        <b title={`Request for ${s.brand || 'no brand'}: ${products.length} GTINs`}>{s.brand ? `${s.brand}: ` : ''}Group of {products.length} GTINs</b>
        <span className="text-[var(--acos-muted)]">{shape.label}</span>
        <span className="ml-auto flex flex-wrap gap-x-2 text-[10px] text-[var(--acos-muted)]">
          {(['none', 'generated', 'failing', 'approved', 'sent', 'rejected', 'live'] as const).map((k) => (
            <span key={k} className="inline-flex items-center gap-1">
              <span aria-hidden className={`inline-block h-2 w-2 ${STATUS_META[k].dot}`} />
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
              className={`min-w-max border px-2 py-1 text-left text-xs ${active ? 'border-[var(--acos-purple)] bg-[var(--acos-purple)] text-[var(--acos-on-purple)]' : 'border-[var(--acos-line)] hover:border-[var(--acos-purple)] '}`}
            >
              <span className="flex items-center gap-1.5">
                <StatusDot status={statusOf(p.gtin)} />
                <span className="font-medium">{[p.variant, p.function, p.size].filter(Boolean).join(' · ') || 'GTIN'}</span>
              </span>
              <span className={`block font-mono text-[10px] ${active ? 'text-white' : 'text-[var(--acos-muted)]'}`}>{p.gtin}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
