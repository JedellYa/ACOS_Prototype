import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { templateAdapter } from '../adapters/templateGeneration'
import { catalogueBrand, catalogueRow, EXISTING_CATALOGUE, REJECTION_REASONS, RETAILERS } from '../data/sampleDataW2'
import type { ElementKey } from '../domain/types'
import { ELEMENT_KEYS } from '../domain/types'
import { acceptedTerms, analyse, SOURCE_LABELS, type AcceptedTerm, type EnrichSource, type RecStatus, type Recommendation, type Retrieval } from '../domain/enrichment'
import { liveRetrieval, publicQuery } from '../adapters/enrichmentRetrieval'
import {
  type PieceW2,
  checksFor,
  emptyContent,
  parseSources,
  productIssues,
  resolveFacts,
  scopeClaims,
  validate,
  type Actor,
  type ContentW2,
  type ParsedSources,
  type ProductRow,
  type StepId,
  type Validation,
  type WorkType,
} from '../domain/w2'

export interface SourceFile {
  id: string
  name: string
  format: string
  text: string
}
export type SourceKey = 'productInfo' | 'claims' | 'brand' | 'retailer'
const NO_FILES = (): Record<SourceKey, SourceFile[]> => ({ productInfo: [], claims: [], brand: [], retailer: [] })

export interface Log {
  id: string
  ts: number
  actor: Actor
  step: string
  text: string
  gtin?: string
  /** retailer lane the entry belongs to (only set when the request has 2+ retailers) */
  retailer?: string
}

/** What one external source produced for one GTIN: the retrieval, and the recommendations read off it. */
export interface EnrichState {
  retrieval: Retrieval
  recs: Recommendation[]
}

/** Everything that belongs to one GTIN: its own content, checks, version, approval and send status. */
export interface ItemState {
  content: ContentW2 | null
  /**
   * The package as generated from the approved sources alone, kept so the enriched version can be
   * compared against it. Distinct from `baseline` below, which is the product's prior/live text.
   */
  baselinePackage: ContentW2 | null
  /** live retrieval and recommendations, per external source; per GTIN and per retailer lane */
  enrichment: Partial<Record<EnrichSource, EnrichState>>
  baseline: Partial<Record<ElementKey, string>>
  exceptions: ElementKey[]
  comments: { id: string; text: string; ts: number }[]
  recheck: number
  version: number
  locked: boolean
  clientRequired: boolean
  clientConfirmed: boolean
  fileReady: boolean
  sent: boolean
  attempts: number
  rejection: { reason: string; routed: string } | null
  liveDate: string | null
  providerCopy: Partial<Record<ElementKey, string>>
  /** elements edited for this GTIN alone; later group-scope edits skip them */
  overrides: ElementKey[]
}

export const newItem = (): ItemState => ({
  content: null,
  baselinePackage: null,
  enrichment: {},
  baseline: {},
  exceptions: [],
  comments: [],
  recheck: 0,
  version: 1,
  locked: false,
  clientRequired: false,
  clientConfirmed: false,
  fileReady: false,
  sent: false,
  attempts: 0,
  rejection: null,
  liveDate: null,
  providerCopy: {},
  overrides: [],
})
const EMPTY_ITEM = newItem()

/** One retailer's own work: guidelines, content per GTIN, and where it is in the process. The active lane lives in the top-level fields; the others are parked in `lanes`. */
export interface Lane {
  items: Record<string, ItemState>
  retailerText: string
  retailerFiles: SourceFile[]
  step: StepId
  reached: StepId[]
  loops: number
  activeGtin: string
}

export interface W2State {
  /** the active lane's step / progress / items / guidelines (see `lanes` for the parked ones) */
  step: StepId
  reached: StepId[]
  requestId: string
  /** the active lane's retailer */
  retailerId: string | null
  /** every retailer chosen for this request, in order (one lane each) */
  retailerIds: string[]
  /** parked lanes, keyed by retailer id (never holds the active one) */
  lanes: Record<string, Lane>
  /** one brand per request: every GTIN, claim and guideline belongs to it ('' = not chosen yet) */
  brand: string
  products: ProductRow[]
  items: Record<string, ItemState>
  activeGtin: string
  workType: WorkType | null
  partialKeys: ElementKey[]
  /** productInfo is the shared box; each GTIN's own lines (ProductRow.facts) override it */
  sources: Record<SourceKey, string>
  sourceFiles: Record<SourceKey, SourceFile[]>
  intakeMissing: string[] | null
  /** external enrichment toggles, off by default; independent of each other */
  enrich: Record<EnrichSource, boolean>
  route: 'A' | 'B' | null
  priorityRoute: 'Syndigo' | 'Export' | 'Manual'
  loops: number
  warehouse: { id: string; label: string; ts: number; gtin?: string }[]
  log: Log[]
}

const newRequestId = () => `REQ-${Math.floor(1000 + Math.random() * 9000)}`

const initial = (): W2State => ({
  step: '00',
  reached: ['00'],
  requestId: newRequestId(),
  retailerId: null,
  retailerIds: [],
  lanes: {},
  brand: '',
  products: [],
  items: {},
  activeGtin: '',
  workType: null,
  partialKeys: [],
  sources: { productInfo: '', claims: '', brand: '', retailer: '' },
  sourceFiles: NO_FILES(),
  intakeMissing: null,
  enrich: { google: false, competitor: false },
  route: null,
  priorityRoute: 'Syndigo',
  loops: 0,
  warehouse: [],
  log: [],
})

export type W2Action =
  | { type: 'patch'; patch: Partial<W2State> }
  | { type: 'patchItem'; gtin?: string; patch: Partial<ItemState> }
  | { type: 'setActive'; gtin: string }
  | { type: 'source'; key: SourceKey; text: string }
  | { type: 'addFile'; key: SourceKey; name: string; format: string; text: string; lane?: string }
  | { type: 'removeFile'; key: SourceKey; id: string }
  | { type: 'clearSource'; key: SourceKey; lane?: string }
  | { type: 'go'; step: StepId }
  | { type: 'log'; actor: Actor; step: string; text: string; gtin?: string }
  | { type: 'retailer'; id: string }
  | { type: 'setRetailers'; ids: string[] }
  | { type: 'addRetailer'; id: string }
  /** make a parked lane the active one; optionally open a GTIN / step in it */
  | { type: 'switchLane'; id: string; gtin?: string; step?: StepId }
  /** run another action against a lane that may be parked (it is swapped in, the action applied, and swapped back) */
  | { type: 'inLane'; lane: string; action: W2Action }
  | { type: 'setBrand'; brand: string }
  | { type: 'addProducts'; rows: ProductRow[]; origin: string }
  | { type: 'toggleCatalogue'; gtin: string }
  | { type: 'loadGroup'; gtins: string[] }
  | { type: 'updateProduct'; index: number; patch: Partial<ProductRow> }
  | { type: 'removeProduct'; index: number }
  | { type: 'clearProducts' }
  | { type: 'submitIntake' }
  | { type: 'toggleEnrich'; source: EnrichSource; on: boolean }
  | { type: 'retrieved'; gtin: string; source: EnrichSource; retrieval: Retrieval; recs: Recommendation[] }
  /** recommendations re-read from an already-stored retrieval (no new search) */
  | { type: 'reanalysed'; gtin: string; source: EnrichSource; recs: Recommendation[] }
  | { type: 'recStatus'; gtin: string; source: EnrichSource; id: string; status: RecStatus }
  | { type: 'setAllRecs'; gtin: string; source: EnrichSource; status: RecStatus }
  | { type: 'generated'; results: GenResult[] }
  | { type: 'generatedLanes'; lanes: { retailer: string; results: GenResult[] }[] }
  | { type: 'uploadProvider' }
  | { type: 'exception'; gtin?: string; key: ElementKey; on: boolean }
  | { type: 'edit'; key: ElementKey; text: string; gtins: string[]; mark: boolean }
  | { type: 'regenerated'; gtin: string; key: ElementKey; piece: PieceW2 }
  | { type: 'comment'; gtin?: string; text: string }
  | { type: 'sendBack'; to: StepId; why: string; gtin?: string }
  | { type: 'approve'; gtins: string[] }
  | { type: 'newVersion'; gtin?: string }
  | { type: 'buildFile'; gtins: string[] }
  | { type: 'send'; gtins: string[] }
  | { type: 'reject'; gtin?: string; reason: 'content' | 'attribute' | 'technical' }
  | { type: 'reportLive'; gtins: string[]; date: string }
  | { type: 'reset' }

