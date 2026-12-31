/**
 * External enrichment: retrieval is remote, analysis is local.
 *
 * Only a product's PUBLIC identity (brand, name, variant, size, GTIN, retailer) is ever sent out to
 * retrieve public pages. Everything in this file then runs on this machine: the uploaded product
 * information, approved claims and brand guidelines are the filter the retrieved text is measured
 * against, and they never leave. Nothing here invents a term — every recommendation points at a
 * verbatim snippet from a named public URL, and carries the count of retrieved pages that used it.
 *
 * Deliberately NOT produced here: search volumes, keyword rankings and performance metrics. No
 * public search result exposes them, so reporting them would be fabrication. "Observed usage" (this
 * phrase appeared on N of the M pages retrieved) is the honest measure and the only one used.
 */
import { contentWords, STOP, words } from './textRules'
import { unusableReason, type ParsedSources } from './w2'
import type { ElementKey } from './types'

export type EnrichSource = 'google' | 'competitor'

export const SOURCE_LABELS: Record<EnrichSource, string> = {
  google: 'Google enrichment',
  competitor: 'Competitor keywords',
}

/** One public page a search returned. `text` is the snippet the search provider gave, verbatim. */
export interface RetrievedPage {
  url: string
  title: string
  text: string
}

/** The outcome of one retrieval attempt. `live` is true only when a real search actually ran. */
export interface Retrieval {
  source: EnrichSource
  /** exactly what left this machine, kept so the UI can show it for audit */
  sent: string
  retrievedAt: number
  live: boolean
  pages: RetrievedPage[]
  /** why it is not live, or why it failed */
  note: string
}

export type RecStatus = 'pending' | 'accepted' | 'rejected'

export interface Recommendation {
  id: string
  source: EnrichSource
  /** the phrase being recommended */
  term: string
  /** verbatim sentence from the public page that evidences it */
  evidence: string
  evidenceUrl: string
  evidenceTitle: string
  retrievedAt: number
  /** retrieved pages that used this phrase, out of how many were retrieved */
  seenIn: number
  seenOf: number
  /** built locally from the comparison; never model-written */
  rationale: string
  /** non-empty when the local governance screen refuses it; it can then never be accepted */
  blocked: string
  /**
   * True when the brand's own product information or approved claims already back this phrase.
   *
   * This is the line between a discovery term and a statement about the product. A competitor may
   * say "fragrance free"; that it passed the avoid-term and claim screens does not make it true of
   * ours. So an unsupported term is allowed into the keywords field — where it is a search term —
   * and never into the title, bullets or description, where it would read as a product fact.
   */
  supported: boolean
  status: RecStatus
}

/** An accepted recommendation as the generator consumes it. */
export interface AcceptedTerm {
  id: string
  source: EnrichSource
  term: string
  /** false -> keywords only; see Recommendation.supported */
  supported: boolean
}

const MAX_PER_SOURCE = 12
const MAX_GRAM = 3

const normalise = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

/**
 * Content n-grams of a text: 1–3 words, never starting or ending on a stop word, and never
 * spanning a clause boundary — a phrase that runs across a full stop or a comma is an artefact of
 * two sentences meeting, not something the page actually says.
 */
function grams(text: string): Set<string> {
  const out = new Set<string>()
  for (const clause of text.split(/[.,;:!?()[\]|/\u2013\u2014]+/)) {
    const w = words(clause)
    for (let n = 1; n <= MAX_GRAM; n++) {
      for (let i = 0; i + n <= w.length; i++) {
        const slice = w.slice(i, i + n)
        const first = slice[0]
        const last = slice[n - 1]
        if (first.length <= 2 || STOP.has(first)) continue
        if (last.length <= 2 || STOP.has(last)) continue
        if (slice.some((x) => /^\d+$/.test(x))) continue
        out.add(slice.join(' '))
      }
    }
  }
  return out
}

/** The sentence of `text` that contains `term`, for evidence. Falls back to a window around it. */
function sentenceWith(text: string, term: string): string {
  const sentences = text.split(/(?<=[.!?])\s+/)
  const hit = sentences.find((s) => normalise(s).includes(term))
  if (hit && hit.trim().length <= 300) return hit.trim()
  const i = normalise(text).indexOf(term)
  if (i < 0) return text.slice(0, 160).trim()
  const from = Math.max(0, i - 70)
  return `${from > 0 ? '…' : ''}${text.slice(from, i + term.length + 70).trim()}…`
}

export interface AnalyseInput {
  source: EnrichSource
  retrieval: Retrieval
  /** the uploaded sources for this GTIN — the local filter; never transmitted */
  src: ParsedSources
  /** the baseline generated content, element by element */
  baseline: Partial<Record<ElementKey, string>>
}

