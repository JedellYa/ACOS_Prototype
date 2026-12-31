/**
 * Live retrieval boundary for external enrichment (dev / preview server only).
 *
 * This is the ONLY place in the prototype that talks to the outside world, and the only place the
 * API credential exists. The browser never sees the key.
 *
 * What may cross this boundary is enforced here, not merely promised: a request body carries a
 * single short search phrase, and anything longer or multi-line is refused. Confidential uploads —
 * product information, approved claims, brand guidelines, generated copy — cannot be smuggled out
 * through it, because they would not fit the shape it accepts. The phrase that was sent is echoed
 * back so the UI can show the reviewer exactly what left the machine.
 *
 *   POST /enrich/search   { source, query }  (header X-ACOS-Enrich: 1, same origin)
 *     -> { live, sent, retrievedAt, pages: [{url, title, text}], note }
 *
 * No credential is not an error: it answers 200 with live:false and a note, so the UI can say so
 * plainly instead of inventing results.
 *
 * Credential: ANTHROPIC_API_KEY, from the environment or a .env file beside the project (.env is
 * gitignored). Get one with `ant auth login` or from the Claude Console.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { loadEnv } from 'vite'

/** A search phrase, not a document: public product identity is short and fits on one line. */
const MAX_QUERY = 200
const MODEL = 'claude-opus-5-6'

export interface EnrichPage {
  url: string
  title: string
  text: string
}
export interface EnrichReply {
  live: boolean
  sent: string
  retrievedAt: number
  pages: EnrichPage[]
  note: string
}

const send = (res: ServerResponse, code: number, body: unknown) => {
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

const readBody = (req: IncomingMessage) =>
  new Promise<string>((resolve, reject) => {
    let raw = ''
    req.on('data', (c: Buffer) => {
      raw += c
      if (raw.length > 4096) {
        req.destroy()
        reject(new Error('Request body too large'))
      }
    })
    req.on('end', () => resolve(raw))
    req.on('error', reject)
  })

/**
 * Ask for public listings. The prompt carries the search phrase and nothing else — no brand
 * guidelines, no claims, no generated copy. The model is used as a retrieval service: it searches,
 * and reports what the pages say. All comparison against the brand's own material happens locally.
 */
const PROMPT = (query: string) => `Search the public web for: ${query}

Then list the product listing pages you found. For each one give the exact page URL, the product title as written on the page, and a short verbatim extract of its description or feature text.

Reply with ONLY a JSON array, no other text:
[{"url": "...", "title": "...", "text": "..."}]

Quote the pages verbatim. Do not write marketing copy of your own, do not summarise in your own words, and do not include a page you did not actually retrieve.`

/** Pull the real search results out of the response: these are structured, not model-written. */
function searchResults(content: unknown[]): EnrichPage[] {
  const out: EnrichPage[] = []
  for (const block of content) {
    const b = block as { type?: string; content?: unknown }
    if (b.type !== 'web_search_tool_result') continue
    // success -> a list of results; failure -> a single error object (branch before indexing)
    if (!Array.isArray(b.content)) continue
    for (const hit of b.content) {
      const h = hit as { type?: string; url?: string; title?: string }
      if (h.type === 'web_search_result' && typeof h.url === 'string') {
        out.push({ url: h.url, title: typeof h.title === 'string' ? h.title : '', text: '' })
      }
    }
  }
  return out
}

/** Any error the search tool itself reported, so the UI can say why nothing came back. */
function searchError(content: unknown[]): string {
  for (const block of content) {
    const b = block as { type?: string; content?: unknown }
    if (b.type !== 'web_search_tool_result' || Array.isArray(b.content)) continue
    const e = b.content as { error_code?: string } | undefined
    if (e?.error_code) return `Search tool error: ${e.error_code}`
  }
  return ''
}

/** The model's verbatim extracts, used only to fill in page text the search blocks do not carry. */
function extracts(content: unknown[]): EnrichPage[] {
  const text = content
    .filter((b) => (b as { type?: string }).type === 'text')
    .map((b) => (b as { text?: string }).text ?? '')
    .join('\n')
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start < 0 || end <= start) return []
  try {
    const parsed: unknown = JSON.parse(text.slice(start, end + 1))
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((r) => r as { url?: unknown; title?: unknown; text?: unknown })
      .filter((r) => typeof r.url === 'string')
      .map((r) => ({
        url: String(r.url),
        title: typeof r.title === 'string' ? r.title : '',
        text: typeof r.text === 'string' ? r.text : '',
      }))
  } catch {
    return []
  }
}