let seq = 0
const entry = (actor: Actor, step: string, text: string, gtin?: string, retailer?: string): Log => ({ id: `l${Date.now().toString(36)}${seq++}`, ts: Date.now(), actor, step, text, gtin, ...(retailer ? { retailer } : {}) })
const retailerName = (id: string | null) => RETAILERS.find((r) => r.id === id)?.name ?? ''
/** Retailer label for log entries: only when the request has more than one lane. */
const laneLabel = (s: W2State) => (s.retailerIds.length > 1 ? retailerName(s.retailerId) : undefined)
const withLog = (s: W2State, actor: Actor, step: string, text: string, gtin?: string): Log[] => [entry(actor, step, text, gtin, laneLabel(s)), ...s.log]

/** The active lane's own fields, as a parkable Lane. */
const sliceOf = (s: W2State): Lane => ({ items: s.items, retailerText: s.sources.retailer, retailerFiles: s.sourceFiles.retailer, step: s.step, reached: s.reached, loops: s.loops, activeGtin: s.activeGtin })
/** A fresh lane for a retailer: its own guidelines (sample text for non-library retailers), and an empty item per GTIN once the request is submitted. */
function newLane(s: W2State, id: string): Lane {
  const r = RETAILERS.find((x) => x.id === id)
  const submitted = s.reached.includes('01') || Object.keys(s.items).length > 0
  const step: StepId = !submitted ? '00' : s.route === 'B' ? 'B1' : '03'
  const items: Record<string, ItemState> = {}
  if (submitted) for (const p of s.products) items[p.gtin.trim()] = newItem()
  return { items, retailerText: r?.guidelines ?? '', retailerFiles: [], step, reached: submitted ? ['00', '01', '02', step] : ['00'], loops: 0, activeGtin: s.activeGtin }
}
/** Make `id` the active lane: its slice moves to the top-level fields. `all` holds every lane (including the one being left, already parked). */
function applyLane(s: W2State, all: Record<string, Lane>, ids: string[], id: string | null): W2State {
  if (!id) return { ...s, retailerIds: [], retailerId: null, lanes: {}, items: {}, sources: { ...s.sources, retailer: '' }, sourceFiles: { ...s.sourceFiles, retailer: [] }, step: '00', reached: ['00'], loops: 0 }
  const lane = all[id] ?? newLane(s, id)
  const parked = { ...all }
  delete parked[id]
  for (const k of Object.keys(parked)) if (!ids.includes(k)) delete parked[k]
  return {
    ...s,
    retailerIds: ids,
    retailerId: id,
    lanes: parked,
    items: lane.items,
    sources: { ...s.sources, retailer: lane.retailerText },
    sourceFiles: { ...s.sourceFiles, retailer: lane.retailerFiles },
    step: lane.step,
    reached: lane.reached,
    loops: lane.loops,
    activeGtin: lane.activeGtin,
  }
}
/** The lane at `id` as it is right now, whether active or parked. */
const laneOf = (s: W2State, id: string): Lane => (id === s.retailerId ? sliceOf(s) : (s.lanes[id] ?? newLane(s, id)))
function setLane(s: W2State, id: string, patch: Partial<Lane>): W2State {
  if (id === s.retailerId) {
    const l = { ...sliceOf(s), ...patch }
    return { ...s, items: l.items, sources: { ...s.sources, retailer: l.retailerText }, sourceFiles: { ...s.sourceFiles, retailer: l.retailerFiles }, step: l.step, reached: l.reached, loops: l.loops, activeGtin: l.activeGtin }
  }
  return { ...s, lanes: { ...s.lanes, [id]: { ...laneOf(s, id), ...patch } } }
}
function switchTo(s: W2State, id: string): W2State {
  if (id === s.retailerId || !s.retailerIds.includes(id)) return s
  const all = { ...s.lanes }
  if (s.retailerId) all[s.retailerId] = sliceOf(s)
  return applyLane(s, all, s.retailerIds, id)
}

export interface GenResult {
  gtin: string
  content: ContentW2
  baseline: Partial<Record<ElementKey, string>>
  summary: string
  /** true when accepted external enrichment went into this package */
  enriched?: boolean
}
/** Write generated packages into a lane's items; one log line per GTIN. */
function writeGenerated(items: Record<string, ItemState>, results: GenResult[], retailer?: string): { items: Record<string, ItemState>; log: Log[] } {
  const out = { ...items }
  const log: Log[] = []
  for (const r of results) {
    const cur = out[r.gtin] ?? EMPTY_ITEM
    out[r.gtin] = {
      ...cur,
      content: r.content,
      // the package written from the approved sources alone is the baseline the enriched one is
      // compared against; an enriched run never overwrites it
      baselinePackage: r.enriched ? cur.baselinePackage : r.content,
      baseline: r.baseline,
      exceptions: [],
      overrides: [],
      rejection: null,
    }
    log.unshift(entry('Orchestration', '03', `${r.summary} → Content package, version ${cur.version}`, r.gtin, retailer))
  }
  return { items: out, log }
}
const textOf = (c: ContentW2 | null): Partial<Record<ElementKey, string>> =>
  c ? Object.fromEntries(ELEMENT_KEYS.map((k) => [k, c[k].text])) : {}
const reach = (s: W2State, step: StepId): StepId[] => (s.reached.includes(step) ? s.reached : [...s.reached, step])
const itemOf = (s: W2State, g: string): ItemState => s.items[g] ?? EMPTY_ITEM
const nameOf = (s: W2State, g: string) => s.products.find((p) => p.gtin === g)?.name || g

/** Add lines from `add` to `cur` that are not already there. */
const mergeLines = (cur: string, add: string) => {
  const have = new Set(cur.split(/\r?\n/).map((l) => l.trim().toLowerCase()))
  const extra = add.split(/\r?\n/).filter((l) => l.trim() && !have.has(l.trim().toLowerCase()))
  return [cur.trim(), ...extra].filter(Boolean).join('\n')
}