/**
 * Compare retrieved public text against the baseline content and the approved sources, and propose
 * what is missing. Pure and local: same inputs, same output, no network.
 */
export function analyse({ source, retrieval, src, baseline }: AnalyseInput): Recommendation[] {
  const pages = retrieval.pages.filter((p) => p.text.trim() || p.title.trim())
  if (!pages.length) return []

  // What the listing already says, and what the brand's own approved sources already know about.
  const baselineText = normalise(Object.values(baseline).join(' '))
  const ownVocabulary = new Set(
    contentWords([src.productName, ...src.facts.map((f) => `${f.label} ${f.value}`), ...src.claims.filter((c) => c.approved).map((c) => c.text)].join(' ')),
  )

  // How many distinct retrieved pages use each phrase.
  const seen = new Map<string, { n: number; page: RetrievedPage }>()
  for (const page of pages) {
    for (const g of grams(`${page.title} ${page.text}`)) {
      const cur = seen.get(g)
      if (cur) cur.n++
      else seen.set(g, { n: 1, page })
    }
  }

  /** A longer phrase whose own parts are more common is the noisier version of them: drop it. */
  const subsumed = (term: string, n: number) => {
    const w = term.split(' ')
    if (w.length < 3) return false
    // only a phrase can subsume a phrase: a bare word is less informative, so "dry lips" survives
    // "lips" while "non greasy formula" still gives way to the far commoner "non greasy"
    for (let len = 2; len < w.length; len++) {
      for (let i = 0; i + len <= w.length; i++) {
        const sub = w.slice(i, i + len).join(' ')
        if (sub !== term && (seen.get(sub)?.n ?? 0) > n) return true
      }
    }
    return false
  }

  const out: Recommendation[] = []
  for (const [term, { n, page }] of seen) {
    // Already in the copy we generated: nothing to add.
    if (baselineText.includes(term)) continue
    // One page saying it once is not a market signal, whatever else is true of it.
    if (n < 2) continue
    if (subsumed(term, n)) continue
    const tw = contentWords(term)
    if (!tw.length) continue
    // Relevance: it must touch the product's own vocabulary, or be used by most of the market.
    const overlap = tw.filter((w) => ownVocabulary.has(w)).length
    const common = n / pages.length >= 0.5
    if (!overlap && !common) continue

    // The governance gate: the same screen the generator applies to its own source facts.
    // Checked against the description, the most permissive element, so a term is only blocked here
    // when it is unusable anywhere.
    const blocked = unusableReason('description', term, src)

    /**
     * Backed only when EVERY meaningful word in the phrase appears in the brand's own sources.
     * One word overlapping is not enough: "balm non greasy" shares "balm" with the product
     * information while "non greasy" is a claim nobody approved, and treating the whole phrase as
     * backed would walk exactly that unbacked wording into the copy.
     */
    const supported = tw.every((w) => ownVocabulary.has(w))

    const why: string[] = [`used by ${n} of ${pages.length} retrieved page(s)`, 'not in your baseline content']
    if (supported) why.push(`every word is backed by your own product information or approved claims (${tw.join(', ')})`)
    else if (overlap) why.push(`partly backed by your sources (${tw.filter((w) => ownVocabulary.has(w)).join(', ')}), but not in full — keywords field only`)
    else why.push('common across the category, but nothing in your sources backs it — keywords field only')

    out.push({
      id: `${source}-${term.replace(/\s+/g, '-')}`,
      source,
      term,
      evidence: sentenceWith(`${page.title}. ${page.text}`, term),
      evidenceUrl: page.url,
      evidenceTitle: page.title,
      retrievedAt: retrieval.retrievedAt,
      seenIn: n,
      seenOf: pages.length,
      rationale: `${why.join('; ')}.`,
      blocked,
      supported,
      status: 'pending',
    })
  }

  // Observed usage first, then relevance to this product, then the more specific phrase.
  return out
    .sort((a, b) => b.seenIn - a.seenIn || b.term.split(' ').length - a.term.split(' ').length || a.term.localeCompare(b.term))
    .filter((r, i, all) => all.findIndex((x) => x.term === r.term) === i)
    // drop a phrase wholly contained in a longer one that ranked above it
    .filter((r, i, all) => !all.slice(0, i).some((x) => x.term.includes(r.term)))
    .slice(0, MAX_PER_SOURCE)
}

/** Accepted, unblocked recommendations, in the order the generator should prefer them. */
export const acceptedTerms = (recs: Recommendation[]): AcceptedTerm[] =>
  recs.filter((r) => r.status === 'accepted' && !r.blocked).map((r) => ({ id: r.id, source: r.source, term: r.term, supported: r.supported }))
