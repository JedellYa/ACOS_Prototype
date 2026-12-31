/**
 * Step 03 · External enrichment.
 *
 * Two independent toggles, both off by default. Each retrieves public pages live and then compares
 * them against the baseline content locally; the reviewer accepts or rejects each recommendation
 * one at a time, and only accepted ones reach the generator.
 *
 * The panel is deliberately explicit about the boundary: it shows the exact phrase that left the
 * machine, the URL and timestamp behind every recommendation, and says plainly when retrieval did
 * not run. It never shows an invented result in place of a missing one.
 */
import { MockTag } from '../components/MockTag'
import { SOURCE_LABELS, type EnrichSource, type Recommendation } from '../domain/enrichment'
import { useW2, type EnrichState } from './store'
import { outlineBtn, primaryBtn } from './ui'

const when = (ts: number) => new Date(ts).toLocaleString()

const BLURB: Record<EnrichSource, string> = {
  google:
    'Searches the public web for this product by its public name, reads what credible public pages say about it, and compares that with the baseline content.',
  competitor:
    'Searches the selected retailer for other products in this category, reads their public listings, and finds wording they use that the baseline content does not.',
}

function Card({ rec, onSet }: { rec: Recommendation; onSet: (status: 'accepted' | 'rejected' | 'pending') => void }) {
  const accepted = rec.status === 'accepted'
  const rejected = rec.status === 'rejected'
  return (
    <li
      className={`rounded-lg border p-2.5 text-sm ${
        rec.blocked
          ? 'border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40'
          : accepted
            ? 'border-emerald-400 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/40'
            : rejected
              ? 'border-slate-200 bg-slate-50 opacity-60 dark:border-slate-700 dark:bg-slate-900'
              : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{rec.term}</span>
        <span className="flex items-center gap-1.5">
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            seen in {rec.seenIn}/{rec.seenOf}
          </span>
          {rec.supported ? (
            <MockTag kind="works">Backed by your sources</MockTag>
          ) : (
            <MockTag kind="placeholder">Keywords only</MockTag>
          )}
        </span>
      </div>

      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{rec.rationale}</p>

      <blockquote className="mt-1.5 border-l-2 border-slate-300 pl-2 text-xs italic text-slate-600 dark:border-slate-600 dark:text-slate-300">
        “{rec.evidence}”
      </blockquote>
      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
        <a href={rec.evidenceUrl} target="_blank" rel="noreferrer noopener" className="underline break-all">
          {rec.evidenceTitle || rec.evidenceUrl}
        </a>{' '}
        · retrieved {when(rec.retrievedAt)}
      </p>

      {rec.blocked ? (
        <p className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          Refused by your own sources: {rec.blocked}. It cannot be accepted.
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button className={accepted ? primaryBtn : outlineBtn} aria-pressed={accepted} onClick={() => onSet(accepted ? 'pending' : 'accepted')}>
            {accepted ? '✓ Accepted' : 'Accept'}
          </button>
          <button className={outlineBtn} aria-pressed={rejected} onClick={() => onSet(rejected ? 'pending' : 'rejected')}>
            {rejected ? '✕ Rejected' : 'Reject'}
          </button>
          {!rec.supported && !rejected && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Goes in the keywords field only — nothing in your sources backs it as a product fact.</span>
          )}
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
    <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex cursor-pointer items-center gap-2 font-semibold">
          <input
            type="checkbox"
            checked={on}
            onChange={(e) => d({ type: 'toggleEnrich', source, on: e.target.checked })}
            aria-label={`${SOURCE_LABELS[source]} on or off`}
          />
          {SOURCE_LABELS[source]}
        </label>
        {es && (es.retrieval.live ? <MockTag kind="live">Live · {es.retrieval.pages.length} page(s)</MockTag> : <MockTag kind="not-implemented">Not live</MockTag>)}
      </div>
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{BLURB[source]}</p>

      {!on && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Switched off. The baseline content is written from your approved sources alone.</p>}

      {on && (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button className={outlineBtn} disabled={busy || !activeGtin} onClick={() => void retrieve(source)}>
              {busy ? 'Retrieving…' : es ? 'Retrieve again' : 'Retrieve now'}
            </button>
            {busy && <span role="status" className="h-1.5 w-28 animate-pulse rounded bg-teal-500" />}
            {recs.length > 0 && (
              <>
                <button className={outlineBtn} onClick={() => d({ type: 'setAllRecs', gtin: activeGtin, source, status: 'accepted' })}>Accept all</button>
                <button className={outlineBtn} onClick={() => d({ type: 'setAllRecs', gtin: activeGtin, source, status: 'rejected' })}>Reject all</button>
                <span className="text-xs text-slate-500 dark:text-slate-400">{accepted} accepted · {pending} still to review</span>
              </>
            )}
          </div>

          {es && (
            <details className="mt-2 rounded border border-slate-200 bg-slate-50 p-2 text-xs dark:border-slate-700 dark:bg-slate-950">
              <summary className="cursor-pointer font-medium">What left this machine</summary>
              <p className="mt-1">
                Sent at {when(es.retrieval.retrievedAt)}, in full:
                <code className="ml-1 rounded bg-white px-1 py-0.5 font-mono dark:bg-slate-900">{es.retrieval.sent || '(nothing)'}</code>
              </p>
              <p className="mt-1 text-slate-500 dark:text-slate-400">
                Your product information, approved claims, brand guidelines and generated copy stayed here. They were used only as the local filter the retrieved
                text was measured against.
              </p>
            </details>
          )}

          {es?.retrieval.note && (
            <p role="status" className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
              {es.retrieval.note}
            </p>
          )}

          {es && es.retrieval.live && recs.length === 0 && !es.retrieval.note && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Nothing to recommend: the public pages retrieved said nothing the baseline content does not already cover.
            </p>
          )}

          {recs.length > 0 && <ul className="mt-2 space-y-2">{recs.map((r) => <Card key={r.id} rec={r} onSet={(status) => d({ type: 'recStatus', gtin: activeGtin, source, id: r.id, status })} />)}</ul>}
        </>
      )}
    </div>
  )
}

export function EnrichmentPanel() {
  const { s, item, acceptedFor, activeGtin, regenerateEnriched, generating } = useW2()
  const anyOn = s.enrich.google || s.enrich.competitor
  const accepted = acceptedFor(activeGtin)
  const hasBaseline = !!item.baselinePackage

  return (
    <section aria-label="External enrichment" className="space-y-2 rounded-lg border border-teal-300 bg-teal-50/40 p-3 dark:border-teal-800 dark:bg-teal-950/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">External enrichment</h3>
        <MockTag kind="live">Retrieval is live when a credential is configured</MockTag>
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-300">
        Both sources are off by default. Only this product's <b>public identity</b> is ever sent out; the comparison against your uploaded sources runs on this
        machine. Accepted recommendations are screened against your avoid-terms, approved claims and retailer rules before they can reach the copy.
      </p>

      {!hasBaseline && anyOn && (
        <p role="status" className="rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
          Generate the baseline content first — recommendations are found by comparing retrieved pages against it.
        </p>
      )}

      <div className="grid gap-2 lg:grid-cols-2">
        <SourceBlock source="google" />
        <SourceBlock source="competitor" />
      </div>

      {accepted.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
          <button className={primaryBtn} disabled={generating || item.locked} onClick={() => void regenerateEnriched()}>
            {generating ? 'Rewriting…' : `Regenerate with ${accepted.length} accepted recommendation(s)`}
          </button>
          <span className="text-xs text-slate-600 dark:text-slate-300">
            The baseline package is kept, so the two can be compared. Your approved sources still govern the result.
          </span>
        </div>
      )}
    </section>
  )
}