/** Rows that match a GTIN in the (mock) data warehouse and have no facts of their own are filled from it. */
const enrich = (r: ProductRow): ProductRow => {
  const p = EXISTING_CATALOGUE.find((x) => x.gtin === r.gtin.trim())
  if (!p) return r
  return { ...r, name: r.name || p.name, function: r.function || p.function, variant: r.variant || p.variant, size: r.size || p.size, facts: r.facts.trim() ? r.facts : p.productInfo }
}

export function missingSources(s: W2State): string[] {
  const m: string[] = []
  if (!s.brand) m.push('Brand')
  if (!s.retailerId) m.push('Retailer')
  if (s.products.length === 0) m.push('At least one product (GTIN)')
  for (const i of productIssues(s.products, s.brand, catalogueBrand)) m.push(`Row ${i.index + 1}${s.products[i.index].gtin ? ` (GTIN ${s.products[i.index].gtin})` : ''}: ${i.problems.join('; ')}`)
  if (!s.workType) m.push('Work type')
  if (s.workType === 'partial' && s.partialKeys.length === 0) m.push('Elements for partial creation')
  const noFacts = s.products.filter((p) => !resolveFacts(s.sources.productInfo, p).trim())
  if (noFacts.length) m.push(s.products.length === 1 ? 'Product information (source of truth)' : `Product information (source of truth) for: ${noFacts.map((p) => p.gtin || 'blank row').join(', ')}`)
  if (!s.sources.claims.trim()) m.push('Approved claims (source of truth)')
  if (!s.sources.brand.trim()) m.push('Brand guidelines (source of truth)')
  for (const id of s.retailerIds.length ? s.retailerIds : s.retailerId ? [s.retailerId] : []) {
    const text = id === s.retailerId ? s.sources.retailer : (s.lanes[id]?.retailerText ?? '')
    if (!text.trim()) m.push(s.retailerIds.length > 1 ? `Latest retailer guidelines · ${retailerName(id)}` : 'Latest retailer guidelines')
  }
  if (s.workType === 'enhance') {
    const none = s.products.filter((p) => !EXISTING_CATALOGUE.some((c) => c.gtin === p.gtin.trim()))
    if (none.length) m.push(`Enhancement needs existing products with content; not in the data warehouse: ${none.map((p) => p.gtin || 'blank row').join(', ')}`)
  }
  return m
}

/** Apply `fn` to the listed GTINs' items (missing items are skipped). */
function mapItems(s: W2State, gtins: string[], fn: (i: ItemState, g: string) => ItemState | null): { items: W2State['items']; changed: string[] } {
  const items = { ...s.items }
  const changed: string[] = []
  for (const g of new Set(gtins)) {
    const cur = items[g]
    if (!cur) continue
    const next = fn(cur, g)
    if (next) {
      items[g] = next
      changed.push(g)
    }
  }
  return { items, changed }
}

