import { OTHER_RETAILERS, PRODUCTS, RETAILER_RULES } from '../data/sampleData'
import { ELEMENT_KEYS, ELEMENT_LABELS } from '../domain/types'
import { useStore } from '../state/store'
import { InputsPanel } from './InputsPanel'
import { MockTag } from './MockTag'

const primary = 'bg-[var(--acos-purple)] px-4 py-2 text-sm font-semibold text-[var(--acos-on-purple)] hover:bg-[var(--acos-deep)] disabled:cursor-not-allowed disabled:opacity-40'

export function SelectProduct() {
  const { state, dispatch } = useStore()
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h2 className="text-lg font-semibold">1. Select a product <MockTag kind="placeholder" /></h2>
      <p className="text-sm text-[var(--acos-muted)]">Three placeholder products. Only the first is fully scripted in this demo.</p>
      <ul className="space-y-2">
        {PRODUCTS.map((p) => (
          <li key={p.id}>
            <button
              onClick={() => dispatch({ type: 'product', id: p.id })}
              aria-pressed={state.productId === p.id}
              className={`w-full border p-3 text-left ${state.productId === p.id ? 'border-[var(--acos-purple)] bg-[var(--acos-lilac)]' : 'border-[var(--acos-line-soft)] bg-white hover:border-[var(--acos-purple)]  '}`}
            >
              <span className="font-medium">{p.name}</span>
              <span className="block text-xs text-[var(--acos-muted)]">{p.category}</span>
            </button>
          </li>
        ))}
      </ul>
      {state.productId && !PRODUCTS.find((p) => p.id === state.productId)!.scripted && (
        <p role="status" className="border border-dashed border-[var(--acos-tbd-line)] p-3 text-sm">
          This product is not scripted in this demo. Pick the first product to walk the full flow.
        </p>
      )}
      <button
        className={primary}
        disabled={!state.productId || !PRODUCTS.find((p) => p.id === state.productId)!.scripted}
        onClick={() => dispatch({ type: 'view', view: 2 })}
      >
        Next: inputs →
      </button>
    </div>
  )
}

export function InputsStep() {
  const { dispatch } = useStore()
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h2 className="text-lg font-semibold">2. Inputs</h2>
      <p className="text-sm text-[var(--acos-muted)]">Everything the generator may draw on. Each block is tagged to show it is sample content.</p>
      <InputsPanel />
      <button className={primary} onClick={() => dispatch({ type: 'view', view: 3 })}>Next: retailer →</button>
    </div>
  )
}

export function RetailerStep() {
  const { dispatch } = useStore()
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h2 className="text-lg font-semibold">3. Retailer</h2>
      <div className="border border-[var(--acos-purple)] bg-[var(--acos-lilac)] p-3 ">
        <b>{RETAILER_RULES.name}</b> <MockTag kind="placeholder" />
        <ul className="mt-2 grid gap-x-6 gap-y-0.5 text-xs sm:grid-cols-2">
          {ELEMENT_KEYS.filter((k) => k !== 'bullet2' && k !== 'bullet3' && k !== 'bullet4' && k !== 'bullet5' && k !== 'bullet6').map((k) => (
            <li key={k}>
              {k === 'bullet1' ? 'Each bullet' : ELEMENT_LABELS[k]}: max {RETAILER_RULES.limits[k].max} characters
            </li>
          ))}
          <li>Avoid: {RETAILER_RULES.avoidTerms.join(', ')}</li>
        </ul>
      </div>
      <ul className="space-y-1.5">
        {OTHER_RETAILERS.map((r) => (
          <li key={r} className="border border-dashed border-[var(--acos-tbd-line)] p-2 text-sm text-[var(--acos-muted)]">
            {r} <MockTag kind="not-implemented">Not scripted</MockTag>
          </li>
        ))}
      </ul>
      <button className={primary} onClick={() => dispatch({ type: 'view', view: 4 })}>Next: generate →</button>
    </div>
  )
}

export function GenerateStep() {
  const { state, busy, generateAll, dispatch } = useStore()
  const product = PRODUCTS.find((p) => p.id === state.productId)!
  const running = busy.has('all')
  return (
    <div className="mx-auto max-w-xl space-y-4 text-center">
      <h2 className="text-lg font-semibold">4. Generate</h2>
      <p className="text-sm text-[var(--acos-muted)]">
        Create a draft package for <b>{product.name}</b> using <b>{RETAILER_RULES.name}</b>.
      </p>
      <p className="text-xs text-[var(--acos-muted)]">
        Generation is scripted with a short artificial delay. <MockTag kind="mocked" />
      </p>
      <button
        className={primary}
        disabled={running || state.role !== 'Creator'}
        onClick={async () => {
          if (state.elements) dispatch({ type: 'view', view: 5 })
          else await generateAll()
        }}
      >
        {running ? 'Generating…' : state.elements ? 'Draft exists – open review →' : 'Generate draft'}
      </button>
      {state.role !== 'Creator' && <p className="text-sm">Switch to the Creator role to generate.</p>}
      {running && <div role="status" className="mx-auto h-1.5 w-48 animate-pulse bg-[var(--acos-lilac)]0" />}
    </div>
  )
}
