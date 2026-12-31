/**
 * Seam for live external retrieval. The browser never holds a credential: it posts a short public
 * search phrase to the dev server's /enrich/search boundary (see enrichPlugin.ts), which owns the
 * key and does the search.
 *
 * Everything this file sends is built by `publicQuery` below from the product's PUBLIC identity
 * only — brand, name, variant, size, category, retailer. Uploaded product information, approved
 * claims, brand guidelines and generated copy are never read here, so they cannot be transmitted.
 */
import type { EnrichSource, Retrieval } from '../domain/enrichment'
import type { ParsedSources } from '../domain/w2'
import type { ProductRow } from '../domain/w2'

/** Retailer sites competitor listings are searched on. */
const RETAILER_SITE: Record<string, string> = {
  amazon: 'amazon.com',
  walmart: 'walmart.com',
  target: 'target.com',
}

export interface QueryInput {
  source: EnrichSource
  brand: string
  row: ProductRow | undefined
  src: ParsedSources
  retailerId: string | null
}

const factValue = (src: ParsedSources, re: RegExp) => src.facts.find((f) => re.test(f.label))?.value?.trim() ?? ''

/**
 * The public identity of the product, as a shelf shopper would describe it. This is the whole of
 * what leaves the machine — deliberately built from a handful of named public attributes rather
 * than from the uploaded sources, so there is nothing confidential it could pick up.
 */
export function publicQuery({ source, brand, row, src, retailerId }: QueryInput): string {
  const type = factValue(src, /type|^function$/i) || row?.function || ''
  const words = (s: string) => s.split(/\s+/).filter(Boolean)

  if (source === 'competitor') {
    const site = retailerId ? RETAILER_SITE[retailerId] : ''
    // the category, not this product: we are looking for who else sells into it
    const category = [type || row?.function, row?.variant].filter(Boolean).join(' ') || brand
    return [site ? `site:${site}` : '', category].filter(Boolean).join(' ').slice(0, 200).trim()
  }

  // Google enrichment: this exact product, by its public name
  const name = src.productName && src.productName !== 'Unnamed product' ? src.productName : row?.name || ''
  const parts = [brand, ...words(name).filter((w) => w.toLowerCase() !== brand.toLowerCase()), row?.variant ?? '', row?.size ?? '']
  return [...new Set(parts.filter(Boolean))].join(' ').slice(0, 200).trim()
}

export interface RetrievalAdapter {
  retrieve(input: { source: EnrichSource; query: string }): Promise<Retrieval>
}

/** Calls the dev server's retrieval boundary. Never throws: a failure comes back as live:false. */
export const liveRetrieval: RetrievalAdapter = {
  async retrieve({ source, query }) {
    const fail = (note: string): Retrieval => ({ source, sent: query, retrievedAt: Date.now(), live: false, pages: [], note })
    if (!query.trim()) return fail('No public product identity to search on yet. Load the product information first.')
    try {
      const res = await fetch('/enrich/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-ACOS-Enrich': '1' },
        body: JSON.stringify({ source, query }),
      })
      const body = (await res.json()) as { live?: boolean; sent?: string; retrievedAt?: number; pages?: Retrieval['pages']; note?: string; error?: string }
      if (!res.ok) return fail(body.error ?? `Retrieval refused (${res.status}).`)
      return {
        source,
        sent: body.sent ?? query,
        retrievedAt: body.retrievedAt ?? Date.now(),
        live: body.live === true,
        pages: Array.isArray(body.pages) ? body.pages : [],
        note: body.note ?? '',
      }
    } catch (e) {
      return fail(`Could not reach the retrieval service: ${e instanceof Error ? e.message : 'unknown error'}. It runs in the Vite dev or preview server only.`)
    }
  },
}