function reducer(s: W2State, a: W2Action): W2State {
  const act = (g?: string) => g ?? s.activeGtin
  switch (a.type) {
    case 'patch':
      return { ...s, ...a.patch }
    case 'patchItem': {
      const g = act(a.gtin)
      if (!g) return s
      return { ...s, items: { ...s.items, [g]: { ...itemOf(s, g), ...a.patch } } }
    }
    case 'setActive':
      return s.products.some((p) => p.gtin === a.gtin) ? { ...s, activeGtin: a.gtin } : s
    case 'source':
      return { ...s, sources: { ...s.sources, [a.key]: a.text } }
    case 'addFile': {
      if (a.key === 'retailer' && a.lane && a.lane !== s.retailerId && s.retailerIds.includes(a.lane)) return reducer(s, { type: 'inLane', lane: a.lane, action: { ...a, lane: undefined } })
      const f: SourceFile = { id: `f${Date.now().toString(36)}${seq++}`, name: a.name, format: a.format, text: a.text }
      const cur = s.sources[a.key].trim()
      return {
        ...s,
        sources: { ...s.sources, [a.key]: cur ? `${cur}\n${a.text}` : a.text },
        sourceFiles: { ...s.sourceFiles, [a.key]: [...s.sourceFiles[a.key], f] },
        log: withLog(s, 'Unilever', '00', `Source file received (${a.format}): ${a.name} → ${a.key === 'retailer' ? `retailer guidelines${laneLabel(s) ? ` (${laneLabel(s)})` : ''}` : a.key}`),
      }
    }
    case 'removeFile': {
      const f = s.sourceFiles[a.key].find((x) => x.id === a.id)
      if (!f) return s
      return {
        ...s,
        sources: { ...s.sources, [a.key]: s.sources[a.key].replace(f.text, '').replace(/\n{2,}/g, '\n').trim() },
        sourceFiles: { ...s.sourceFiles, [a.key]: s.sourceFiles[a.key].filter((x) => x.id !== a.id) },
      }
    }
    case 'clearSource':
      if (a.key === 'retailer' && a.lane && a.lane !== s.retailerId && s.retailerIds.includes(a.lane)) return reducer(s, { type: 'inLane', lane: a.lane, action: { ...a, lane: undefined } })
      return { ...s, sources: { ...s.sources, [a.key]: '' }, sourceFiles: { ...s.sourceFiles, [a.key]: [] } }
    case 'go':
      return { ...s, step: a.step, reached: reach(s, a.step) }
    case 'log':
      return { ...s, log: withLog(s, a.actor, a.step, a.text, a.gtin) }
    case 'retailer': {
      // back-compat: make this the request's only retailer (replaces the guidelines in the lane)
      const r = RETAILERS.find((x) => x.id === a.id)!
      const base = { ...s, retailerId: a.id, retailerIds: [a.id], lanes: {}, sources: { ...s.sources, retailer: r.guidelines }, sourceFiles: { ...s.sourceFiles, retailer: [] } }
      return { ...base, log: withLog(base, 'Unilever', '00', `Retailer selected: ${r.name}; ${r.library ? 'its latest guidelines are pulled from the Retailers library' : 'its sample guidelines were loaded (replace with the latest version)'}`) }
    }
    case 'setRetailers': {
      const ids = [...new Set(a.ids)].filter((id) => RETAILERS.some((r) => r.id === id))
      const all = { ...s.lanes }
      if (s.retailerId) all[s.retailerId] = sliceOf(s)
      const added = ids.filter((id) => !all[id])
      const removed = Object.keys(all).filter((id) => !ids.includes(id))
      for (const id of added) all[id] = newLane(s, id)
      const active = ids.includes(s.retailerId ?? '') ? s.retailerId : (ids[0] ?? null)
      const next = applyLane(s, all, ids, active)
      if (!added.length && !removed.length && ids.join() === s.retailerIds.join()) return s
      const note = [added.length ? `added ${added.map(retailerName).join(', ')}` : '', removed.length ? `removed ${removed.map(retailerName).join(', ')}` : ''].filter(Boolean).join('; ')
      return { ...next, log: withLog(next, 'Unilever', '00', `Retailers for this request: ${ids.map(retailerName).join(', ') || 'none'}${note ? ` (${note})` : ''}; one lane each, guidelines per retailer`) }
    }
    case 'addRetailer':
      return s.retailerIds.includes(a.id) ? s : reducer(s, { type: 'setRetailers', ids: [...s.retailerIds, a.id] })
    case 'switchLane': {
      let n = switchTo(s, a.id)
      if (a.gtin && n.products.some((p) => p.gtin === a.gtin)) n = { ...n, activeGtin: a.gtin }
      if (a.step) n = { ...n, step: a.step, reached: reach(n, a.step) }
      return n
    }
    case 'inLane': {
      if (a.lane === s.retailerId || !s.retailerIds.includes(a.lane)) return reducer(s, a.action)
      const home = s.retailerId
      const inner = reducer(switchTo(s, a.lane), a.action)
      return home ? switchTo(inner, home) : inner
    }
    case 'setBrand': {
      if (a.brand === s.brand) return s
      // products and the sources loaded for the old brand would otherwise attach to the new brand
      return {
        ...s,
        brand: a.brand,
        products: [],
        activeGtin: '',
        intakeMissing: null,
        sources: { ...s.sources, productInfo: '', claims: '', brand: '' },
        sourceFiles: { ...s.sourceFiles, productInfo: [], claims: [], brand: [] },
        log: withLog(s, 'Unilever', '00', a.brand ? `Brand selected: ${a.brand}${s.brand ? ` (was ${s.brand}; products and brand sources cleared)` : ''}` : 'Brand cleared'),
      }
    }
    case 'addProducts': {
      const rows = a.rows.map(enrich).map((r) => ({ ...r, brandName: r.brandName || s.brand }))
      if (!rows.length) return s
      let sources = s.sources
      for (const r of rows) {
        const p = EXISTING_CATALOGUE.find((x) => x.gtin === r.gtin.trim())
        if (p) sources = { ...sources, claims: mergeLines(sources.claims, p.claims), brand: sources.brand.trim() ? sources.brand : p.brand }
      }
      const products = [...s.products, ...rows]
      return { ...s, products, sources, activeGtin: s.activeGtin || rows[0].gtin, log: withLog(s, 'Unilever', '00', `${rows.length} product row(s) added (${a.origin}); group is now ${products.length} GTIN(s)`) }
    }
    case 'toggleCatalogue': {
      const i = s.products.findIndex((p) => p.gtin === a.gtin)
      if (i >= 0) return reducer(s, { type: 'removeProduct', index: i })
      const p = EXISTING_CATALOGUE.find((x) => x.gtin === a.gtin)
      return p ? reducer(s, { type: 'addProducts', rows: [catalogueRow(p)], origin: 'ACOS data warehouse sample' }) : s
    }
    case 'loadGroup': {
      const rows = a.gtins.map((g) => EXISTING_CATALOGUE.find((x) => x.gtin === g)).filter((x) => !!x).map((x) => catalogueRow(x!))
      return reducer({ ...s, products: [], activeGtin: '' }, { type: 'addProducts', rows, origin: 'sample group' })
    }
    case 'updateProduct': {
      const old = s.products[a.index]
      if (!old) return s
      const products = s.products.map((p, i) => (i === a.index ? { ...p, ...a.patch } : p))
      const activeGtin = a.patch.gtin !== undefined && s.activeGtin === old.gtin ? a.patch.gtin : s.activeGtin
      return { ...s, products, activeGtin }
    }
    case 'removeProduct': {
      const gone = s.products[a.index]
      if (!gone) return s
      const products = s.products.filter((_, i) => i !== a.index)
      const activeGtin = s.activeGtin === gone.gtin ? (products[0]?.gtin ?? '') : s.activeGtin
      return { ...s, products, activeGtin }
    }
    case 'clearProducts':
      return { ...s, products: [], activeGtin: '', intakeMissing: null }
    case 'submitIntake': {
      const missing = missingSources(s)
      if (missing.length) {
        return { ...s, intakeMissing: missing, log: withLog(s, 'People', '00', `Request returned to client – ${missing.length} problem(s): ${missing.join('; ')} (R38)`) }
      }
      const gtins = s.products.map((p) => p.gtin.trim())
      const products = s.products.map((p) => ({ ...p, gtin: p.gtin.trim() }))
      const items: W2State['items'] = {}
      for (const g of gtins) items[g] = s.items[g] ?? newItem()
      const ids = s.retailerIds.length ? s.retailerIds : [s.retailerId!]
      const logs = [
        entry('Unilever', '00', `Request ${s.requestId} for ${s.brand}: ${gtins.length} GTIN(s) × ${ids.length} retailer(s) logged in ACOS (R07)`),
        ...ids.flatMap((id) => gtins.map((g) => entry('Orchestration', '00', `Resolved GTIN ${g} × retailer ${retailerName(id)} (R05)`, g, ids.length > 1 ? retailerName(id) : undefined))),
        entry('Orchestration', '00', 'Sources of truth present: product info, brand guidelines, claims, retailer guidelines per retailer (R38)'),
      ]
      // parked lanes get an item per GTIN too; a lane already past step 00 keeps its place
      const lanes: Record<string, Lane> = {}
      for (const [id, l] of Object.entries(s.lanes)) {
        const li: W2State['items'] = {}
        for (const g of gtins) li[g] = l.items[g] ?? newItem()
        lanes[id] = { ...l, items: li, step: l.step === '00' ? '01' : l.step, reached: l.reached.includes('01') ? l.reached : [...l.reached, '01' as StepId], activeGtin: gtins.includes(l.activeGtin) ? l.activeGtin : gtins[0] }
      }
      return { ...s, products, items, lanes, activeGtin: gtins.includes(s.activeGtin) ? s.activeGtin : gtins[0], intakeMissing: [], step: '01', reached: reach(s, '01'), log: [...logs.reverse(), ...s.log] }
    }
    case 'toggleEnrich': {
      const enrich = { ...s.enrich, [a.source]: a.on }
      return {
        ...s,
        enrich,
        log: withLog(s, 'Orchestration', '03', `${SOURCE_LABELS[a.source]} switched ${a.on ? 'on' : 'off'}${a.on ? '; only a public search phrase leaves this machine' : ''}`),
      }
    }
    case 'retrieved': {
      const cur = itemOf(s, a.gtin)
      const live = a.retrieval.live
      return {
        ...s,
        items: { ...s.items, [a.gtin]: { ...cur, enrichment: { ...cur.enrichment, [a.source]: { retrieval: a.retrieval, recs: a.recs } } } },
        log: withLog(
          s,
          'Orchestration',
          '03',
          live
            ? `${SOURCE_LABELS[a.source]}: live retrieval sent "${a.retrieval.sent}", ${a.retrieval.pages.length} public page(s) read, ${a.recs.length} recommendation(s) found locally`
            : `${SOURCE_LABELS[a.source]}: no live retrieval – ${a.retrieval.note}`,
          a.gtin,
        ),
      }
    }
    case 'reanalysed': {
      const cur = itemOf(s, a.gtin)
      const es = cur.enrichment[a.source]
      if (!es) return s
      return {
        ...s,
        items: { ...s.items, [a.gtin]: { ...cur, enrichment: { ...cur.enrichment, [a.source]: { ...es, recs: a.recs } } } },
        log: withLog(s, 'Orchestration', '03', `${SOURCE_LABELS[a.source]}: the retrieved pages were re-checked against the new baseline on this machine (nothing sent); ${a.recs.length} recommendation(s)`, a.gtin),
      }
    }
    case 'recStatus': {
      const cur = itemOf(s, a.gtin)
      const es = cur.enrichment[a.source]
      if (!es) return s
      const rec = es.recs.find((r) => r.id === a.id)
      // a recommendation the governance screen refused can never be accepted
      if (!rec || (a.status === 'accepted' && rec.blocked)) return s
      const recs = es.recs.map((r) => (r.id === a.id ? { ...r, status: a.status } : r))
      return {
        ...s,
        items: { ...s.items, [a.gtin]: { ...cur, enrichment: { ...cur.enrichment, [a.source]: { ...es, recs } } } },
        log: withLog(s, 'People', '03', `${SOURCE_LABELS[a.source]}: "${rec.term}" ${a.status} by reviewer`, a.gtin),
      }
    }
    case 'setAllRecs': {
      const cur = itemOf(s, a.gtin)
      const es = cur.enrichment[a.source]
      if (!es) return s
      const recs = es.recs.map((r) => (r.blocked && a.status === 'accepted' ? r : { ...r, status: a.status }))
      const n = recs.filter((r) => r.status === a.status).length
      return {
        ...s,
        items: { ...s.items, [a.gtin]: { ...cur, enrichment: { ...cur.enrichment, [a.source]: { ...es, recs } } } },
        log: withLog(s, 'People', '03', `${SOURCE_LABELS[a.source]}: ${n} recommendation(s) ${a.status} by reviewer`, a.gtin),
      }
    }
    case 'generated': {
      const w = writeGenerated(s.items, a.results, laneLabel(s))
      return { ...s, items: w.items, step: '04', reached: reach({ ...s, reached: reach(s, '03') }, '04'), log: [...w.log, ...s.log] }
    }
    case 'generatedLanes': {
      let n = s
      for (const l of a.lanes) {
        if (!n.retailerIds.includes(l.retailer)) continue
        const cur = laneOf(n, l.retailer)
        const w = writeGenerated(cur.items, l.results, n.retailerIds.length > 1 ? retailerName(l.retailer) : undefined)
        const r3 = cur.reached.includes('03') ? cur.reached : [...cur.reached, '03' as StepId]
        n = { ...setLane(n, l.retailer, { items: w.items, step: '04', reached: r3.includes('04') ? r3 : [...r3, '04' as StepId] }), log: [...w.log, ...n.log] }
      }
      return n
    }
    case 'uploadProvider': {
      const items = { ...s.items }
      let log = s.log
      let n = 0
      for (const p of s.products) {
        const cur = itemOf(s, p.gtin)
        if (cur.locked || !ELEMENT_KEYS.some((k) => cur.providerCopy[k]?.trim())) continue
        const c = emptyContent()
        for (const k of ELEMENT_KEYS) {
          const t = cur.providerCopy[k]?.trim() ?? ''
          c[k] = { text: t, sourceRefs: [], action: t ? 'provider' : 'empty' }
        }
        items[p.gtin] = { ...cur, content: c, overrides: [] }
        log = [entry('People', 'B2', 'Analyst uploaded provider copy into ACOS (R18). No content generated; copy goes straight to pre-flight at 04', p.gtin, laneLabel(s)), ...log]
        n++
      }
      if (!n) return s
      return { ...s, items, step: '04', reached: reach({ ...s, reached: reach(s, 'B2') }, '04'), log }
    }
    case 'exception': {
      const g = act(a.gtin)
      const cur = itemOf(s, g)
      const ex = a.on ? [...new Set([...cur.exceptions, a.key])] : cur.exceptions.filter((k) => k !== a.key)
      return { ...s, items: { ...s.items, [g]: { ...cur, exceptions: ex } }, log: withLog(s, 'People', '04', `Claim exception ${a.on ? 'granted' : 'withdrawn'} by reviewer for ${a.key}`, g) }
    }
    case 'edit': {
      let log = s.log
      const { items, changed } = mapItems(s, a.gtins, (cur, g) => {
        if (!cur.content || cur.locked) return null
        const old = cur.content[a.key]
        const overrides = a.mark ? [...new Set([...cur.overrides, a.key])] : cur.overrides.filter((k) => k !== a.key)
        if (old.text === a.text && overrides.length === cur.overrides.length) return null
        log = [entry('People', '06', `Copywriter edited ${a.key}${a.gtins.length > 1 ? ` (applied to ${a.gtins.length} GTINs)` : ''}; validation re-run`, g, laneLabel(s)), ...log]
        return {
          ...cur,
          content: { ...cur.content, [a.key]: { ...old, text: a.text, action: old.action === 'empty' ? ('generated' as const) : old.action } },
          overrides,
          clientConfirmed: false,
          recheck: cur.recheck + 1,
        }
      })
      return changed.length ? { ...s, items, log } : s
    }
    case 'regenerated': {
      const cur = itemOf(s, a.gtin)
      if (!cur.content || cur.locked) return s
      return {
        ...s,
        items: {
          ...s.items,
          [a.gtin]: {
            ...cur,
            content: { ...cur.content, [a.key]: a.piece },
            exceptions: cur.exceptions.filter((k) => k !== a.key),
            overrides: cur.overrides.filter((k) => k !== a.key),
            clientConfirmed: false,
            recheck: cur.recheck + 1,
          },
        },
        log: withLog(s, 'Orchestration', '04', `Regenerated ${a.key} only; the other elements are untouched; checks re-run`, a.gtin),
      }
    }
    case 'comment': {
      const g = act(a.gtin)
      const cur = itemOf(s, g)
      return {
        ...s,
        items: { ...s.items, [g]: { ...cur, comments: [{ id: `c${seq++}`, text: a.text, ts: Date.now() }, ...cur.comments], recheck: cur.recheck + 1, clientConfirmed: false } },
        log: withLog(s, 'People', '06', `Review comment sent back to 05 and re-checked: "${a.text}"`, g),
      }
    }
    case 'sendBack':
      return { ...s, step: a.to, reached: reach(s, a.to), loops: s.loops + 1, log: withLog(s, 'Orchestration', '05', a.why, a.gtin ?? s.activeGtin) }
    case 'approve': {
      let log = s.log
      let warehouse = s.warehouse
      const { items, changed } = mapItems(s, a.gtins, (cur, g) => {
        if (cur.locked || !cur.content) return null
        warehouse = [{ id: `w${seq++}`, label: `${nameOf(s, g)}${laneLabel(s) ? ` · ${laneLabel(s)}` : ''} · version ${cur.version}`, ts: Date.now(), gtin: g }, ...warehouse]
        log = [entry('People', '06', `Version ${cur.version} approved and locked; approved copy kept for reuse`, g, laneLabel(s)), ...log]
        return { ...cur, locked: true }
      })
      return changed.length ? { ...s, items, warehouse, log } : s
    }
    case 'newVersion': {
      const g = act(a.gtin)
      const cur = itemOf(s, g)
      return {
        ...s,
        items: { ...s.items, [g]: { ...cur, version: cur.version + 1, locked: false, clientConfirmed: false, fileReady: false, sent: false } },
        step: '05',
        reached: reach(s, '05'),
        log: withLog(s, 'Orchestration', '06', `Version ${cur.version} stays locked in history; version ${cur.version + 1} opened for changes`, g),
      }
    }
    case 'buildFile': {
      let log = s.log
      const { items, changed } = mapItems(s, a.gtins, (cur, g) => {
        if (!cur.locked || cur.fileReady) return null
        log = [entry('Orchestration', '07', `Retailer file built for version ${cur.version}; origin flag and approval flag set (simulated)`, g, laneLabel(s)), ...log]
        return { ...cur, fileReady: true }
      })
      return changed.length ? { ...s, items, log } : s
    }
    case 'send': {
      let log = s.log
      const { items } = mapItems(s, a.gtins, (cur, g) => {
        if (!cur.locked || !cur.fileReady) return null
        if (cur.sent) {
          log = [entry('Orchestration', '08', 'Duplicate check: this version was already sent – send blocked', g, laneLabel(s)), ...log]
          return null
        }
        log = [entry('Orchestration', '08', `File dropped in Azure Blob (simulated), attempt ${cur.attempts + 1}; duplicate check passed`, g, laneLabel(s)), ...log]
        return { ...cur, sent: true, attempts: cur.attempts + 1, rejection: null }
      })
      return { ...s, items, log }
    }
    case 'reject': {
      const g = act(a.gtin)
      const cur = itemOf(s, g)
      const r = REJECTION_REASONS.find((x) => x.id === a.reason)!
      const log = withLog(s, 'Syndigo', '11', `Rejection (${r.label}) (R29). ${r.routed}`, g)
      const rejection = { reason: r.label, routed: r.routed }
      if (a.reason === 'content') {
        // only this GTIN is reworked; the rest of the group stays sent
        return { ...s, items: { ...s.items, [g]: { ...cur, rejection, sent: false, fileReady: false, locked: false, version: cur.version + 1 } }, activeGtin: g, log, intakeMissing: null, step: '00', reached: reach(s, '00'), loops: s.loops + 1 }
      }
      return { ...s, items: { ...s.items, [g]: { ...cur, rejection, sent: false } }, log }
    }
    case 'reportLive': {
      let log = s.log
      const { items, changed } = mapItems(s, a.gtins, (cur, g) => {
        if (!cur.sent || cur.liveDate) return null
        log = [entry('People', '09', `Weekly report uploaded (R27): listing live ${a.date}`, g, laneLabel(s)), ...log]
        return { ...cur, liveDate: a.date }
      })
      return changed.length ? { ...s, items, log } : s
    }
    case 'reset':
      return initial()
  }
}

