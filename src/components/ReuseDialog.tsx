import { useEffect, useState } from 'react'
import { REUSE_SOURCES } from '../data/sampleData'
import { ELEMENT_KEYS, ELEMENT_LABELS, type GeneratedContent } from '../domain/types'
import { useStore } from '../state/store'
import { DiffText } from './DiffView'
import { MockTag } from './MockTag'

interface Src {
  id: string
  label: string
  description: string
  tag: 'illustrative' | 'works'
  pieces: Partial<GeneratedContent>
}

export function ReuseDialog({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useStore()
  const els = state.elements!

  const sources: Src[] = [
    ...REUSE_SOURCES.map((s) => ({
      id: s.id,
      label: s.label,
      description: s.description,
      tag: 'illustrative' as const,
      pieces: s.pieces,
    })),
    ...state.versions.map((v) => ({
      id: v.id,
      label: `Earlier version ${v.n} – ${v.note}`,
      description: 'Reuse text from an earlier version of this retailer package.',
      tag: 'works' as const,
      pieces: Object.fromEntries(ELEMENT_KEYS.map((k) => [k, { text: v.elements[k].text, sourceRefs: v.elements[k].sourceRefs }])) as GeneratedContent,
    })),
  ]
  const [sel, setSel] = useState(sources[0].id)
  const src = sources.find((s) => s.id === sel) ?? sources[0]
  const changes = ELEMENT_KEYS.filter((k) => src.pieces[k] && src.pieces[k]!.text !== els[k].text)

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const apply = () => {
    const content: Partial<GeneratedContent> = {}
    for (const k of changes) content[k] = src.pieces[k]
    dispatch({ type: 'applyGenerated', content, label: 'Content reused', note: `Reused from: ${src.label}` })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Reuse content">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-4 shadow-xl ">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Reuse existing content</h2>
          <button onClick={onClose} aria-label="Close" className="px-2 py-1 hover:bg-[var(--acos-tbd-bg)] ">✕</button>
        </div>
        <p className="mb-3 text-xs text-[var(--acos-muted)]">
          Pick a source. Changes against your current draft are highlighted before anything is applied. Locked or approved elements are skipped. Rule checks run again afterwards.
        </p>
        <div className="mb-3 space-y-1.5">
          {sources.map((s) => (
            <label key={s.id} className={`flex cursor-pointer gap-2 border p-2 text-sm ${sel === s.id ? 'border-[var(--acos-purple)] bg-[var(--acos-lilac)]' : 'border-[var(--acos-line-soft)]'}`}>
              <input type="radio" name="reuse" checked={sel === s.id} onChange={() => setSel(s.id)} />
              <span>
                <span className="font-medium">{s.label}</span> <MockTag kind={s.tag} />
                <span className="block text-xs text-[var(--acos-muted)]">{s.description}</span>
              </span>
            </label>
          ))}
        </div>
        <h3 className="mb-1 text-sm font-semibold">Preview: {changes.length} element(s) would change</h3>
        <div className="space-y-2">
          {changes.length === 0 && <p className="text-sm text-[var(--acos-muted)]">Nothing differs from the current draft.</p>}
          {changes.map((k) => {
            const skip = els[k].locked || els[k].approved
            return (
              <div key={k} className={`border p-2 ${skip ? 'border-dashed opacity-60' : 'border-[var(--acos-line-soft)]'}`}>
                <div className="mb-1 text-xs font-semibold">
                  {ELEMENT_LABELS[k]} {skip && <span className="font-normal text-[var(--acos-muted)]">– skipped ({els[k].locked ? 'locked' : 'approved'})</span>}
                </div>
                <DiffText a={els[k].text} b={src.pieces[k]!.text} />
              </div>
            )
          })}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="border border-[var(--acos-line)] px-3 py-1.5 text-sm ">Cancel</button>
          <button onClick={apply} disabled={changes.length === 0} className="bg-[var(--acos-purple)] px-3 py-1.5 text-sm font-medium text-[var(--acos-on-purple)] disabled:opacity-40">Apply and create new version</button>
        </div>
      </div>
    </div>
  )
}
