import type { ReactNode } from 'react'

export type MockKind = 'mocked' | 'illustrative' | 'placeholder' | 'not-implemented' | 'works' | 'simulated'

/**
 * Slide language: lilac pills for things that run on sample data, the grey
 * dashed TBD treatment for anything outside the prototype. No colour wheel.
 */
const STYLES: Record<MockKind, { label: string; cls: string }> = {
  mocked: { label: 'Mocked', cls: 'bg-[var(--acos-lilac)] text-[var(--acos-deep)] border-transparent' },
  illustrative: { label: 'Illustrative', cls: 'bg-[var(--acos-lilac-light)] text-[var(--acos-deep)] border-transparent' },
  placeholder: { label: 'Placeholder', cls: 'bg-[var(--acos-lilac-light)] text-[var(--acos-deep)] border-transparent' },
  'not-implemented': { label: 'Not implemented', cls: 'bg-[var(--acos-tbd-bg)] text-[var(--acos-muted)] border-dashed border-[var(--acos-tbd-line)]' },
  works: { label: 'Works with sample data', cls: 'bg-[var(--acos-lilac)] text-[var(--acos-deep)] border-transparent' },
  simulated: { label: 'Simulated', cls: 'bg-[var(--acos-tbd-bg)] text-[var(--acos-muted)] border-[var(--acos-tbd-line)]' },
}

/** The one badge used everywhere a thing is not real. */
export function MockTag({ kind, children }: { kind: MockKind; children?: ReactNode }) {
  const s = STYLES[kind]
  return (
    <span className={`inline-flex items-center border px-1.5 py-px text-[10px] font-bold uppercase leading-none tracking-wide ${s.cls}`}>
      {children ?? s.label}
    </span>
  )
}

/** Dashed box for anything outside the prototype. Deliberately no data formats, arrows or sequencing. */
export function NotImplemented({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border border-dashed border-[var(--acos-tbd-line)] bg-[var(--acos-tbd-bg)] p-3 text-sm text-[var(--acos-muted)]">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="font-bold text-[var(--acos-deep)]">{title}</span>
        <MockTag kind="not-implemented" />
      </div>
      {children && <div className="text-xs">{children}</div>}
    </div>
  )
}
