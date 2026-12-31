import type { ElementKey } from '../domain/types'
import { ELEMENT_KEYS } from '../domain/types'
import { checkElement } from '../domain/rules'
import { conform, contentWords, repeatsPhrase, textViolations } from '../domain/textRules'
import { emptyContent, needsEnhancement, type ContentW2, type ParsedSources, type PieceW2, type WorkType } from '../domain/w2'
import type { AcceptedTerm } from '../domain/enrichment'

export interface W2GenerationInput {
  sources: ParsedSources
  workType: WorkType
  partialKeys: ElementKey[]
  existing: Partial<Record<ElementKey, string>>
  /** accepted external enrichment; empty for the baseline package */
  accepted?: AcceptedTerm[]
}

/** Seam for a real retailer agent / Brand Brain. The prototype ships only the template version below. */
export interface W2GenerationAdapter {
  generate(input: W2GenerationInput): Promise<ContentW2>
  /** Rewrites one element only. `current` is the whole package (other elements are read, never changed); `attempt` 1, 2, … asks for another wording. */
  regenerateElement(input: { sources: ParsedSources; key: ElementKey; current: Record<ElementKey, string>; attempt: number; currentRefs?: string[]; accepted?: AcceptedTerm[] }): Promise<PieceW2>
}

const cap = (s: string) => (s && !(s.length > 1 && s[1] === s[1].toUpperCase() && s[1] !== s[1].toLowerCase()) ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))
const fit = (s: string, max: number) => {
  if (s.length <= max) return s
  const cut = s.slice(0, max)
  const sp = cut.lastIndexOf(' ')
  return (sp > max * 0.5 ? cut.slice(0, sp) : cut).replace(/[\s,;:–-]+$/, '')
}
/** Long text is cut at a sentence end, never mid-sentence, when a sentence boundary is available. */
const fitSentences = (s: string, max: number) => {
  if (s.length <= max) return s
  const cut = s.slice(0, max)
  const dot = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.'))
  return dot > max * 0.5 ? cut.slice(0, dot + 1) : fit(s, max)
}

interface Cand {
  text: string
  refs: (string | undefined)[]
}

/**
 * Builds one element. Several candidate wordings are tried; each is repaired with the retailer's format fixes
 * (end punctuation, capital start, ...) and the first one that passes every Mandatory rule, avoid-term, approved-claim
 * and cross-element rule wins. When none passes, the closest one is kept so the failing check tells the reviewer why.
 * Source facts and claims that would break a content rule for this element are never used.
 */