const KEY = 'acos-proto-w2-v2'
function load(): W2State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const saved = JSON.parse(raw) as Partial<W2State>
      // saves from before multi-retailer requests have one retailer and no parked lanes
      const retailerIds = saved.retailerIds ?? (saved.retailerId ? [saved.retailerId] : [])
      return { ...initial(), ...saved, retailerIds, lanes: saved.lanes ?? {} }
    }
  } catch {
    /* ignore */
  }
  return initial()
}

export type GtinStatus = 'none' | 'generated' | 'failing' | 'approved' | 'sent' | 'rejected' | 'live'

function statusFrom(it: ItemState | undefined, v: Validation | null | undefined): GtinStatus {
  if (!it?.content) return it?.rejection ? 'rejected' : 'none'
  if (it.liveDate) return 'live'
  if (it.sent) return 'sent'
  if (it.rejection && !it.locked) return 'rejected'
  if (it.locked) return 'approved'
  if (v?.failing) return 'failing'
  return 'generated'
}

/** One retailer lane as the screens see it, whether it is the active one or parked. */
export interface LaneView {
  id: string
  name: string
  agent: string
  active: boolean
  step: StepId
  reached: StepId[]
  retailerText: string
  items: Record<string, ItemState>
  parsedBy: Record<string, ParsedSources>
  validations: Record<string, Validation | null>
  statusOf: (gtin: string) => GtinStatus
  /** total failing checks over the lane's GTINs that have content */
  failCount: number
}

