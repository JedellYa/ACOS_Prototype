import { useState } from 'react'
import { GcosPanel } from './GcosPanel'
import { InputsPanel } from './InputsPanel'
import { OutputPanel } from './OutputPanel'
import { useStore } from '../state/store'

type Tab = 'content' | 'imagery'

/**
 * Step 5. Split into tabs so the written content and the GCOS image handover
 * do not compete for the same screen.
 */
export function ReviewStep() {
  const { state } = useStore()
  const [tab, setTab] = useState<Tab>('content')
  const asset = state.asset

  const tabs: { id: Tab; label: string; badge?: string }[] = [
    { id: 'content', label: 'Content' },
    {
      id: 'imagery',
      label: 'Imagery · GCOS',
      badge: !asset ? undefined : asset.status === 'delivered' ? '✓' : '…',
    },
  ]

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Review sections" className="flex gap-1 border-b border-[var(--acos-line)]">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`acos-t -mb-px border-b-2 px-3 py-1.5 text-sm font-bold ${
              tab === t.id ? 'border-[var(--acos-purple)] text-[var(--acos-purple)]' : 'border-transparent text-[var(--acos-muted)] hover:text-[var(--acos-ink)]'
            }`}
          >
            {t.label}
            {t.badge && <span className="ml-1.5 text-xs">{t.badge}</span>}
          </button>
        ))}
      </div>

      {tab === 'content' ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <aside aria-label="Inputs" className="lg:sticky lg:top-2 lg:max-h-[calc(100vh-1rem)] lg:self-start lg:overflow-y-auto">
            <h2 className="mb-2 text-base font-semibold">Inputs</h2>
            <InputsPanel />
          </aside>
          <OutputPanel />
        </div>
      ) : (
        <GcosPanel />
      )}
    </div>
  )
}
