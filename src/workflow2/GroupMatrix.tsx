import { hasFail } from '../domain/rules'
import { ELEMENT_KEYS, ELEMENT_LABELS } from '../domain/types'
import { checksFor } from '../domain/w2'
import { useW2 } from './store'

const key = (t: string) => t.trim().replace(/\s+/g, ' ').toLowerCase()
const snip = (t: string) => (t.length > 44 ? `${t.slice(0, 43)}…` : t)

/** Elements × GTINs grid: snippet, check status, and "same text as N others". Click a cell to open that GTIN. */
export function GroupMatrix() {
  const { products, activeGtin, d, itemOf, parsedFor, requiredKeys } = useW2()
  if (products.length < 2) return null
  return (
    <details open className="border border-[var(--acos-line)] bg-[var(--acos-bg)]">
      <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">Group matrix · elements × GTINs</summary>
      <div className="overflow-x-auto px-2 pb-2">
        <table aria-label="Group matrix" className="w-full min-w-max text-left text-xs">
          <thead>
            <tr>
              <th className="px-2 py-1">Element</th>
              {products.map((p) => (
                <th key={p.gtin} className={`px-2 py-1 font-semibold ${p.gtin === activeGtin ? 'text-[var(--acos-deep)] ' : ''}`}>
                  {[p.variant, p.function, p.size].filter(Boolean).join(' · ')}
                  <span className="block font-mono text-[10px] font-normal text-[var(--acos-muted)]">{p.gtin}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ELEMENT_KEYS.map((k) => {
              const inScope = requiredKeys.includes(k)
              const texts = products.map((p) => itemOf(p.gtin).content?.[k].text ?? '')
              return (
                <tr key={k} className={`border-t border-[var(--acos-line-soft)] align-top  ${inScope ? '' : 'opacity-50'}`}>
                  <th scope="row" className="whitespace-nowrap px-2 py-1 font-medium">{ELEMENT_LABELS[k]}</th>
                  {products.map((p, i) => {
                    const it = itemOf(p.gtin)
                    const t = texts[i]
                    const same = t.trim() ? texts.filter((x, j) => j !== i && key(x) === key(t)).length : 0
                    const bad = it.content && inScope && hasFail(checksFor(k, t, parsedFor(p.gtin), it.exceptions))
                    return (
                      <td key={p.gtin} className={`px-1 py-0.5 ${p.gtin === activeGtin ? 'bg-[var(--acos-lilac)]/40' : ''}`}>
                        <button
                          onClick={() => d({ type: 'setActive', gtin: p.gtin })}
                          aria-label={`Open ${p.gtin}, ${ELEMENT_LABELS[k]}`}
                          className="block w-44 px-1 py-0.5 text-left hover:bg-[var(--acos-tbd-bg)] "
                        >
                          {!it.content ? (
                            <span className="text-[var(--acos-muted)]">–</span>
                          ) : (
                            <>
                              <span className={bad ? 'text-[var(--acos-pink)]' : 'text-[var(--acos-deep)]'} aria-label={bad ? 'failing' : 'passing'}>{!t.trim() ? '○' : bad ? '✕' : '✓'}</span>{' '}
                              <span>{t.trim() ? snip(t) : <i className="text-[var(--acos-muted)]">empty</i>}</span>
                              {same > 0 && <span className="block text-[10px] text-[var(--acos-muted)]">same text as {same} other{same > 1 ? 's' : ''}</span>}
                              {it.overrides.includes(k) && <span className="block text-[10px] font-semibold text-[var(--acos-deep)] ">✎ own text (overridden)</span>}
                            </>
                          )}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </details>
  )
}
