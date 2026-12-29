import { ApprovalView } from './components/ApprovalView'
import { ArchitectureMap } from './components/ArchitectureMap'
import { Banner } from './components/Banner'
import { HandoffView } from './components/HandoffView'
import { ReviewStep } from './components/ReviewStep'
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
  else if (v === 5) body = <ReviewStep />
  else if (v === 6) body = <VersionsView />
  else if (v === 7) body = <ApprovalView />
  else body = <HandoffView />

  return (
    <div className="min-h-screen">
      <Banner />
      <header className="sticky top-0 z-40 border-b border-[var(--acos-line)] bg-[var(--acos-bg)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-2">
          <h1 className="text-base font-bold text-[var(--acos-deep)]">ACOS <span className="font-normal text-[var(--acos-muted)]">· concept</span></h1>
          <div className="mr-auto inline-flex border border-[var(--acos-line)]" role="group" aria-label="Workflow">
            {([['w1', 'Workflow 1 · Authoring walkthrough'], ['w2', 'Workflow 2 · End-to-end request (map v10)']] as const).map(([m, label]) => (
              <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={`acos-t px-3 py-1 text-xs font-medium ${mode === m ? 'bg-[var(--acos-purple)] text-[var(--acos-on-purple)]' : 'hover:bg-[var(--acos-lilac)]'}`}>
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
            className={`acos-t border px-2.5 py-1 text-xs font-medium ${v === 'arch' ? 'border-[var(--acos-purple)] bg-[var(--acos-purple)] text-[var(--acos-on-purple)]' : 'border-[var(--acos-line)] hover:border-[var(--acos-purple)]'}`}
          >
            Architecture map
          </button>
          {mode === 'w1' && <RoleSwitch />}
          <button
            onClick={() => dispatch({ type: 'theme' })}
            aria-label="Toggle dark mode"
            className="acos-t border border-[var(--acos-line)] px-2 py-1 text-xs hover:border-[var(--acos-purple)]"
          >
            {state.theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          <button
            onClick={() => {
              if (confirm('Reset the demo? Both workflows will be cleared.')) {
                reset()
                w2.reset()
              }
            }}
            className="acos-t border border-[var(--acos-pink)] px-2 py-1 text-xs font-medium text-[var(--acos-pink)]"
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
