/**
 * Step 03 · External enrichment.
 *
 * Two independent toggles, both off by default. While off, each is a single line; switched on, it
 * offers a live retrieval whose recommendations are read off the result locally. Retrieval does not
 * need the baseline: pages fetched first are re-checked against the baseline once it is generated.
 *
 * The panel shows the exact phrase that left the machine, the URL and timestamp behind every
 * recommendation, and says plainly when retrieval did not run. It never shows an invented result.
 */
import { MockTag } from '../components/MockTag'
import { SOURCE_LABELS, type EnrichSource, type Recommendation } from '../domain/enrichment'
import { useW2, type EnrichState } from './store'
import { outlineBtn, primaryBtn } from './ui'

const when = (ts: number) => new Date(ts).toLocaleString()
const smallBtn = 'rounded border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:hover:bg-slate-800'

const BLURB: Record<EnrichSource, string> = {
  google: 'Live search on this product\u2019s public name; finds what public pages say that your copy does not.',
  competitor: 'Live search of the retailer for this category; finds wording competing listings use that your copy does not.',
}

function Card({ rec, onSet }: { rec: Recommendation; onSet: (status: 'accepted' | 'rejected' | 'pending') => void }) {
  const accepted = rec.status === 'accepted'
  const rejected = rec.status === 'rejected'
  return (
    <li
      className={`rounded border p-2 text-xs ${
        rec.blocked
          ? 'border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40'
          : accepted
            ? 'border-emerald-400 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/40'
            : rejected
              ? 'border-slate-200 opacity-50 dark:border-slate-700'
              : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-sm font-semibold">{rec.term}</span>
        <span className="flex items-center gap-1">
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            seen in {rec.seenIn}/{rec.seenOf}
          </span>
          {rec.supported ? <MockTag kind="works">Backed by your sources</MockTag> : <MockTag kind="placeholder">Keywords only</MockTag>}
        </span>
      </div>
      <p className="mt-1 italic text-slate-600 dark:text-slate-300">“{rec.evidence}”</p>
      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
        <a href={rec.evidenceUrl} target="_blank" rel="noreferrer noopener" className="break-all underline">
          {rec.evidenceTitle || rec.evidenceUrl}
        </a>{' '}
        · {when(rec.retrievedAt)}
      </p>
      <details className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
        <summary className="cursor-pointer">Why</summary>
        {rec.rationale}
      </details>
      {rec.blocked ? (
        <p className="mt-1 font-medium text-rose-700 dark:text-rose-300">Refused by your own sources: {rec.blocked}. Cannot be accepted.</p>
      ) : (
        <div className="mt-1.5 flex gap-1.5">
          <button className={accepted ? `${smallBtn} border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-700` : smallBtn} aria-pressed={accepted} onClick={() => onSet(accepted ? 'pending' : 'accepted')}>
            {accepted ? '✓ Accepted' : 'Accept'}
          </button>
          <button className={smallBtn} aria-pressed={rejected} onClick={() => onSet(rejected ? 'pending' : 'rejected')}>
            {rejected ? '✕ Rejected' : 'Reject'}
          </button>
        </div>
      )}
    </li>
  )
}

function SourceBlock({ source }: { source: EnrichSource }) {
  const { s, d, item, activeGtin, retrieving, retrieve } = useW2()
  const on = s.enrich[source]
  const es: EnrichState | undefined = item.enrichment[source]
  const busy = retrieving === source
  const recs = es?.recs ?? []
  const accepted = recs.filter((r) => r.status === 'accepted').length
  const pending = recs.filter((r) => r.status === 'pending' && !r.blocked).length

  return (
    <div className={`rounded-lg border p-2 ${on ? 'border-teal-300 bg-white dark:border-teal-800 dark:bg-slate-900' : 'border-slate-200 dark:border-slate-700'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={on} onChange={(e) => d({ type: 'toggleEnrich', source, on: e.target.checked })} aria-label={`${SOURCE_LABELS[source]} on or off`} />
          {SOURCE_LABELS[source]}
        </label>
        {on && es && (es.retrieval.live ? <MockTag kind="live">Live · {es.retrieval.pages.length} page(s)</MockTag> : <MockTag kind="not-implemented">Not live</MockTag>)}
      </div>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{BLURB[source]}</p>

      {on && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button className={smallBtn} disabled={busy || !activeGtin} onClick={() => void retrieve(source)}>
              {busy ? 'Retrieving…' : es ? 'Retrieve again' : 'Retrieve now'}
            </button>
            {busy && <span role="status" className="h-1.5 w-20 animate-pulse rounded bg-teal-500" />}
            {recs.length > 0 && (
              <>
                <button className={smallBtn} onClick={() => d({ type: 'setAllRecs', gtin: activeGtin, source, status: 'accepted' })}>Accept all</button>
                <button className={smallBtn} onClick={() => d({ type: 'setAllRecs', gtin: activeGtin, source, status: 'rejected' })}>Reject all</button>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">{accepted} accepted · {pending} to review</span>
              </>
            )}
          </div>

          {es && (
            <details className="text-[11px] text-slate-600 dark:text-slate-300">
              <summary className="cursor-pointer">What left this machine</summary>
              <code className="rounded bg-slate-100 px-1 font-mono dark:bg-slate-800">{es.retrieval.sent || '(nothing)'}</code> — sent {when(es.retrieval.retrievedAt)}. Nothing else: your
              product information, claims, brand guidelines and copy stayed here and were only used to filter the result.
            </details>
          )}

          {es?.retrieval.note && (
            <p role="status" className="rounded border border-amber-300 bg-amber-50 p-1.5 text-[11px] text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
              {es.retrieval.note}
            </p>
          )}
          {es && es.retrieval.live && !recs.length && !es.retrieval.note && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Nothing to recommend: the pages retrieved say nothing your copy does not already cover.</p>
          )}

          {recs.length > 0 && (
            <ul className="max-h-[28rem] space-y-1.5 overflow-y-auto pr-1">
              {recs.map((r) => <Card key={r.id} rec={r} onSet={(status) => d({ type: 'recStatus', gtin: activeGtin, source, id: r.id, status })} />)}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

export function EnrichmentPanel() {
  const { s, item, acceptedFor, activeGtin, regenerateEnriched, generating } = useW2()
  const anyOn = s.enrich.google || s.enrich.competitor
  const accepted = acceptedFor(activeGtin)
  const hasBaseline = !!item.baselinePackage
  const retrievedEarly = Object.values(item.enrichment).some(Boolean) && !hasBaseline

  return (
    <section aria-label="External enrichment" className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h3 className="text-sm font-semibold">External enrichment</h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">Off by default. Only the product{'\u2019'}s public identity is sent out; the comparison runs here.</span>
      </div>

      <div className="grid gap-2 lg:grid-cols-2">
        <SourceBlock source="google" />
        <SourceBlock source="competitor" />
      </div>

      {anyOn && retrievedEarly && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          No baseline yet, so these are checked against your sources only. When you generate the baseline, the same pages are re-checked against it here, without searching again.
        </p>
      )}

      {accepted.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <button className={hasBaseline ? primaryBtn : outlineBtn} disabled={generating || item.locked || !hasBaseline} onClick={() => void regenerateEnriched()}>
            {generating ? 'Rewriting…' : `Regenerate with ${accepted.length} accepted recommendation(s)`}
          </button>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {hasBaseline ? 'The baseline is kept so the two can be compared. Your approved sources still govern the result.' : 'Generate the baseline first, so there is something to compare the enriched version with.'}
          </span>
        </div>
      )}
    </section>
  )
}