/** Search results are the spine; the model's extracts only add text to a URL already retrieved. */
function merge(results: EnrichPage[], extra: EnrichPage[]): EnrichPage[] {
  const key = (u: string) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/[/?#].*$/, '')
  const byUrl = new Map(extra.map((e) => [key(e.url), e]))
  const merged = results.map((r) => {
    const e = byUrl.get(key(r.url))
    return e ? { url: r.url, title: r.title || e.title, text: e.text } : r
  })
  // a page the model quoted but that no search block listed is not evidence we can stand behind
  return merged.filter((p) => p.title.trim() || p.text.trim())
}

export function enrichPlugin(projectDir: string): Plugin {
  let apiKey = ''
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = (req.url ?? '').split('?')[0]
    if (url !== '/enrich/search') return next()
    if (req.method !== 'POST') return send(res, 405, { error: 'POST only' })

    const origin = req.headers.origin
    if (req.headers['x-acos-enrich'] !== '1' || (origin && new URL(origin).host !== req.headers.host)) {
      return send(res, 403, { error: 'Retrieval refused' })
    }

    const reply = (r: Partial<EnrichReply> & { sent: string }): void =>
      send(res, 200, { live: false, retrievedAt: Date.now(), pages: [], note: '', ...r } satisfies EnrichReply)

    let query = ''
    try {
      const body = JSON.parse(await readBody(req)) as { query?: unknown }
      query = typeof body.query === 'string' ? body.query.trim() : ''
    } catch {
      return send(res, 400, { error: 'Could not read the request' })
    }

    // The boundary rule, enforced: a short single-line search phrase, never a document.
    if (!query) return reply({ sent: '', note: 'No search phrase was given.' })
    if (query.length > MAX_QUERY || /[\r\n]/.test(query)) {
      return send(res, 400, {
        error: `Refused: a search phrase must be one line of at most ${MAX_QUERY} characters. Only a product's public identity may be sent — never product information, claims, brand guidelines or generated copy.`,
      })
    }

    if (!apiKey) {
      return reply({
        sent: query,
        note: 'Live retrieval is switched off: no ANTHROPIC_API_KEY is configured on this machine. Add one to a .env file beside the project and restart the dev server.',
      })
    }

    try {
      const { default: Anthropic } = await import('@anthropic-ai/sdk')
      const client = new Anthropic({ apiKey })
      const r = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 8000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low' },
        tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 5 }],
        messages: [{ role: 'user', content: PROMPT(query) }],
      })

      if (r.stop_reason === 'refusal') {
        return reply({ sent: query, note: `The model declined this search (${r.stop_details?.category ?? 'refusal'}).` })
      }
      const content = r.content as unknown[]
      const pages = merge(searchResults(content), extracts(content))
      const toolError = searchError(content)
      return reply({
        live: true,
        sent: query,
        pages,
        note: pages.length
          ? ''
          : toolError || 'The search ran but returned no usable public pages for this phrase.',
      })
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'unknown error'
      return reply({ sent: query, note: `Live retrieval failed: ${msg}` })
    }
  }

  const use = (s: { middlewares: { use: (h: typeof handler) => void } }) => void s.middlewares.use(handler)
  return {
    name: 'acos-enrichment-retrieval',
    configResolved(cfg) {
      // .env beside the project; '' prefix so ANTHROPIC_API_KEY is read, not just VITE_ vars
      apiKey = (loadEnv(cfg.mode, projectDir, '').ANTHROPIC_API_KEY ?? process.env.ANTHROPIC_API_KEY ?? '').trim()
    },
    configureServer: use,
    configurePreviewServer: use,
  }
}
