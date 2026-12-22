import type { ReactNode } from 'react'
import { CLAIMS, GUIDELINES, PRODUCTS, RETAILER_RULES } from '../data/sampleData'
import { useStore } from '../state/store'
import { MockTag, type MockKind } from './MockTag'

function Section({ title, tag, children }: { title: string; tag: MockKind; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <h3 className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold">
        {title}
        <MockTag kind={tag} />
      </h3>
      <ul className="space-y-1.5 text-sm">{children}</ul>
    </section>
  )
}

function Item({ id, children }: { id: string; children: ReactNode }) {
  const { state } = useStore()
  const on = state.highlight.includes(id)
  return (
    <li
      data-ref={id}
      className={`rounded px-2 py-1 transition ${on ? 'hl bg-blue-100 ring-2 ring-blue-500 dark:bg-blue-950' : 'bg-slate-50 dark:bg-slate-800/60'}`}
    >
      <span className="mr-1.5 font-mono text-[10px] text-slate-400">{id}</span>
      {children}
    </li>
  )
}

export function InputsPanel() {
  const { state } = useStore()
  const product = PRODUCTS.find((p) => p.id === state.productId)
  if (!product) return null
  return (
    <div className="space-y-3">
      <Section title="Product facts" tag="mocked">
        {product.facts.map((f) => (
          <Item key={f.id} id={f.id}>
            <span className="text-slate-500 dark:text-slate-400">{f.label}:</span> {f.value}
          </Item>
        ))}
      </Section>
      <Section title="Claims" tag="illustrative">
        {CLAIMS.map((c) => (
          <Item key={c.id} id={c.id}>
            {c.text}{' '}
            <span
              className={`ml-1 rounded px-1 text-[10px] font-semibold ${c.approved ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'}`}
            >
              {c.approved ? 'approved' : 'NOT approved'}
            </span>
          </Item>
        ))}
      </Section>
      <Section title="Brand copy guide" tag="illustrative">
        {GUIDELINES.map((g) => (
          <Item key={g.id} id={g.id}>
            {g.text}
          </Item>
        ))}
      </Section>
      <Section title={RETAILER_RULES.name} tag="placeholder">
        {RETAILER_RULES.notes.map((n) => (
          <Item key={n.id} id={n.id}>
            {n.text}
          </Item>
        ))}
        <li className="px-2 text-xs text-slate-500 dark:text-slate-400">Avoid: {RETAILER_RULES.avoidTerms.join(', ')}</li>
      </Section>
    </div>
  )
}
