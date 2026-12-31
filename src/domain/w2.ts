import { RETAILER_RULES } from '../data/sampleData'
import type { Check, Claim, ElementKey, Fact, Guideline, Limit, RetailerRules } from './types'
import { ELEMENT_KEYS } from './types'
import { checkElement, hasFail } from './rules'
import { compileTextRules, textViolations } from './textRules'

export type Actor = 'Unilever' | 'Orchestration' | 'People' | 'GCOS' | 'Syndigo' | 'Measurement'
export type WorkType = 'new' | 'enhance' | 'partial'
export type StepId = '00' | '01' | '02' | '03' | 'B1' | 'B2' | '04' | '05' | '06' | '07' | '08' | '09' | '10'

export const WORK_LABELS: Record<WorkType, string> = {
  new: 'New content creation',
  enhance: 'Content enhancement',
  partial: 'Partial content creation',
}

export type PieceAction = 'generated' | 'enhanced' | 'kept' | 'provider' | 'empty'
export interface PieceW2 {
  text: string
  sourceRefs: string[]
  action: PieceAction
}
export type ContentW2 = Record<ElementKey, PieceW2>

export const emptyContent = (): ContentW2 =>
  Object.fromEntries(ELEMENT_KEYS.map((k) => [k, { text: '', sourceRefs: [], action: 'empty' as PieceAction }])) as unknown as ContentW2

export interface ParsedSources {
  productName: string
  facts: Fact[]
  claims: Claim[]
  guidelines: Guideline[]
  rules: RetailerRules
}

const lines = (t: string) =>
  t
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-*•]\s*/, '').trim())
    .filter(Boolean)
const splitTerms = (s: string) =>
  s
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean)

export function parseFacts(text: string): Fact[] {
  return lines(text).map((l, i) => {
    const m = l.match(/^([^:]{1,40}):\s*(.+)$/)
    return { id: `f${i + 1}`, label: m ? m[1].trim() : 'Note', value: (m ? m[2] : l).trim() }
  })
}

export function parseClaims(text: string): Claim[] {
  return lines(text).map((l, i) => {
    let approved = true
    let t = l
    const m = l.match(/^(not approved|unapproved|approved)\s*:\s*(.+)$/i)
    if (m) {
      approved = !/^(not approved|unapproved)/i.test(m[1])
      t = m[2].trim()
    }
    const lower = t.toLowerCase()
    const words = lower.split(/\s+/)
    const phrases = [lower]
    if (!approved && words.length > 2) phrases.push(words.slice(0, 2).join(' '))
    return { id: `c${i + 1}`, text: t, approved, phrases }
  })
}

