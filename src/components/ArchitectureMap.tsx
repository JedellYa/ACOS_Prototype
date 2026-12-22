import { useStore, type StepNo } from '../state/store'
import { MockTag, type MockKind } from './MockTag'

interface Item {
  name: string
  kind: MockKind
  go?: StepNo
}
interface Column {
  title: string
  items: Item[]
}

const COLUMNS: Column[] = [
  {
    title: 'Inputs',
    items: [
      { name: 'Product facts', kind: 'works', go: 2 },
      { name: 'Approved claims', kind: 'works', go: 2 },
      { name: 'Brand copy guide', kind: 'works', go: 2 },
      { name: 'Retailer rules', kind: 'placeholder', go: 3 },
      { name: 'Source master data systems', kind: 'not-implemented' },
    ],
  },
  {
    title: 'Content generation',
    items: [
      { name: 'Generation adapter (interface)', kind: 'works', go: 4 },
      { name: 'Scripted generator', kind: 'simulated', go: 4 },
      { name: 'Live language model', kind: 'not-implemented' },
    ],
  },
  {
    title: 'Review and control',
    items: [
      { name: 'Rule checks', kind: 'works', go: 5 },
      { name: 'Edit / lock / partial regenerate', kind: 'works', go: 5 },
      { name: 'Versions, diff, audit', kind: 'works', go: 6 },
      { name: 'Roles and approval', kind: 'simulated', go: 7 },
      { name: 'Real identity / permissions', kind: 'not-implemented' },
    ],
  },
  {
    title: 'Handoff',
    items: [
      { name: 'Approved copy view', kind: 'works', go: 8 },
      { name: 'Handoff record', kind: 'simulated', go: 8 },
      { name: 'GCOS', kind: 'not-implemented', go: 8 },
      { name: 'Content repositories', kind: 'not-implemented', go: 8 },
      { name: 'TAP', kind: 'not-implemented', go: 8 },
    ],
  },
  {
    title: 'Distribution',
    items: [
      { name: 'Retailer syndication', kind: 'not-implemented' },
      { name: 'Remediation / scoring of live content', kind: 'not-implemented' },
    ],
  },
]

export function ArchitectureMap() {
  const { dispatch, state } = useStore()
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">Architecture map</h2>
      <p className="rounded bg-violet-50 px-3 py-2 text-sm text-violet-900 dark:bg-violet-950 dark:text-violet-200">
        Areas for definition, not confirmed capabilities. Click an item with a screen to jump to it.
      </p>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        {COLUMNS.map((c) => (
          <section key={c.title} className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
            <h3 className="mb-2 text-sm font-semibold">{c.title}</h3>
            <ul className="space-y-2">
              {c.items.map((it) => {
                const body = (
                  <>
                    <span className="block text-sm">{it.name}</span>
                    <MockTag kind={it.kind} />
                  </>
                )
                const dashed = it.kind === 'not-implemented'
                const cls = `w-full rounded border p-2 text-left ${dashed ? 'border-2 border-dashed border-slate-400 text-slate-600 dark:text-slate-300' : 'border-slate-200 dark:border-slate-700'}`
                const target = it.go
                const reachable = target !== undefined && (target <= 4 ? !!state.productId : !!state.elements)
                return (
                  <li key={it.name}>
                    {target !== undefined ? (
                      <button
                        className={cls + ' hover:border-blue-500 disabled:cursor-not-allowed'}
                        disabled={!reachable}
                        title={reachable ? undefined : 'Select a product / generate content first'}
                        onClick={() => dispatch({ type: 'view', view: target })}
                      >
                        {body}
                      </button>
                    ) : (
                      <div className={cls}>{body}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Not shown: the separate remediation workflow for existing live content (baseline, scoring, triage) is outside this prototype.
      </p>
    </div>
  )
}

