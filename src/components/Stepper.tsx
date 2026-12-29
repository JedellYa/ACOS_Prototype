import { useStore, type StepNo } from '../state/store'
import { ELEMENT_KEYS } from '../domain/types'

const STEPS: { n: StepNo; label: string }[] = [
  { n: 1, label: 'Select product' },
  { n: 2, label: 'Inputs' },
  { n: 3, label: 'Retailer' },
  { n: 4, label: 'Generate' },
  { n: 5, label: 'Review / edit' },
  { n: 6, label: 'Revisions + diff' },
  { n: 7, label: 'Approve' },
  { n: 8, label: 'Handoff' },
]

export function Stepper() {
  const { state, dispatch } = useStore()
  const hasProduct = !!state.productId
  const generated = !!state.elements
  const allApproved = !!state.packageApproval
  const enabled = (n: StepNo) => {
    if (n === 1) return true
    if (n <= 4) return hasProduct
    if (n <= 7) return generated
    return allApproved
  }
  const done = (n: number) => {
    if (n === 1) return hasProduct
    if (n <= 3) return generated
    if (n === 4) return generated
    if (n === 5) return generated && ELEMENT_KEYS.some((k) => state.elements![k].approved)
    if (n === 6) return state.versions.length > 1
    if (n === 7) return allApproved
    return state.handoffDone
  }
  return (
    <nav aria-label="Workflow steps" className="overflow-x-auto">
      <ol className="flex min-w-max gap-1">
        {STEPS.map((s) => {
          const active = state.view === s.n
          const ok = enabled(s.n)
          return (
            <li key={s.n}>
              <button
                disabled={!ok}
                aria-current={active ? 'step' : undefined}
                onClick={() => dispatch({ type: 'view', view: s.n })}
                title={ok ? undefined : s.n === 8 ? 'Available once the package is approved' : s.n >= 5 ? 'Generate content first' : 'Select a product first'}
                className={`acos-t flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium ${
                  active
                    ? 'border-[var(--acos-purple)] bg-[var(--acos-purple)] text-[var(--acos-on-purple)]'
                    : ok
                      ? 'border-[var(--acos-line)] text-[var(--acos-ink)] hover:border-[var(--acos-purple)]'
                      : 'cursor-not-allowed border-[var(--acos-line-soft)] text-[var(--acos-line)]'
                }`}
              >
                <span
                  className={`font-mono text-xs font-bold ${
                    active ? 'text-white' : done(s.n) ? 'text-[var(--acos-deep)]' : ok ? 'text-[var(--acos-purple)]' : ''
                  }`}
                >
                  {String(s.n).padStart(2, '0')}
                </span>
                {s.label}
                {done(s.n) && !active && <span className="acos-tick text-[10px] font-bold text-[var(--acos-deep)]">✓</span>}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

