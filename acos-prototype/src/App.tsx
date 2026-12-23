import { ApprovalView } from './components/ApprovalView'
import { ArchitectureMap } from './components/ArchitectureMap'
import { Banner } from './components/Banner'
import { HandoffView } from './components/HandoffView'
import { InputsPanel } from './components/InputsPanel'
import { OutputPanel } from './components/OutputPanel'
import { RoleSwitch } from './components/RoleSwitch'
import { GenerateStep, InputsStep, RetailerStep, SelectProduct } from './components/SetupSteps'
import { Stepper } from './components/Stepper'
import { VersionsView } from './components/VersionsView'
import { useStore } from './state/store'
import { useState } from 'react'
import { useW2 } from './workflow2/store'
import { Workflow2 } from './workflow2/Workflow2'

export default function App() {
  const { state, dispatch, reset } = useStore()
  const w2 = useW2()
  const [mode, setModeState] = useState<'w1' | 'w2'>(() => (localStorage.getItem('acos-proto-mode') === 'w2' ? 'w2' : 'w1'))
  const setMode = (m: 'w1' | 'w2') => {
    setModeState(m)
    localStorage.setItem('acos-proto-mode', m)
  }
  const v = state.view
  const generated = !!state.elements
  const hasProduct = !!state.productId

  let body
  if (v === 'arch') body = <ArchitectureMap />
  else if (v === 1 || !hasProduct) body = <SelectProduct />
  else if (v === 2) body = <InputsStep />
  else if (v === 3) body = <RetailerStep />
  else if (v === 4 || !generated) body = <GenerateStep />
  else if (v === 5)
    body = (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <aside aria-label="Inputs" className="lg:sticky lg:top-2 lg:max-h-[calc(100vh-1rem)] lg:self-start lg:overflow-y-auto">
          <h2 className="mb-2 text-base font-semibold">Inputs</h2>
          <InputsPanel />
        </aside>
        <OutputPanel />
      </div>
    )
  else if (v === 6) body = <VersionsView />
  else if (v === 7) body = <ApprovalView />
  else body = <HandoffView />

  return (
    <div className="min-h-screen">
      <Banner />
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-2">
          <h1 className="text-base font-bold">ACOS <span className="font-normal text-slate-500">· concept</span></h1>
          <div className="mr-auto inline-flex overflow-hidden rounded-md border border-slate-300 dark:border-slate-600" role="group" aria-label="Workflow">
            {([['w1', 'Workflow 1 · Authoring walkthrough'], ['w2', 'Workflow 2 · End-to-end request (map v10)']] as const).map(([m, label]) => (
              <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={`px-3 py-1 text-xs font-medium ${mode === m ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700'}`}>
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              setMode('w1')
              dispatch({ type: 'view', view: state.view === 'arch' && mode === 'w1' ? (hasProduct ? 2 : 1) : 'arch' })
            }}
            aria-pressed={v === 'arch' && mode === 'w1'}
            className={`rounded border px-2.5 py-1 text-xs font-medium ${v === 'arch' ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 dark:border-slate-600'}`}
          >
            Architecture map
          </button>
          {mode === 'w1' && <RoleSwitch />}
          <button
            onClick={() => dispatch({ type: 'theme' })}
            aria-label="Toggle dark mode"
            className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-600"
          >
            {state.theme === 'dark' ? '☀ Light' : '🌙 Dark'}
          </button>
          <button
            onClick={() => {
              if (confirm('Reset the demo? Both workflows will be cleared.')) {
                reset()
                w2.reset()
              }
            }}
            className="rounded border border-rose-300 px-2 py-1 text-xs text-rose-700 dark:border-rose-800 dark:text-rose-300"
          >
            Reset demo
          </button>
        </div>
        {mode === 'w1' && (
          <div className="mx-auto max-w-7xl px-4 pb-2">
            <Stepper />
          </div>
        )}
      </header>
      <main className="mx-auto max-w-7xl px-4 py-4">{mode === 'w1' ? body : <Workflow2 />}</main>
    </div>
  )
}
