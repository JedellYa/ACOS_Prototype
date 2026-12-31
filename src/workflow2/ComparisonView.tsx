/**
 * Step 03 · Baseline against enriched.
 *
 * Shows, element by element, what the approved sources alone produced and what changed once the
 * accepted recommendations were added — with the source and rationale behind each change, and
 * which enrichment capability it came from.
 *
 * Attribution is not guessed: the generator records the recommendation id it used in the element's
 * sourceRefs, so a change is attributed to Google or to competitor intelligence only where that
 * recommendation actually went into the wording.
 */
import { DiffText } from '../components/DiffView'
import { MockTag } from '../components/MockTag'
import { ELEMENT_KEYS, ELEMENT_LABELS, type ElementKey } from '../domain/types'
import { SOURCE_LABELS, type EnrichSource, type Recommendation } from '../domain/enrichment'
import { useW2 } from './store'

const SOURCE_STYLE: Record<EnrichSource, string> = {
  google: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  competitor: 'bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200',
}

export function ComparisonView() {
  const { item } = useW2()
  const base = item.baselinePackage
  const now = item.content
  if (!base || !now) return null

  // every recommendation this GTIN has seen, by id, so a ref in the copy can be named
  const byId = new Map<string, Recommendation>()
  for (const es of Object.values(item.enrichment)) for (const r of es?.recs ?? []) byId.set(r.id, r)

  const rows = ELEMENT_KEYS.map((k: ElementKey) => {
    const a = base[k].text
    const b = now[k].text
    const used = now[k].sourceRefs.map((ref) => byId.get(ref)).filter((r): r is Recommendation => !!r)
    return { k, a, b, used, changed: a !== b }
  })
  const changed = rows.filter((r) => r.changed)
  const enrichedRows = rows.filter((r) => r.used.length > 0)

  if (!changed.length) {
    return (
      <section aria-label="Baseline against enriched" className="rounded-lg border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900">
        <h3 className="font-semibold">Baseline against enriched</h3>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
          Nothing changed. The accepted recommendations either did not fit the retailer's limits and rules, or said nothing the baseline did not already say — the
          generator keeps the wording that passes, so it kept the baseline.
        </p>
      </section>
    )
  }

  const counts = (src: EnrichSource) => new Set(enrichedRows.flatMap((r) => r.used.filter((u) => u.source === src).map((u) => u.id))).size

  return (
    <section aria-label="Baseline against enriched" className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Baseline against enriched</h3>
        <span className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
          <span className={`rounded px-1.5 py-0.5 ${SOURCE_STYLE.google}`}>{counts('google')} from {SOURCE_LABELS.google}</span>
          <span className={`rounded px-1.5 py-0.5 ${SOURCE_STYLE.competitor}`}>{counts('competitor')} from {SOURCE_LABELS.competitor}</span>
        </span>
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-300">
        {changed.length} of {rows.length} element(s) changed. <mark className="diff-add">Added</mark> and <span className="diff-del">removed</span> wording is marked.
        The baseline was written from your approved sources alone.
      </p>

      <ul className="space-y-2">
        {changed.map(({ k, a, b, used }) => (
          <li key={k} className="rounded border border-slate-200 p-2 dark:border-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold">{ELEMENT_LABELS[k]}</span>
              <span className="flex flex-wrap items-center gap-1">
                {!a.trim() && <MockTag kind="works">Added</MockTag>}
                {!b.trim() && <MockTag kind="not-implemented">Removed</MockTag>}
                {[...new Set(used.map((u) => u.source))].map((src) => (
                  <span key={src} className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${SOURCE_STYLE[src]}`}>{SOURCE_LABELS[src]}</span>
                ))}
              </span>
            </div>

            <div className="mt-1.5 grid gap-2 lg:grid-cols-2">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Baseline · approved sources only</p>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600 dark:text-slate-300">{a || <i>empty</i>}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Enriched · changes marked</p>
                {b ? <DiffText a={a} b={b} /> : <p className="text-sm italic text-slate-500">empty</p>}
              </div>
            </div>

            {used.length > 0 ? (
              <ul className="mt-1.5 space-y-1 border-t border-slate-200 pt-1.5 dark:border-slate-700">
                {used.map((u) => (
                  <li key={u.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                    <b>“{u.term}”</b> — {u.rationale}{' '}
                    <a href={u.evidenceUrl} target="_blank" rel="noreferrer noopener" className="underline break-all">
                      {u.evidenceTitle || u.evidenceUrl}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 border-t border-slate-200 pt-1.5 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Changed as a knock-on effect of the rewrite, not from an accepted recommendation.
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
