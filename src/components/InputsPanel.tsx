import type { ReactNode } from 'react'
import { CLAIMS, GUIDELINES, PRODUCTS, RETAILER_RULES } from '../data/sampleData'
import { useStore } from '../state/store'
import { MockTag, type MockKind } from './MockTag'

function Section({ title, tag, children }: { title: string; tag: MockKind; children: ReactNode }) {
  return (
    <section className="border border-[var(--acos-line-soft)] bg-white p-3  ">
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
      className={`px-2 py-1 transition ${on ? 'hl bg-[var(--acos-lilac)] ring-2 ring-[var(--acos-purple)]' : 'bg-[var(--acos-tbd-bg)]'}`}
    >
      <span className="mr-1.5 font-mono text-[10px] text-[var(--acos-muted)]">{id}</span>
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
            <span className="text-[var(--acos-muted)]">{f.label}:</span> {f.value}
          </Item>
        ))}
      </Section>
      <Section title="Claims" tag="illustrative">
        {CLAIMS.map((c) => (
          <Item key={c.id} id={c.id}>
            {c.text}{' '}
            <span
              className={`ml-1 px-1 text-[10px] font-semibold ${c.approved ? 'bg-[var(--acos-lilac)] text-[var(--acos-deep)]  ' : 'bg-[var(--acos-pink)] text-[var(--acos-on-purple)]  '}`}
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
        <li className="px-2 text-xs text-[var(--acos-muted)]">Avoid: {RETAILER_RULES.avoidTerms.join(', ')}</li>
      </Section>
    </div>
  )
}
