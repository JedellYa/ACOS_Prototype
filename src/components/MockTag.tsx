import type { ReactNode } from 'react'

export type MockKind = 'mocked' | 'illustrative' | 'placeholder' | 'not-implemented' | 'works' | 'simulated' | 'live'

const STYLES: Record<MockKind, { label: string; cls: string }> = {
  mocked: { label: 'Mocked', cls: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-700' },
  illustrative: { label: 'Illustrative', cls: 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950 dark:text-sky-200 dark:border-sky-700' },
  placeholder: { label: 'Placeholder', cls: 'bg-violet-100 text-violet-900 border-violet-300 dark:bg-violet-950 dark:text-violet-200 dark:border-violet-700' },
  'not-implemented': { label: 'Not implemented', cls: 'bg-slate-100 text-slate-700 border-slate-400 border-dashed dark:bg-slate-800 dark:text-slate-300 dark:border-slate-500' },
  works: { label: 'Works with sample data', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-700' },
  simulated: { label: 'Simulated', cls: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-700' },
  // retrieved from the public web just now, not sample data
  live: { label: 'Live', cls: 'bg-teal-100 text-teal-900 border-teal-400 dark:bg-teal-950 dark:text-teal-200 dark:border-teal-600' },
}

/** The one badge used everywhere a thing is not real. */
export function MockTag({ kind, children }: { kind: MockKind; children?: ReactNode }) {
  const s = STYLES[kind]
  return (
    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${s.cls}`}>
      {children ?? s.label}
    </span>
  )
}

/** Dashed box for anything outside the prototype. Deliberately no data formats, arrows or sequencing. */
export function NotImplemented({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border-2 border-dashed border-slate-400 bg-slate-100/60 p-3 text-sm text-slate-600 dark:border-slate-500 dark:bg-slate-900/60 dark:text-slate-300">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="font-semibold">{title}</span>
        <MockTag kind="not-implemented" />
      </div>
      {children && <div className="text-xs">{children}</div>}
    </div>
  )
}