interface Ctx {
  s: W2State
  d: React.Dispatch<W2Action>
  products: ProductRow[]
  activeGtin: string
  activeRow: ProductRow | undefined
  /** state of the active GTIN (an empty item before intake) */
  item: ItemState
  itemOf: (gtin: string) => ItemState
  /** parsed sources of the active GTIN (shared box when there is none) */
  parsed: ParsedSources
  /** parsed shared product info only, for the intake summary */
  sharedParsed: ParsedSources
  parsedFor: (gtin: string) => ParsedSources
  steps: StepId[]
  requiredKeys: ElementKey[]
  validation: Validation | null
  validationFor: (gtin: string) => Validation | null
  statusOf: (gtin: string) => GtinStatus
  /** why this GTIN cannot be approved yet ('' when it can) */
  blockedWhy: (gtin: string) => string
  generating: boolean
  /** 'active': the open GTIN; 'all': every GTIN whose version is not locked. Always the baseline: no enrichment. */
  generate: (mode?: 'active' | 'all') => Promise<void>
  /** which source is being retrieved right now, if any */
  retrieving: EnrichSource | null
  /** run a live public search for the open GTIN and read recommendations off it locally */
  retrieve: (source: EnrichSource) => Promise<void>
  /** rewrite the open GTIN with the accepted recommendations; the baseline package is kept */
  regenerateEnriched: () => Promise<void>
  /** accepted, unblocked terms from every switched-on source for a GTIN */
  acceptedFor: (gtin: string) => AcceptedTerm[]
  /** Rewrites one element of the open GTIN, leaving the rest of the package alone. Resolves to whether the wording changed. */
  regenerateField: (key: ElementKey) => Promise<RegenResult>
  approveAllPassing: () => void
  reset: () => void
  /** every chosen retailer (one lane each); the active one first-class, the rest read from parked state */
  lanesView: LaneView[]
  multi: boolean
  /** writes every unlocked GTIN in every lane with that lane's own guidelines */
  generateAllLanes: () => Promise<void>
  approveAllLanes: () => void
  buildAllLanes: () => void
  sendAllLanes: () => void
}
export interface RegenResult {
  changed: boolean
  /** labels of the checks that failed before and pass now */
  fixed: string[]
  /** checks still failing after the rewrite ("Label: detail") */
  remaining: string[]
}
const C = createContext<Ctx | null>(null)

