import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { templateAdapter } from '../adapters/templateGeneration'
import { catalogueBrand, catalogueRow, EXISTING_CATALOGUE, REJECTION_REASONS, RETAILERS } from '../data/sampleDataW2'
import type { ElementKey } from '../domain/types'
import { ELEMENT_KEYS } from '../domain/types'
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
}

/** Everything that belongs to one GTIN: its own content, checks, version, approval and send status. */
export interface ItemState {
  content: ContentW2 | null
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

export interface W2State {
  step: StepId
  reached: StepId[]
  requestId: string
  retailerId: string | null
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
  brand: '',
  products: [],
  items: {},
  activeGtin: '',
  workType: null,
  partialKeys: [],
  sources: { productInfo: '', claims: '', brand: '', retailer: '' },
  sourceFiles: NO_FILES(),
  intakeMissing: null,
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
  | { type: 'addFile'; key: SourceKey; name: string; format: string; text: string }
  | { type: 'removeFile'; key: SourceKey; id: string }
  | { type: 'clearSource'; key: SourceKey }
  | { type: 'go'; step: StepId }
  | { type: 'log'; actor: Actor; step: string; text: string; gtin?: string }
  | { type: 'retailer'; id: string }
  | { type: 'setBrand'; brand: string }
  | { type: 'addProducts'; rows: ProductRow[]; origin: string }
  | { type: 'toggleCatalogue'; gtin: string }
  | { type: 'loadGroup'; gtins: string[] }
  | { type: 'updateProduct'; index: number; patch: Partial<ProductRow> }
  | { type: 'removeProduct'; index: number }
  | { type: 'clearProducts' }
  | { type: 'submitIntake' }
  | { type: 'generated'; results: { gtin: string; content: ContentW2; baseline: Partial<Record<ElementKey, string>>; summary: string }[] }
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
const entry = (actor: Actor, step: string, text: string, gtin?: string): Log => ({ id: `l${Date.now().toString(36)}${seq++}`, ts: Date.now(), actor, step, text, gtin })
const withLog = (s: W2State, actor: Actor, step: string, text: string, gtin?: string): Log[] => [entry(actor, step, text, gtin), ...s.log]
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
  if (!s.sources.retailer.trim()) m.push('Latest retailer guidelines')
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
      const f: SourceFile = { id: `f${Date.now().toString(36)}${seq++}`, name: a.name, format: a.format, text: a.text }
      const cur = s.sources[a.key].trim()
      return {
        ...s,
        sources: { ...s.sources, [a.key]: cur ? `${cur}\n${a.text}` : a.text },
        sourceFiles: { ...s.sourceFiles, [a.key]: [...s.sourceFiles[a.key], f] },
        log: withLog(s, 'Unilever', '00', `Source file received (${a.format}): ${a.name} → ${a.key}`),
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
      return { ...s, sources: { ...s.sources, [a.key]: '' }, sourceFiles: { ...s.sourceFiles, [a.key]: [] } }
    case 'go':
      return { ...s, step: a.step, reached: reach(s, a.step) }
    case 'log':
      return { ...s, log: withLog(s, a.actor, a.step, a.text, a.gtin) }
    case 'retailer': {
      const r = RETAILERS.find((x) => x.id === a.id)!
      return { ...s, retailerId: a.id, sources: { ...s.sources, retailer: r.guidelines }, sourceFiles: { ...s.sourceFiles, retailer: [] }, log: withLog(s, 'Unilever', '00', `Retailer selected: ${r.name}; ${r.library ? 'its latest guidelines are pulled from the Retailers library' : 'its sample guidelines were loaded (replace with the latest version)'}`) }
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
      const retailer = RETAILERS.find((r) => r.id === s.retailerId)?.name
      const logs = [
        entry('Unilever', '00', `Request ${s.requestId} for ${s.brand}: ${gtins.length} GTIN(s) logged in ACOS (R07)`),
        ...gtins.map((g) => entry('Orchestration', '00', `Resolved GTIN ${g} × retailer ${retailer} (R05)`, g)),
        entry('Orchestration', '00', 'Sources of truth present: product info, brand guidelines, claims, retailer guidelines (R38)'),
      ]
      return { ...s, products, items, activeGtin: gtins.includes(s.activeGtin) ? s.activeGtin : gtins[0], intakeMissing: [], step: '01', reached: reach(s, '01'), log: [...logs.reverse(), ...s.log] }
    }
    case 'generated': {
      const items = { ...s.items }
      let log = s.log
      for (const r of a.results) {
        const cur = itemOf(s, r.gtin)
        items[r.gtin] = { ...cur, content: r.content, baseline: r.baseline, exceptions: [], overrides: [], rejection: null }
        log = [entry('Orchestration', '03', `${r.summary} → Content package, version ${cur.version}`, r.gtin), ...log]
      }
      return { ...s, items, step: '04', reached: reach({ ...s, reached: reach(s, '03') }, '04'), log }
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
        log = [entry('People', 'B2', 'Analyst uploaded provider copy into ACOS (R18). No content generated; copy goes straight to pre-flight at 04', p.gtin), ...log]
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
        log = [entry('People', '06', `Copywriter edited ${a.key}${a.gtins.length > 1 ? ` (applied to ${a.gtins.length} GTINs)` : ''}; validation re-run`, g), ...log]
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
        warehouse = [{ id: `w${seq++}`, label: `${nameOf(s, g)} · version ${cur.version}`, ts: Date.now(), gtin: g }, ...warehouse]
        log = [entry('People', '06', `Version ${cur.version} approved and locked; approved copy kept for reuse`, g), ...log]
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
        log = [entry('Orchestration', '07', `Retailer file built for version ${cur.version}; origin flag and approval flag set (simulated)`, g), ...log]
        return { ...cur, fileReady: true }
      })
      return changed.length ? { ...s, items, log } : s
    }
    case 'send': {
      let log = s.log
      const { items } = mapItems(s, a.gtins, (cur, g) => {
        if (!cur.locked || !cur.fileReady) return null
        if (cur.sent) {
          log = [entry('Orchestration', '08', 'Duplicate check: this version was already sent – send blocked', g), ...log]
          return null
        }
        log = [entry('Orchestration', '08', `File dropped in Azure Blob (simulated), attempt ${cur.attempts + 1}; duplicate check passed`, g), ...log]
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
        log = [entry('People', '09', `Weekly report uploaded (R27): listing live ${a.date}`, g), ...log]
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
    if (raw) return { ...initial(), ...JSON.parse(raw) }
  } catch {
    /* ignore */
  }
  return initial()
}

export type GtinStatus = 'none' | 'generated' | 'failing' | 'approved' | 'sent' | 'rejected' | 'live'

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
  /** 'active': the open GTIN; 'all': every GTIN whose version is not locked */
  generate: (mode?: 'active' | 'all') => Promise<void>
  /** Rewrites one element of the open GTIN, leaving the rest of the package alone. Resolves to whether the wording changed. */
  regenerateField: (key: ElementKey) => Promise<RegenResult>
  approveAllPassing: () => void
  reset: () => void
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

  const statusOf = useCallback(
    (g: string): GtinStatus => {
      const it = s.items[g]
      if (!it?.content) return it?.rejection ? 'rejected' : 'none'
      if (it.liveDate) return 'live'
      if (it.sent) return 'sent'
      if (it.rejection && !it.locked) return 'rejected'
      if (it.locked) return 'approved'
      if (validations[g]?.failing) return 'failing'
      return 'generated'
    },
    [s.items, validations],
  )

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
      } finally {
        setGenerating(false)
      }
    },
    [products, activeGtin, s.items, s.workType, s.partialKeys, parsedBy, sharedParsed, retailer?.agent],
  )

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
      regenerateField,
      approveAllPassing,
      reset,
    }),
    [s, products, activeGtin, activeRow, item, itemFor, parsed, sharedParsed, parsedFor, steps, requiredKeys, validations, validationFor, statusOf, blockedWhy, generating, generate, regenerateField, approveAllPassing, reset],
  )
  return <C.Provider value={value}>{children}</C.Provider>
}

export function useW2() {
  const c = useContext(C)
  if (!c) throw new Error('W2Provider missing')
  return c
}