function build(key: ElementKey, s: ParsedSources, built: Partial<Record<ElementKey, string>>, attempt = 0, currentRefs: string[] = [], accepted: AcceptedTerm[] = []): PieceW2 {
  const max = s.rules.limits[key].max
  const tr = s.rules.compiled?.textRules ?? []
  const cross = (s.rules.compiled?.crossRules ?? []).filter((r) => r.severity === 'fail')
  const find = (re: RegExp) => s.facts.find((f) => re.test(f.label))
  const nameF = find(/^(product )?name$/i)
  const typeF = find(/type/i)
  const sizeF = find(/^size$|^format$/i) ?? find(/size|format/i)
  const variantF = find(/^variant$/i)
  const functionF = find(/^function$/i)
  const used = new Set([nameF?.id, typeF?.id, sizeF?.id, variantF?.id, functionF?.id])
  const refsFor = (re: RegExp) => [...s.guidelines.filter((g) => re.test(g.text)).map((g) => g.id), ...s.rules.notes.filter((n) => re.test(n.text)).map((n) => n.id)]
  const ids = (x: (string | undefined)[]) => x.filter(Boolean) as string[]

  /** A source fragment may be used in this element only if it breaks no content rule, avoid-term or claim limit on its own. */
  const usable = (text: string) => {
    if (!text.trim()) return false
    if (checkElement(key, text, s.rules, s.claims, s.guidelines).some((c) => c.status === 'fail' && (c.id === 'avoid' || c.id === 'claim'))) return false
    return !textViolations(tr, key, text, 'content').length
  }
  /**
   * Accepted enrichment, split by what the brand's own sources back.
   *
   * `supported` terms are already evidenced by the product information or an approved claim, so the
   * market's wording for them may enter customer-facing copy. Everything else stays a discovery
   * term: it goes in the keywords field and never into the title, bullets or description, where a
   * reader would take it as a statement about the product. External input never overrides the
   * sources of truth — it can only re-word what they already support.
   */
  const fresh = accepted.filter((a) => usable(a.term) && !(built[key] ?? '').toLowerCase().includes(a.term.toLowerCase()))
  const enrich = key === 'keywords' ? fresh : fresh.filter((a) => a.supported)

  const facts = s.facts.filter((f) => usable(`${f.label}: ${f.value}`) && usable(f.value))
  const rest = facts.filter((f) => !used.has(f.id))
  const claims = s.claims.filter((c) => c.approved && usable(c.text))
  const name = s.productName
  // product type and variant are woven into names and sentences, so a banned word there drops them rather than reaching the copy
  const typeRaw = typeF?.value ?? functionF?.value ?? ''
  const type = usable(typeRaw) ? typeRaw : ''
  const variant = variantF && usable(variantF.value) ? variantF.value : ''
  const size = sizeF && facts.includes(sizeF) ? sizeF : undefined
  // Variant-aware name: "Sample Product A" + "Vanilla" -> "Sample Product A Vanilla"
  const vname = variant && !name.toLowerCase().includes(variant.toLowerCase()) ? `${name} ${variant}` : name
  // the product type is added only when the name does not already say it ("Knorr Bone Broth …" + "Bone broth, instant powder …" would say it twice)
  const typeWords = contentWords(type)
  const nameWords = new Set(contentWords(vname))
  const headWords = contentWords(type.split(/[,;]/)[0])
  const typeInName = !type || vname.toLowerCase().includes(type.toLowerCase()) || (headWords.length > 0 && headWords.every((w) => nameWords.has(w))) || (typeWords.length > 0 && typeWords.filter((w) => nameWords.has(w)).length / typeWords.length >= 0.5)
  const base = typeInName ? vname : `${vname} ${type}`

  let cands: Cand[] = []
  if (key === 'title') {
    const ref = [nameF?.id, variantF?.id, typeF?.id ?? functionF?.id]
    const join = (...p: (string | undefined)[]) => p.filter(Boolean).join(', ')
    cands = [
      // enriched wordings first: kept only if they still pass every rule and the length limit
      ...enrich.slice(0, 2).map((a) => ({ text: join(base, a.term, size?.value), refs: [...ref, a.id, size?.id] })),
      ...enrich.slice(0, 1).map((a) => ({ text: join(base, a.term), refs: [...ref, a.id] })),
      { text: join(base, claims[0]?.text, size?.value), refs: [...ref, size?.id, claims[0]?.id] },
      { text: join(base, size?.value), refs: [...ref, size?.id] },
      { text: join(base, claims[0]?.text), refs: [...ref, claims[0]?.id] },
      { text: base, refs: ref },
      { text: join(vname, size?.value), refs: [nameF?.id, variantF?.id, size?.id] },
      { text: vname, refs: [nameF?.id, variantF?.id] },
    ]
  } else if (key === 'highlight') {
    const c2 = claims.slice(0, 2)
    const extra = rest[0] ? `; ${rest[0].label.toLowerCase()}: ${rest[0].value.toLowerCase()}` : ''
    // phrase-only wording: nothing the title already says (a repeat of title wording is not allowed by some retailers)
    const title = (built.title ?? '').toLowerCase()
    const fresh = <T extends { id: string }>(xs: T[], text: (x: T) => string) => xs.filter((x) => !title.includes(text(x).toLowerCase()))
    const pc = fresh(claims, (c) => c.text)
    const pf = fresh(rest, (f) => f.value)
    const phrases = (n: number, f: number) => [...pc.slice(0, n).map((c) => c.text.toLowerCase()), ...pf.slice(0, f).map((x) => x.value.toLowerCase())].join(', ')
    const et = enrich.slice(0, 2)
    cands = [
      ...(et.length ? [{ text: [phrases(2, 1), ...et.map((a) => a.term)].filter(Boolean).join(', '), refs: [...pc.slice(0, 2).map((c) => c.id), pf[0]?.id, ...et.map((a) => a.id)] }] : []),
      { text: `${vname}: ${c2.map((x) => x.text.toLowerCase()).join(', ') || type.toLowerCase()}${extra}.`, refs: [nameF?.id, variantF?.id, ...c2.map((x) => x.id), rest[0]?.id] },
      { text: phrases(3, 2), refs: [...pc.slice(0, 3).map((c) => c.id), ...pf.slice(0, 2).map((x) => x.id)] },
      { text: phrases(2, 1), refs: [...pc.slice(0, 2).map((c) => c.id), pf[0]?.id] },
      { text: phrases(1, 1), refs: [pc[0]?.id, pf[0]?.id] },
      { text: phrases(0, 2), refs: pf.slice(0, 2).map((x) => x.id) },
    ].filter((c) => c.text.trim())
  } else if (key.startsWith('bullet')) {
    const n = Number(key.slice(6)) - 1
    const items: { ref: string; text: string; plain: string }[] = []
    const factItems = [...rest, ...(size ? [size] : [])].map((f) => ({ ref: f.id, text: `${f.label.toUpperCase()} – ${cap(f.value)}.`, plain: `${f.label}: ${cap(f.value)}` }))
    const claimItems = claims.map((c) => ({ ref: c.id, text: `KEY BENEFIT – ${cap(c.text)}.`, plain: cap(c.text) }))
    // The variant bullet leads, so Vanilla vs Chocolate differ in bullet 1 while sizes share it.
    if (variantF && facts.includes(variantF)) items.push({ ref: variantF.id, text: `${variantF.value.toUpperCase()} VARIANT – ${vname}${functionF ? ` ${functionF.value.toLowerCase()}` : ''}.`, plain: `${variantF.value} variant: ${vname}${functionF ? ` ${functionF.value.toLowerCase()}` : ''}` })
    for (let i = 0; i < Math.max(factItems.length, claimItems.length); i++) {
      if (claimItems[i]) items.push(claimItems[i])
      if (factItems[i]) items.push(factItems[i])
    }
    // enrichment-led bullets go last, so they fill the slots the sources left empty rather than
    // displacing a bullet built from the brand's own product information; a term another bullet
    // already makes is skipped rather than repeated in its own bullet
    const inBullet = ELEMENT_KEYS.filter((k) => k.startsWith('bullet')).map((k) => (built[k] ?? '').toLowerCase())
    for (const a of enrich) {
      if (inBullet.some((b) => b.includes(a.term.toLowerCase()))) continue
      items.push({ ref: a.id, text: `${a.term.toUpperCase()} – ${cap(vname)}.`, plain: cap(a.term) })
    }
    // Items that cannot pass as a bullet are skipped, so the next usable one takes the slot.
    const ok = items.filter((it) => [it.text, it.plain].some((t) => !checkElement(key, conform(tr, key, fit(t, max)), s.rules, s.claims, s.guidelines).some((c) => c.status === 'fail')))
    const it = ok[n]
    if (!it) return { text: '', sourceRefs: [], action: 'empty' }
    cands = [{ text: it.text, refs: [it.ref] }, { text: it.plain, refs: [it.ref] }]
  } else if (key === 'description') {
    const bulletTexts = ELEMENT_KEYS.filter((k) => k.startsWith('bullet')).map((k) => built[k] ?? '')
    const inBullets = (v: string) => bulletTexts.some((b) => b.toLowerCase().includes(v.toLowerCase()))
    const build1 = (skipBulleted: boolean) => {
      const parts = [`${vname}${type ? ` is a ${type.toLowerCase()}` : ''}.`]
      const cl = claims.filter((c) => !(skipBulleted && inBullets(c.text)))
      if (cl.length) parts.push(`Key benefits: ${cl.map((c) => c.text.toLowerCase()).join(', ')}.`)
      for (const f of [...rest, ...(size ? [size] : []), ...[variantF, functionF].filter((x): x is NonNullable<typeof x> => !!x && facts.includes(x))]) if (!(skipBulleted && inBullets(f.value))) parts.push(`${f.label}: ${f.value}.`)
      // only terms the description does not already state; otherwise it reads as padding
      const said = parts.join(' ').toLowerCase()
      const extra = enrich.filter((a) => !said.includes(a.term.toLowerCase()))
      if (extra.length) parts.push(`Also known for: ${extra.map((a) => a.term).join(', ')}.`)
      return parts.join(' ')
    }
    const refs = [nameF?.id, typeF?.id, ...claims.map((c) => c.id), ...rest.map((f) => f.id), size?.id, ...enrich.map((a) => a.id)]
    cands = [{ text: build1(false), refs }, { text: build1(true), refs }]
  } else {
    const kw: string[] = []
    const kwRefs: (string | undefined)[] = []
    const add = (v?: string, ref?: string) => {
      const t = v?.toLowerCase().trim()
      if (t && !kw.includes(t)) {
        kw.push(t)
        kwRefs.push(ref)
      }
    }
    add(type, typeF?.id)
    if (variant) add(`${variant} ${functionF?.value ?? type}`, variantF?.id)
    claims.forEach((c) => add(c.text, c.id))
    rest.forEach((f) => add(f.value, f.id))
    add(size?.value, size?.id)
    // every accepted term is a discovery term, whether or not the sources back it as a product fact
    for (const a of enrich) add(a.term, a.id)
    cands = [{ text: kw.join(', '), refs: kwRefs }]
  }

  const score = (text: string, cut: boolean) => {
    const checks = checkElement(key, text, s.rules, s.claims, s.guidelines)
    const x = cross.filter((r) => r.test({ ...built, [key]: text })).length
    // a wording that had to be cut short is the last resort among compliant ones
    // a short element that says the same phrase twice reads as padding: avoid it when another wording exists
    const dup = (key === 'title' || key === 'highlight') && repeatsPhrase(text) ? 0.5 : 0
    return checks.filter((c) => c.status === 'fail').length + x + dup + (cut ? 0.2 : 0) + checks.filter((c) => c.status === 'warn').length * 0.01
  }
  // "Regenerate this field" on text that fails a check: also offer the current wording with the offending parts removed
  // (clauses/sentences are dropped one at a time, whichever removal cuts the failures most), so the new text resolves the failure
  const failsOf = (text: string) => Math.floor(score(text, false))
  const current = attempt > 0 ? (built[key] ?? '').trim() : ''
  if (current && failsOf(current) > 0) {
    let t = current
    for (let guard = 0; guard < 12 && failsOf(t) > 0; guard++) {
      const parts = t.split(key === 'title' || key === 'highlight' || key === 'keywords' ? /(?<=,|;)\s*/ : /(?<=[.!?])\s+/).filter((p) => p.trim())
      if (parts.length < 2) break
      const options = parts.map((_, i) => parts.filter((__, j) => j !== i).join(' ').replace(/[\s,;]+$/, ''))
      const bestOpt = options.map((o) => ({ o, f: failsOf(conform(tr, key, o)) })).sort((a, b) => a.f - b.f)[0]
      if (bestOpt.f >= failsOf(t)) break
      t = bestOpt.o
    }
    cands.push({ text: t, refs: currentRefs })
  }
  let best: { text: string; refs: (string | undefined)[]; sc: number } | null = null
  const all: { text: string; refs: (string | undefined)[]; sc: number }[] = []
  for (const c of cands) {
    const fitted = (key === 'description' ? fitSentences : fit)(c.text, max)
    const text = conform(tr, key, fitted)
    if (!text) continue
    const sc = score(text, fitted.length < c.text.length)
    all.push({ text, refs: c.refs, sc })
    if (!best || sc < best.sc) best = { text, refs: c.refs, sc }
    if (attempt === 0 && sc < 0.1) break // fails nothing and nothing was cut: only warnings at most
  }
  // "Regenerate this field": the wordings that fail fewest checks, never the text already shown; each further click moves on to the next one
  if (attempt > 0 && best) {
    const floor = Math.floor(best.sc)
    const shown = (built[key] ?? '').trim()
    const pool = all.filter((c, i) => Math.floor(c.sc) === floor && all.findIndex((x) => x.text === c.text) === i).sort((a, b) => a.sc - b.sc)
    const fresh = pool.filter((c) => c.text !== shown)
    best = fresh.length ? fresh[(attempt - 1) % fresh.length] : pool[0]
  }
  if (!best) return { text: '', sourceRefs: [], action: 'empty' }
  const noteRe = key === 'title' ? /title/i : key === 'highlight' ? /highlight/i : key.startsWith('bullet') ? /bullet|feature/i : key === 'description' ? /description/i : /keyword/i
  return { text: best.text, sourceRefs: ids([...best.refs, ...refsFor(noteRe)]), action: 'generated' }
}

/** MOCKED: template-based text from the parsed sources, after a short fake delay. */
export const templateAdapter: W2GenerationAdapter = {
  async generate({ sources, workType, partialKeys, existing, accepted = [] }) {
    await delay(1400)
    const out = emptyContent()
    const built: Partial<Record<ElementKey, string>> = {}
    for (const k of ELEMENT_KEYS) {
      const old = existing[k]?.trim() ?? ''
      const keepOld: PieceW2 = old ? { text: old, sourceRefs: [], action: 'kept' } : { text: '', sourceRefs: [], action: 'empty' }
      if (workType === 'new') out[k] = build(k, sources, built, 0, [], accepted)
      else if (workType === 'partial') out[k] = partialKeys.includes(k) ? build(k, sources, built, 0, [], accepted) : keepOld
      else if (needsEnhancement(k, old, sources)) {
        const b = build(k, sources, built, 0, [], accepted)
        out[k] = old && b.text ? { ...b, action: 'enhanced' } : b
      } else out[k] = keepOld
      built[k] = out[k].text
    }
    return out
  },
  async regenerateElement({ sources, key, current, attempt, currentRefs, accepted = [] }) {
    await delay(600)
    return build(key, sources, current, attempt, currentRefs, accepted)
  },
}