export function W2Provider({ children }: { children: ReactNode }) {
  const [s, d] = useReducer(reducer, undefined, load)
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(s))
    } catch {
      /* ignore */
    }
  }, [s])

  const retailer = RETAILERS.find((r) => r.id === s.retailerId)
  const products = s.products
  const activeGtin = products.some((p) => p.gtin === s.activeGtin) ? s.activeGtin : (products[0]?.gtin ?? '')
  const activeRow = products.find((p) => p.gtin === activeGtin)

  const common = { brand: s.sources.brand, retailerText: s.sources.retailer, retailerId: s.retailerId ?? 'none', retailerName: retailer?.name ?? 'No retailer' }
  const sharedParsed = useMemo(
    () => parseSources({ productInfo: s.sources.productInfo, claims: s.sources.claims, fallbackName: '', ...common }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.sources, s.retailerId, retailer?.name],
  )
  const parsedBy = useMemo(() => {
    const out: Record<string, ParsedSources> = {}
    for (const p of products) {
      out[p.gtin] = parseSources({ productInfo: resolveFacts(s.sources.productInfo, p), claims: scopeClaims(s.sources.claims, p), fallbackName: p.name, ...common })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, s.sources, s.retailerId, retailer?.name])
  const parsedFor = useCallback((g: string) => parsedBy[g] ?? sharedParsed, [parsedBy, sharedParsed])
  const parsed = parsedFor(activeGtin)

  const steps: StepId[] = useMemo(() => ['00', '01', '02', ...(s.route === 'B' ? (['B1', 'B2'] as StepId[]) : (['03'] as StepId[])), '04', '05', '06', '07', '08', '09', '10'], [s.route])
  const requiredKeys = useMemo(() => (s.workType === 'partial' ? s.partialKeys : ELEMENT_KEYS), [s.workType, s.partialKeys])

  const validations = useMemo(() => {
    const out: Record<string, Validation | null> = {}
    for (const p of products) {
      const it = s.items[p.gtin]
      out[p.gtin] = it?.content ? validate(it.content, parsedBy[p.gtin] ?? sharedParsed, requiredKeys, it.exceptions, { gtin: p.gtin, version: it.version, retailer: retailer?.name ?? null }) : null
    }
    return out
  }, [products, s.items, parsedBy, sharedParsed, requiredKeys, retailer?.name])
  const validationFor = useCallback((g: string) => validations[g] ?? null, [validations])

  const itemFor = useCallback((g: string) => s.items[g] ?? EMPTY_ITEM, [s.items])
  const item = itemFor(activeGtin)

  const blockedWhy = useCallback(
    (g: string) => {
      const it = s.items[g]
      const v = validations[g]
      if (!it?.content || !v) return 'No content package yet.'
      if (v.failing) return `${v.failCount} validation failure(s) remain.`
      if (it.clientRequired && !it.clientConfirmed) return 'Client approval is required and not yet confirmed.'
      return ''
    },
    [s.items, validations],
  )

  const statusOf = useCallback((g: string): GtinStatus => statusFrom(s.items[g], validations[g]), [s.items, validations])

  // every retailer lane; parked lanes are parsed and validated here with their own guidelines
  const lanesView = useMemo<LaneView[]>(() => {
    return s.retailerIds.map((id) => {
      const r = RETAILERS.find((x) => x.id === id)
      if (id === s.retailerId) {
        const failCount = Object.values(validations).reduce((n, v) => n + (v?.failCount ?? 0), 0)
        return { id, name: r?.name ?? id, agent: r?.agent ?? 'Retailer agent', active: true, step: s.step, reached: s.reached, retailerText: s.sources.retailer, items: s.items, parsedBy, validations, statusOf, failCount }
      }
      const l = s.lanes[id] ?? { items: {}, retailerText: r?.guidelines ?? '', retailerFiles: [], step: '00' as StepId, reached: ['00' as StepId], loops: 0, activeGtin: '' }
      const by: Record<string, ParsedSources> = {}
      const vs: Record<string, Validation | null> = {}
      for (const p of products) {
        by[p.gtin] = parseSources({ productInfo: resolveFacts(s.sources.productInfo, p), claims: scopeClaims(s.sources.claims, p), fallbackName: p.name, brand: s.sources.brand, retailerText: l.retailerText, retailerId: id, retailerName: r?.name ?? id })
        const it = l.items[p.gtin]
        vs[p.gtin] = it?.content ? validate(it.content, by[p.gtin], requiredKeys, it.exceptions, { gtin: p.gtin, version: it.version, retailer: r?.name ?? null }) : null
      }
      const failCount = Object.values(vs).reduce((n, v) => n + (v?.failCount ?? 0), 0)
      return { id, name: r?.name ?? id, agent: r?.agent ?? 'Retailer agent', active: false, step: l.step, reached: l.reached, retailerText: l.retailerText, items: l.items, parsedBy: by, validations: vs, statusOf: (g: string) => statusFrom(l.items[g], vs[g]), failCount }
    })
  }, [s.retailerIds, s.retailerId, s.lanes, s.step, s.reached, s.sources, s.items, products, parsedBy, validations, statusOf, requiredKeys])
  const multi = s.retailerIds.length > 1

  const generate = useCallback(
    async (mode: 'active' | 'all' = 'active') => {
      const targets = products.filter((p) => (mode === 'all' || p.gtin === activeGtin) && !s.items[p.gtin]?.locked)
      if (!targets.length) return
      setGenerating(true)
      try {
        const results = await Promise.all(
          targets.map(async (p) => {
            const it = s.items[p.gtin] ?? EMPTY_ITEM
            const src = parsedBy[p.gtin] ?? sharedParsed
            const warehouse = EXISTING_CATALOGUE.find((c) => c.gtin === p.gtin)?.existing ?? {}
            const prior: Partial<Record<ElementKey, string>> = it.content ? Object.fromEntries(ELEMENT_KEYS.map((k) => [k, it.content![k].text])) : warehouse
            const content = await templateAdapter.generate({ sources: src, workType: s.workType ?? 'new', partialKeys: s.partialKeys, existing: prior })
            const counts = { generated: 0, enhanced: 0, kept: 0, empty: 0, provider: 0 }
            for (const k of ELEMENT_KEYS) counts[content[k].action]++
            return {
              gtin: p.gtin,
              content,
              baseline: prior,
              summary: `${retailer?.agent ?? 'Retailer agent'} wrote ${counts.generated} new, ${counts.enhanced} enhanced; ${counts.kept} kept; ${counts.empty} left empty (mock, template-based)`,
            }
          }),
        )
        d({ type: 'generated', results })
        // Pages retrieved before this baseline existed are re-checked against it here, locally:
        // nothing is searched or sent again. A reviewer's accept/reject survives for a term that
        // is still recommended; a term the new baseline already says drops out.
        for (const r of results) {
          const it = s.items[r.gtin]
          for (const source of Object.keys(it?.enrichment ?? {}) as EnrichSource[]) {
            const es = it!.enrichment[source]!
            const prior = new Map(es.recs.map((x) => [x.id, x.status]))
            const recs = analyse({ source, retrieval: es.retrieval, src: parsedBy[r.gtin] ?? sharedParsed, baseline: textOf(r.content) }).map((x) => ({
              ...x,
              status: x.blocked ? ('pending' as const) : (prior.get(x.id) ?? 'pending'),
            }))
            d({ type: 'reanalysed', gtin: r.gtin, source, recs })
          }
        }
      } finally {
        setGenerating(false)
      }
    },
    [products, activeGtin, s.items, s.workType, s.partialKeys, parsedBy, sharedParsed, retailer?.agent],
  )

  const [retrieving, setRetrieving] = useState<EnrichSource | null>(null)

  /** Accepted terms from every source whose toggle is on. A source switched off contributes nothing. */
  const acceptedFor = useCallback(
    (g: string): AcceptedTerm[] => {
      const it = s.items[g]
      if (!it) return []
      return (Object.keys(SOURCE_LABELS) as EnrichSource[]).filter((src) => s.enrich[src]).flatMap((src) => acceptedTerms(it.enrichment[src]?.recs ?? []))
    },
    [s.items, s.enrich],
  )

  /**
   * Retrieve, then analyse. The query is built from public identity only (see publicQuery) and is
   * all that leaves the machine; the comparison against the uploaded sources runs here, locally.
   */
  const retrieve = useCallback(
    async (source: EnrichSource) => {
      const g = activeGtin
      if (!g) return
      setRetrieving(source)
      try {
        const query = publicQuery({ source, brand: s.brand, row: activeRow, src: parsed, retailerId: s.retailerId })
        const retrieval = await liveRetrieval.retrieve({ source, query })
        const it = s.items[g]
        const recs = analyse({ source, retrieval, src: parsed, baseline: textOf(it?.baselinePackage ?? it?.content ?? null) })
        d({ type: 'retrieved', gtin: g, source, retrieval, recs })
      } finally {
        setRetrieving(null)
      }
    },
    [activeGtin, activeRow, parsed, s.brand, s.retailerId, s.items],
  )

  const regenerateEnriched = useCallback(async () => {
    const g = activeGtin
    const it = s.items[g]
    if (!g || !it || it.locked) return
    const accepted = acceptedFor(g)
    if (!accepted.length) return
    setGenerating(true)
    try {
      const src = parsedBy[g] ?? sharedParsed
      const base = it.baselinePackage ?? it.content
      const content = await templateAdapter.generate({
        sources: src,
        workType: s.workType ?? 'new',
        partialKeys: s.partialKeys,
        existing: textOf(base),
        accepted,
      })
      const bySource = (x: EnrichSource) => accepted.filter((a) => a.source === x).length
      d({
        type: 'generated',
        results: [
          {
            gtin: g,
            content,
            baseline: it.baseline,
            enriched: true,
            summary: `${retailer?.agent ?? 'Retailer agent'} rewrote the package with ${accepted.length} accepted recommendation(s) (${bySource('google')} Google, ${bySource('competitor')} competitor); approved sources still govern`,
          },
        ],
      })
    } finally {
      setGenerating(false)
    }
  }, [activeGtin, s.items, s.workType, s.partialKeys, parsedBy, sharedParsed, acceptedFor, retailer?.agent])

  const generateAllLanes = useCallback(async () => {
    setGenerating(true)
    try {
      const lanes = await Promise.all(
        lanesView.map(async (lv) => {
          const targets = products.filter((p) => !lv.items[p.gtin]?.locked)
          const results = await Promise.all(
            targets.map(async (p) => {
              const it = lv.items[p.gtin] ?? EMPTY_ITEM
              const src = lv.parsedBy[p.gtin] ?? sharedParsed
              const warehouse = EXISTING_CATALOGUE.find((c) => c.gtin === p.gtin)?.existing ?? {}
              const prior: Partial<Record<ElementKey, string>> = it.content ? Object.fromEntries(ELEMENT_KEYS.map((k) => [k, it.content![k].text])) : warehouse
              const content = await templateAdapter.generate({ sources: src, workType: s.workType ?? 'new', partialKeys: s.partialKeys, existing: prior })
              const counts = { generated: 0, enhanced: 0, kept: 0, empty: 0, provider: 0 }
              for (const k of ELEMENT_KEYS) counts[content[k].action]++
              return { gtin: p.gtin, content, baseline: prior, summary: `${lv.agent} wrote ${counts.generated} new, ${counts.enhanced} enhanced; ${counts.kept} kept; ${counts.empty} left empty (mock, template-based)` }
            }),
          )
          return { retailer: lv.id, results }
        }),
      )
      d({ type: 'generatedLanes', lanes: lanes.filter((l) => l.results.length) })
    } finally {
      setGenerating(false)
    }
  }, [lanesView, products, s.workType, s.partialKeys, sharedParsed])

  const approveAllLanes = useCallback(() => {
    for (const lv of lanesView) {
      const gtins = products.filter((p) => {
        const it = lv.items[p.gtin]
        const v = lv.validations[p.gtin]
        return !!it?.content && !!v && !it.locked && !v.failing && !(it.clientRequired && !it.clientConfirmed)
      }).map((p) => p.gtin)
      if (gtins.length) d({ type: 'inLane', lane: lv.id, action: { type: 'approve', gtins } })
    }
  }, [lanesView, products])
  const buildAllLanes = useCallback(() => {
    for (const lv of lanesView) {
      const gtins = products.filter((p) => lv.items[p.gtin]?.locked && !lv.items[p.gtin]?.fileReady).map((p) => p.gtin)
      if (gtins.length) d({ type: 'inLane', lane: lv.id, action: { type: 'buildFile', gtins } })
    }
  }, [lanesView, products])
  const sendAllLanes = useCallback(() => {
    for (const lv of lanesView) {
      const gtins = products.filter((p) => lv.items[p.gtin]?.fileReady && !lv.items[p.gtin]?.sent).map((p) => p.gtin)
      if (gtins.length) d({ type: 'inLane', lane: lv.id, action: { type: 'send', gtins } })
    }
  }, [lanesView, products])

  const attempts = useRef<Record<string, number>>({})
  const regenerateField = useCallback(
    async (key: ElementKey) => {
      const it = s.items[activeGtin]
      if (!it?.content || it.locked) return { changed: false, fixed: [], remaining: [] }
      const id = `${activeGtin}:${key}`
      attempts.current[id] = (attempts.current[id] ?? 0) + 1
      const current = Object.fromEntries(ELEMENT_KEYS.map((k) => [k, it.content![k].text])) as Record<ElementKey, string>
      const src = parsedBy[activeGtin] ?? sharedParsed
      const piece = await templateAdapter.regenerateElement({ sources: src, key, current, attempt: attempts.current[id], currentRefs: it.content[key].sourceRefs })
      d({ type: 'regenerated', gtin: activeGtin, key, piece })
      // what was failing before, and what still fails now (the reviewer exception is cleared by a rewrite, so none is applied after)
      const fails = (text: string, ex: ElementKey[]) => checksFor(key, text, src, ex).filter((c) => c.status === 'fail')
      const before = fails(current[key], it.exceptions)
      const after = fails(piece.text, [])
      return {
        changed: piece.text !== current[key],
        fixed: before.filter((b) => !after.some((a) => a.id === b.id)).map((b) => b.label),
        remaining: after.map((a) => `${a.label}: ${a.detail}`),
      }
    },
    [s.items, activeGtin, parsedBy, sharedParsed],
  )

  const approveAllPassing = useCallback(() => {
    d({ type: 'approve', gtins: products.filter((p) => !s.items[p.gtin]?.locked && !blockedWhy(p.gtin)).map((p) => p.gtin) })
  }, [products, s.items, blockedWhy])

  const reset = useCallback(() => {
    localStorage.removeItem(KEY)
    d({ type: 'reset' })
  }, [])

  const value = useMemo(
    () => ({
      s,
      d,
      products,
      activeGtin,
      activeRow,
      item,
      itemOf: itemFor,
      parsed,
      sharedParsed,
      parsedFor,
      steps,
      requiredKeys,
      validation: validations[activeGtin] ?? null,
      validationFor,
      statusOf,
      blockedWhy,
      generating,
      generate,
      retrieving,
      retrieve,
      regenerateEnriched,
      acceptedFor,
      regenerateField,
      approveAllPassing,
      reset,
      lanesView,
      multi,
      generateAllLanes,
      approveAllLanes,
      buildAllLanes,
      sendAllLanes,
    }),
    [s, products, activeGtin, activeRow, item, itemFor, parsed, sharedParsed, parsedFor, steps, requiredKeys, validations, validationFor, statusOf, blockedWhy, generating, generate, retrieving, retrieve, regenerateEnriched, acceptedFor, regenerateField, approveAllPassing, reset, lanesView, multi, generateAllLanes, approveAllLanes, buildAllLanes, sendAllLanes],
  )
  return <C.Provider value={value}>{children}</C.Provider>
}

export function useW2() {
  const c = useContext(C)
  if (!c) throw new Error('W2Provider missing')
  return c
}
