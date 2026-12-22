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
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : ok
                      ? 'border-slate-300 bg-white text-slate-700 hover:border-blue-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200'
                      : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600'
                }`}
              >
                <span className={`grid h-4 w-4 place-items-center rounded-full text-[10px] ${done(s.n) && !active ? 'bg-emerald-500 text-white' : 'bg-black/10 dark:bg-white/10'}`}>
                  {done(s.n) && !active ? '✓' : s.n}
                </span>
                {s.label}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

