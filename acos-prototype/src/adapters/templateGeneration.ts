import type { ElementKey } from '../domain/types'
import { ELEMENT_KEYS } from '../domain/types'
import { emptyContent, needsEnhancement, type ContentW2, type ParsedSources, type PieceW2, type WorkType } from '../domain/w2'

export interface W2GenerationInput {
  sources: ParsedSources
  workType: WorkType
  partialKeys: ElementKey[]
  existing: Partial<Record<ElementKey, string>>
}

/** Seam for a real retailer agent / Brand Brain. The prototype ships only the template version below. */
export interface W2GenerationAdapter {
  generate(input: W2GenerationInput): Promise<ContentW2>
}

const cap = (s: string) => (s && !(s.length > 1 && s[1] === s[1].toUpperCase() && s[1] !== s[1].toLowerCase()) ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))
const fit = (s: string, max: number) => {
  if (s.length <= max) return s
  const cut = s.slice(0, max)
  const sp = cut.lastIndexOf(' ')
  return (sp > max * 0.5 ? cut.slice(0, sp) : cut).replace(/[\s,;:–-]+$/, '')
}

/** Builds one element from the parsed sources. Pure; no model involved. */
function build(key: ElementKey, s: ParsedSources): PieceW2 {
  const max = s.rules.limits[key].max
  const find = (re: RegExp) => s.facts.find((f) => re.test(f.label))
  const nameF = find(/^(product )?name$/i)
  const typeF = find(/type/i)
  const sizeF = find(/^size$|^format$/i) ?? find(/size|format/i)
  const variantF = find(/^variant$/i)
  const functionF = find(/^function$/i)
  const used = new Set([nameF?.id, typeF?.id, sizeF?.id, variantF?.id, functionF?.id])
  const rest = s.facts.filter((f) => !used.has(f.id))
  const claims = s.claims.filter((c) => c.approved)
  const name = s.productName
  const type = typeF?.value ?? functionF?.value ?? ''
  const variant = variantF?.value ?? ''
  // Variant-aware name: "Sample Product A" + "Vanilla" -> "Sample Product A Vanilla"
  const vname = variant && !name.toLowerCase().includes(variant.toLowerCase()) ? `${name} ${variant}` : name
  const refsFor = (re: RegExp) => [...s.guidelines.filter((g) => re.test(g.text)).map((g) => g.id), ...s.rules.notes.filter((n) => re.test(n.text)).map((n) => n.id)]
  const ids = (...x: (string | undefined)[]) => x.filter(Boolean) as string[]

  if (key === 'title') {
    const base = type && !vname.toLowerCase().includes(type.toLowerCase()) ? `${vname} ${type}` : vname
    const text = fit([base, claims[0]?.text, sizeF?.value].filter(Boolean).join(', '), max)
    return { text, sourceRefs: ids(nameF?.id, variantF?.id, typeF?.id ?? functionF?.id, sizeF?.id, claims[0]?.id, ...refsFor(/title/i)), action: 'generated' }
  }
  if (key === 'highlight') {
    const c = claims.slice(0, 2)
    const extra = rest[0] ? `; ${rest[0].label.toLowerCase()}: ${rest[0].value.toLowerCase()}` : ''
    const text = fit(`${vname}: ${c.map((x) => x.text.toLowerCase()).join(', ') || type.toLowerCase()}${extra}.`, max)
    return { text, sourceRefs: ids(nameF?.id, variantF?.id, ...c.map((x) => x.id), rest[0]?.id, ...refsFor(/highlight/i)), action: 'generated' }
  }
  if (key.startsWith('bullet')) {
    const n = Number(key.slice(6)) - 1
    const items: { ref: string; text: string }[] = []
    const factItems = [...rest, ...(sizeF ? [sizeF] : [])].map((f) => ({ ref: f.id, text: `${f.label.toUpperCase()} – ${cap(f.value)}.` }))
    const claimItems = claims.map((c) => ({ ref: c.id, text: `KEY BENEFIT – ${cap(c.text)}.` }))
    // The variant bullet leads, so Vanilla vs Chocolate differ in bullet 1 while sizes share it.
    if (variantF) items.push({ ref: variantF.id, text: `${variantF.value.toUpperCase()} VARIANT – ${vname}${functionF ? ` ${functionF.value.toLowerCase()}` : ''}.` })
    for (let i = 0; i < Math.max(factItems.length, claimItems.length); i++) {
      if (claimItems[i]) items.push(claimItems[i])
      if (factItems[i]) items.push(factItems[i])
    }
    const it = items[n]
    if (!it) return { text: '', sourceRefs: [], action: 'empty' }
    return { text: fit(it.text, max), sourceRefs: ids(it.ref, ...refsFor(/bullet/i)), action: 'generated' }
  }
  if (key === 'description') {
    const parts = [`${vname}${type ? ` is a ${type.toLowerCase()}` : ''}.`]
    if (claims.length) parts.push(`Key benefits: ${claims.map((c) => c.text.toLowerCase()).join(', ')}.`)
    for (const f of [...rest, ...(sizeF ? [sizeF] : [])]) parts.push(`${f.label}: ${f.value}.`)
    return { text: fit(parts.join(' '), max), sourceRefs: ids(nameF?.id, typeF?.id, ...claims.map((c) => c.id), ...rest.map((f) => f.id), sizeF?.id, ...refsFor(/description/i)), action: 'generated' }
  }
  const kw: string[] = []
  const add = (v?: string) => {
    const t = v?.toLowerCase().trim()
    if (t && !kw.includes(t)) kw.push(t)
  }
  add(type)
  if (variant) add(`${variant} ${functionF?.value ?? type}`)
  claims.forEach((c) => add(c.text))
  rest.forEach((f) => add(f.value))
  add(sizeF?.value)
  return { text: fit(kw.join(', '), max), sourceRefs: ids(typeF?.id, ...claims.map((c) => c.id), ...rest.map((f) => f.id)), action: 'generated' }
}

/** MOCKED: template-based text from the parsed sources, after a short fake delay. */
export const templateAdapter: W2GenerationAdapter = {
  async generate({ sources, workType, partialKeys, existing }) {
    await delay(1400)
    const out = emptyContent()
    for (const k of ELEMENT_KEYS) {
      const old = existing[k]?.trim() ?? ''
      const keepOld: PieceW2 = old ? { text: old, sourceRefs: [], action: 'kept' } : { text: '', sourceRefs: [], action: 'empty' }
      if (workType === 'new') out[k] = build(k, sources)
      else if (workType === 'partial') out[k] = partialKeys.includes(k) ? build(k, sources) : keepOld
      else if (needsEnhancement(k, old, sources)) {
        const b = build(k, sources)
        out[k] = old && b.text ? { ...b, action: 'enhanced' } : b
      } else out[k] = keepOld
    }
    return out
  },
}