/** Brand lines that name words to keep out: "Avoid: a, b", "Do not use: a, b", `Never say "a"`, "Don't use a or b". Free-text guidance is context only; it cannot be checked by machine. */
const BRAND_BAN = /^(?:avoid\w*|(?:do not|don'?t|never|must not|should not)\s+(?:use|say|write|include|mention))\s*:?\s*(.+)$/i
function bannedTerms(raw: string): string[] {
  const terms = splitTerms(raw.replace(/\s+or\s+/gi, ',').replace(/[“”"']/g, '').replace(/[.]+$/, ''))
  // a long sentence is guidance, not a word list
  return terms.length <= 15 && terms.every((t) => t.split(/\s+/).length <= 5) ? terms : []
}

export function parseGuidelines(text: string): Guideline[] {
  return lines(text).map((l, i) => {
    const m = l.match(BRAND_BAN)
    const terms = m ? bannedTerms(m[1]) : []
    return terms.length ? { id: `g${i + 1}`, text: `Avoid: ${terms.join(', ')}`, avoidTerms: terms } : { id: `g${i + 1}`, text: l, avoidTerms: [] }
  })
}

const LIMIT_KEYS: Record<string, ElementKey[]> = {
  title: ['title'],
  highlight: ['highlight'],
  bullet: ['bullet1', 'bullet2', 'bullet3', 'bullet4', 'bullet5', 'bullet6'],
  bullets: ['bullet1', 'bullet2', 'bullet3', 'bullet4', 'bullet5', 'bullet6'],
  description: ['description'],
  keyword: ['keywords'],
  keywords: ['keywords'],
}

export function parseRetailer(text: string, id: string, name: string): RetailerRules {
  const limits = JSON.parse(JSON.stringify(RETAILER_RULES.limits)) as Record<ElementKey, Limit>
  const avoid: string[] = []
  const notes: { id: string; text: string }[] = []
  lines(text).forEach((l, i) => {
    const m = l.match(/^avoid\w*\s*:\s*(.+)$/i)
    if (m) avoid.push(...splitTerms(m[1]))
    const lim = l.match(/\b(title|highlight|bullets?|description|keywords?)\b[^\d]*?\bmax\w*\D*(\d+)/i)
    if (lim) {
      for (const k of LIMIT_KEYS[lim[1].toLowerCase()]) {
        limits[k].max = Number(lim[2])
        if (limits[k].min && limits[k].min! > limits[k].max) limits[k].min = limits[k].max
      }
    }
    notes.push({ id: `r${i + 1}`, text: l })
  })
  const compiled = compileTextRules(lines(text))
  // a bullet-count rule ("4 or more") also implies the minimum bullet slots
  return { id, name, limits, avoidTerms: avoid, notes, compiled: compiled.textRules.length || compiled.countRules.length || compiled.crossRules.length || compiled.manual.length ? compiled : undefined }
}

export function parseSources(p: { productInfo: string; claims: string; brand: string; retailerText: string; retailerId: string; retailerName: string; fallbackName: string }): ParsedSources {
  const facts = parseFacts(p.productInfo)
  const nameFact = facts.find((f) => /^(product )?name$/i.test(f.label))
  return {
    productName: nameFact?.value ?? (p.fallbackName || 'Unnamed product'),
    facts,
    claims: parseClaims(p.claims),
    guidelines: parseGuidelines(p.brand),
    rules: parseRetailer(p.retailerText, p.retailerId, p.retailerName),
  }
}

/**
 * Why a source fragment may not be used in an element: an avoid-term, an unapproved claim, or a
 * content rule it breaks on its own. '' when it is usable. This is the single governance gate —
 * the generator screens its own source facts with it, and external enrichment is screened with it
 * before a recommendation can ever be accepted.
 */
export function unusableReason(key: ElementKey, text: string, s: ParsedSources): string {
  if (!text.trim()) return 'empty'
  const bad = checkElement(key, text, s.rules, s.claims, s.guidelines).filter((c) => c.status === 'fail' && (c.id === 'avoid' || c.id === 'claim'))
  if (bad.length) return bad.map((b) => b.detail).join('; ')
  const v = textViolations(s.rules.compiled?.textRules ?? [], key, text, 'content')
  return v.length ? v[0].why : ''
}

/** Run the element checks; claim failures waived by a reviewer exception count as pass. */
export function checksFor(key: ElementKey, text: string, src: ParsedSources, exceptions: ElementKey[]): Check[] {
  const checks = checkElement(key, text, src.rules, src.claims, src.guidelines)
  return checks.map((c) =>
    c.id === 'claim' && c.status === 'fail' && exceptions.includes(key)
      ? { ...c, status: 'pass' as const, detail: `Exception granted by reviewer. (${c.detail})` }
      : c,
  )
}

export const isValidGtin = (g: string) => /^\d{8,14}$/.test(g.trim())

/* ---------- groups of GTINs (variant / function / size) ---------- */

/** One GTIN in the request group. `facts` are its own "Label: value" lines; they win over the shared product info. */
export interface ProductRow {
  gtin: string
  name: string
  function: string
  variant: string
  size: string
  facts: string
  /** brand this GTIN is requested under (the request's brand) */
  brandName?: string
}
export const emptyRow = (): ProductRow => ({ gtin: '', name: '', function: '', variant: '', size: '', facts: '' })

const norm = (s: string) => s.trim().toLowerCase()
const factKey = (line: string) => {
  const m = line.match(/^([^:]{1,40}):\s*(.+)$/)
  return m ? norm(m[1]) : null
}

/** Effective product-info lines for one GTIN: shared lines, then its own (own wins by label), then Function / Variant / Size as facts when not already stated. */
export function resolveFacts(shared: string, row: ProductRow): string {
  const own = lines(row.facts)
  shared = scopeClaims(shared, row)
  const ownKeys = new Set(own.map(factKey).filter(Boolean) as string[])
  const out = [...lines(shared).filter((l) => {
    const k = factKey(l)
    return !(k && ownKeys.has(k))
  }), ...own]
  const have = new Set(out.map(factKey).filter(Boolean) as string[])
  for (const [label, v] of [['Function', row.function], ['Variant', row.variant], ['Size', row.size]] as const) {
    if (v.trim() && !have.has(norm(label))) out.push(`${label}: ${v.trim()}`)
  }
  return out.join('\n')
}

const gtinKey = (g: string) => g.trim().replace(/^0+/, '')

/** Source lines (claims or product info) can be limited to matching GTINs: "Applies to Variant=Vanilla: Gentle on skin" or "Applies to GTIN=48001021013: Flavor: Beef". Other lines apply to the whole group. A GTIN matches with or without leading zeros. */
export function scopeClaims(text: string, row: ProductRow): string {
  return lines(text)
    .flatMap((l) => {
      const m = l.match(/^applies\s+to\s+(gtin|function|variant|size)\s*=\s*([^:]+):\s*(.+)$/i)
      if (!m) return [l]
      const k = m[1].toLowerCase()
      const hit = k === 'gtin' ? gtinKey(row.gtin) === gtinKey(m[2]) : norm(row[k as 'function' | 'variant' | 'size']) === norm(m[2])
      return hit ? [m[3].trim()] : []
    })
    .join('\n')
}
export interface GroupShape {
  /** 0 = single product (or nothing differs), 1 = same variant / different function, 2 = same function / different variant, 3 = sizes only, 4 = mixed */
  shape: 0 | 1 | 2 | 3 | 4
  label: string
  detail: string
}

export function classifyGroup(rows: ProductRow[]): GroupShape {
  if (rows.length === 0) return { shape: 0, label: 'No products yet', detail: '' }
  if (rows.length === 1) return { shape: 0, label: 'Single product', detail: 'One GTIN: the request works as before.' }
  const attrs = [['function', 'Function'], ['variant', 'Variant'], ['size', 'Size']] as const
  const distinct = Object.fromEntries(
    attrs.map(([k]) => {
      const seen = new Map<string, string>()
      for (const r of rows) if (!seen.has(norm(r[k]))) seen.set(norm(r[k]), r[k].trim())
      return [k, [...seen.values()]]
    }),
  ) as Record<'function' | 'variant' | 'size', string[]>
  // Size only counts as its own difference when it varies within the same function + variant.
  // Different functions (or variants) naturally come in different sizes; that is not a "size" group.
  const cells = new Map<string, Set<string>>()
  for (const r of rows) {
    const c = `${norm(r.function)}|${norm(r.variant)}`
    cells.set(c, (cells.get(c) ?? new Set()).add(norm(r.size)))
  }
  const sizeVaries = [...cells.values()].some((z) => z.size > 1)
  const differing = attrs.filter(([k]) => (k === 'size' ? sizeVaries : distinct[k].length > 1)).map(([k]) => k)
  const detail = attrs.map(([k, l]) => `${l}${distinct[k].length > 1 ? 's' : ''}: ${distinct[k].filter(Boolean).join(', ') || '–'}`).join(' · ')
  if (differing.length === 0) return { shape: 0, label: 'Same function, variant and size', detail: `${detail}. Nothing distinguishes these GTINs except the GTIN itself.` }
  if (differing.length === 1 && differing[0] === 'function') return { shape: 1, label: 'Shape 1 · Same variant, different function', detail }
  if (differing.length === 1 && differing[0] === 'variant') return { shape: 2, label: 'Shape 2 · Same function, different variant', detail }
  if (differing.length === 1 && differing[0] === 'size') return { shape: 3, label: 'Shape 3 · Same function and variant, different size', detail }
  return { shape: 4, label: 'Shape 4 · Mixed (more than one attribute differs)', detail }
}

export type ScopeId = 'this' | 'function' | 'variant' | 'functionVariant' | 'all' | 'selected'
export const SCOPE_LABELS: Record<ScopeId, string> = {
  this: 'This GTIN only',
  function: 'Same function',
  variant: 'Same variant',
  functionVariant: 'Same function + variant (sizes)',
  all: 'All in group',
  selected: 'Selected GTINs',
}

/** GTINs an edit applies to for a scope. The active GTIN is always included. */
export function scopeTargets(rows: ProductRow[], active: string, scope: ScopeId, selected: string[] = []): string[] {
  const a = rows.find((r) => r.gtin === active)
  if (!a || scope === 'this') return [active]
  const pick = (f: (r: ProductRow) => boolean) => rows.filter(f).map((r) => r.gtin)
  switch (scope) {
    case 'function':
      return pick((r) => norm(r.function) === norm(a.function))
    case 'variant':
      return pick((r) => norm(r.variant) === norm(a.variant))
    case 'functionVariant':
      return pick((r) => norm(r.function) === norm(a.function) && norm(r.variant) === norm(a.variant))
    case 'all':
      return rows.map((r) => r.gtin)
    case 'selected':
      return [...new Set([active, ...selected.filter((g) => rows.some((r) => r.gtin === g))])]
  }
}

/** Warn when a text names a variant/size value that is not the target GTIN's own value. */
export function scopeWarnings(text: string, rows: ProductRow[], targets: string[]): string[] {
  if (targets.length < 2) return []
  const lower = text.toLowerCase()
  const out: string[] = []
  for (const attr of ['variant', 'size'] as const) {
    const values = [...new Set(rows.map((r) => r[attr].trim()).filter(Boolean))]
    for (const g of targets) {
      const r = rows.find((x) => x.gtin === g)
      if (!r) continue
      for (const v of values) {
        if (norm(v) !== norm(r[attr]) && lower.includes(norm(v))) out.push(`Text mentions ${attr} "${v}", but ${g} is ${r[attr] ? `"${r[attr]}"` : 'blank'}.`)
      }
    }
  }
  return out
}

/** Why a row cannot join a request for `requestBrand`: its own brand, or the catalogue's brand for its GTIN, is another brand. '' when fine or when no brand is chosen yet. */
export function brandConflict(r: ProductRow, requestBrand: string, knownBrand?: (gtin: string) => string | undefined): string {
  if (!requestBrand) return ''
  const other = [r.brandName?.trim(), knownBrand?.(r.gtin.trim())].find((b) => b && b.toLowerCase() !== requestBrand.toLowerCase())
  return other ? `belongs to ${other}, this request is for ${requestBrand}` : ''
}

/** Split incoming rows: those that fit the request brand (stamped with it) and those rejected with the reason. */
export function splitByBrand(rows: ProductRow[], requestBrand: string, knownBrand?: (gtin: string) => string | undefined): { accepted: ProductRow[]; rejected: { row: ProductRow; reason: string }[] } {
  const accepted: ProductRow[] = []
  const rejected: { row: ProductRow; reason: string }[] = []
  for (const row of rows) {
    const reason = brandConflict(row, requestBrand, knownBrand)
    if (reason) rejected.push({ row, reason })
    else accepted.push({ ...row, brandName: requestBrand })
  }
  return { accepted, rejected }
}
export interface RowIssue {
  index: number
  problems: string[]
}

/** R38 / R05 row checks: GTIN format, duplicates, missing function / variant / size (the last only when the group has several GTINs). */
export function productIssues(rows: ProductRow[], requestBrand = '', knownBrand?: (gtin: string) => string | undefined): RowIssue[] {
  const out: RowIssue[] = []
  rows.forEach((r, i) => {
    const problems: string[] = []
    if (!r.gtin.trim()) problems.push('GTIN missing')
    else if (!isValidGtin(r.gtin)) problems.push('GTIN is not 8–14 digits')
    else {
      const first = rows.findIndex((x) => x.gtin.trim() === r.gtin.trim())
      if (first !== i) problems.push(`duplicate of row ${first + 1}`)
    }
    const other = brandConflict(r, requestBrand, knownBrand)
    if (other) problems.push(other)
    if (rows.length > 1) {
      if (!r.function.trim()) problems.push('Function missing')
      if (!r.variant.trim()) problems.push('Variant missing')
      if (!r.size.trim()) problems.push('Size missing')
    }
    if (problems.length) out.push({ index: i, problems })
  })
  return out
}

/* ---------- step 02: existing content vs requirements ---------- */
export interface GapRow {
  k: ElementKey
  t: string
  state: 'missing' | 'fails' | 'ok'
  why: string
}

export function existingGaps(existing: Partial<Record<ElementKey, string>> | undefined, src: ParsedSources): GapRow[] {
  return ELEMENT_KEYS.map((k) => {
    const t = existing?.[k]?.trim() ?? ''
    if (!t) return { k, t, state: 'missing' as const, why: 'No existing content' }
    const checks = checksFor(k, t, src, [])
    if (hasFail(checks)) return { k, t, state: 'fails' as const, why: checks.filter((c) => c.status === 'fail').map((c) => c.detail).join(' ') }
    return { k, t, state: 'ok' as const, why: 'Meets current retailer requirements' }
  })
}

export type Rank = 'High' | 'Medium' | 'Low'
/** Illustrative rule (R06): nothing exists or 5+ gaps = High, 2–4 = Medium, otherwise Low. */
export const priorityRank = (hasExisting: boolean, gaps: number): Rank => (!hasExisting || gaps >= 5 ? 'High' : gaps >= 2 ? 'Medium' : 'Low')

export interface Validation {
  perElement: Partial<Record<ElementKey, Check[]>>
  pkg: Check[]
  failing: boolean
  failCount: number
}

/** Package-level retailer rules: bullet counts, rules that compare elements, and the rules only a person can judge. */
export function packageChecks(content: ContentW2, src: ParsedSources, keys: ElementKey[]): Check[] {
  const c = src.rules.compiled
  if (!c) return []
  const out: Check[] = []
  const texts = Object.fromEntries(ELEMENT_KEYS.map((k) => [k, content[k].text])) as Record<ElementKey, string>
  const bullets = ELEMENT_KEYS.filter((k) => k.startsWith('bullet') && texts[k].trim()).length
  if (keys.some((k) => k.startsWith('bullet'))) {
    for (const r of c.countRules) {
      const need = Math.min(r.max, 6)
      if (bullets < r.min || bullets > need) out.push({ id: `cnt-${r.id}`, label: 'Bullet count', status: r.severity, detail: `${bullets} bullet(s), expected ${r.min}${r.max > r.min ? `–${r.max}` : ''}. (${r.source})` })
    }
  }
  for (const r of c.crossRules) {
    const why = r.test(texts)
    if (why) out.push({ id: `x-${r.id}`, label: 'Retailer rule', status: r.severity, detail: `${why[0].toUpperCase()}${why.slice(1)}. (${r.source})` })
  }
  const manual = c.manual.filter((m) => m.keys.some((k) => keys.includes(k)))
  if (manual.length) out.push({ id: 'manual', label: 'Human review', status: 'warn', detail: `${manual.length} retailer rule(s) cannot be checked by machine; confirm them at review: ${manual.map((m) => m.source).join(' | ')}` })
  return out
}

/** 05 Pre-send validation (R20): mandatory fields, limits, avoid terms, GTIN, version. */
export function validate(
  content: ContentW2,
  src: ParsedSources,
  keys: ElementKey[],
  exceptions: ElementKey[],
  meta: { gtin: string; version: number; retailer: string | null },
): Validation {
  const perElement: Validation['perElement'] = {}
  for (const k of keys) perElement[k] = checksFor(k, content[k].text, src, exceptions)
  const pkg: Check[] = [
    isValidGtin(meta.gtin)
      ? { id: 'gtin', label: 'GTIN', status: 'pass', detail: `${meta.gtin} has a valid format (format check only).` }
      : { id: 'gtin', label: 'GTIN', status: 'fail', detail: 'GTIN missing or not 8–14 digits.' },
    meta.retailer
      ? { id: 'ret', label: 'Retailer', status: 'pass', detail: meta.retailer }
      : { id: 'ret', label: 'Retailer', status: 'fail', detail: 'No retailer selected.' },
    { id: 'ver', label: 'Version', status: 'pass', detail: `Version ${meta.version}` },
    ...packageChecks(content, src, keys),
  ]
  const failCount = Object.values(perElement).filter((c) => c && hasFail(c)).length + pkg.filter((c) => c.status === 'fail').length
  return { perElement, pkg, failing: failCount > 0, failCount }
}

export function needsEnhancement(key: ElementKey, text: string, src: ParsedSources): boolean {
  if (!text.trim()) return true
  const checks = checkElement(key, text, src.rules, src.claims, src.guidelines)
  if (checks.some((c) => c.status !== 'pass')) return true
  return text.trim().length < src.rules.limits[key].max * 0.25
}
