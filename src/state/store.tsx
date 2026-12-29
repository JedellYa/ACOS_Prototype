import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react'
import { adapter } from '../adapters/generation'
import { CLAIMS, GUIDELINES, PRODUCTS, RETAILER_IMAGE_SPEC, RETAILER_RULES } from '../data/sampleData'
import { checkElement, hasFail } from '../domain/rules'
import { cloneElements } from '../domain/versions'
import type { AssetRequest, AuditEntry, ElementKey, Elements, GeneratedContent, Role, Version } from '../domain/types'
import { ELEMENT_KEYS, ELEMENT_LABELS } from '../domain/types'

export type StepNo = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8
export type View = StepNo | 'arch'

export interface State {
  view: View
  productId: string | null
  retailer: string
  role: Role
  theme: 'light' | 'dark'
  elements: Elements | null
  versions: Version[]
  audit: AuditEntry[]
  regen: Partial<Record<ElementKey, number>>
  packageApproval: { by: Role; ts: number } | null
  highlight: string[]
  handoffDone: boolean
  /** MOCKED GCOS image supply request; null until one is raised */
  asset: AssetRequest | null
}

const initial = (theme: 'light' | 'dark' = 'light'): State => ({
  view: 1,
  productId: null,
  retailer: 'Amazon-style (sample rules)',
  role: 'Creator',
  theme,
  elements: null,
  versions: [],
  audit: [],
  regen: {},
  packageApproval: null,
  highlight: [],
  handoffDone: false,
  asset: null,
})

export type Action =
  | { type: 'view'; view: View }
  | { type: 'product'; id: string }
  | { type: 'role'; role: Role }
  | { type: 'theme' }
  | { type: 'highlight'; refs: string[] }
  | { type: 'applyGenerated'; content: Partial<GeneratedContent>; label: string; note: string; all?: boolean }
  | { type: 'edit'; key: ElementKey; text: string }
  | { type: 'note'; key: ElementKey; note: string }
  | { type: 'lock'; key: ElementKey }
  | { type: 'approveElement'; key: ElementKey }
  | { type: 'approveAll' }
  | { type: 'withdrawElement'; key: ElementKey }
  | { type: 'requestAsset' }
  | { type: 'deliverAsset' }
  | { type: 'cancelAsset' }
  | { type: 'reviewAsset' }
  | { type: 'unreviewAsset' }
  | { type: 'approveAsset' }
  | { type: 'withdrawAsset' }
  | { type: 'approvePackage' }
  | { type: 'withdrawPackage' }
  | { type: 'saveVersion'; note: string }
  | { type: 'restore'; id: string }
  | { type: 'handoff' }
  | { type: 'bumpRegen'; key: ElementKey }
  | { type: 'reset'; theme: 'light' | 'dark' }

let seq = 0
const uid = (p: string) => `${p}${Date.now().toString(36)}${seq++}`

/** small deterministic hash, used only to invent a stable mock asset id */
function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return h
}

function log(s: State, action: string, detail: string): AuditEntry[] {
  return [{ id: uid('a'), ts: Date.now(), role: s.role, action, detail }, ...s.audit]
}

function snapshot(s: State, elements: Elements, note: string): Version[] {
  const v: Version = {
    id: uid('v'),
    n: s.versions.length + 1,
    elements: cloneElements(elements),
    author: s.role,
    note,
    ts: Date.now(),
  }
  return [...s.versions, v]
}

const emptyEl = (key: ElementKey) => ({ key, text: '', sourceRefs: [], locked: false, approved: false })

export function failingFor(elements: Elements, key: ElementKey) {
  return hasFail(checkElement(key, elements[key].text, RETAILER_RULES, CLAIMS, GUIDELINES))
}

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'view':
      return { ...s, view: a.view, highlight: [] }
    case 'product':
      if (s.productId === a.id) return s
      return { ...initial(s.theme), view: s.view, role: s.role, productId: a.id, audit: [{ id: uid('a'), ts: Date.now(), role: s.role, action: 'Product selected', detail: PRODUCTS.find((p) => p.id === a.id)?.name ?? a.id }] }
    case 'role':
      return { ...s, role: a.role, audit: log({ ...s, role: a.role }, 'Role switched', `Now acting as ${a.role} (demo role switch, no real sign-in)`) }
    case 'theme':
      return { ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }
    case 'highlight':
      return { ...s, highlight: a.refs }
    case 'applyGenerated': {
      const base: Elements = s.elements ? cloneElements(s.elements) : (Object.fromEntries(ELEMENT_KEYS.map((k) => [k, emptyEl(k)])) as unknown as Elements)
      const skipped: string[] = []
      let touched = 0
      for (const k of ELEMENT_KEYS) {
        const piece = a.content[k]
        if (!piece) continue
        if (base[k].locked || base[k].approved) {
          skipped.push(ELEMENT_LABELS[k])
          continue
        }
        base[k] = { ...base[k], text: piece.text, sourceRefs: piece.sourceRefs, approved: false }
        touched++
      }
      if (!touched) {
        return { ...s, audit: log(s, a.label, `Nothing changed – skipped (locked/approved): ${skipped.join(', ')}`) }
      }
      const detail = a.note + (skipped.length ? ` · Skipped locked/approved: ${skipped.join(', ')}` : '')
      return {
        ...s,
        elements: base,
        packageApproval: null,
        versions: snapshot(s, base, a.note),
        audit: log(s, a.label, detail),
        view: a.all && s.view === 4 ? 5 : s.view,
      }
    }
    case 'edit': {
      if (!s.elements) return s
      const el = s.elements[a.key]
      if (el.locked || el.text === a.text) return s
      const withdrew = el.approved
      const elements = { ...s.elements, [a.key]: { ...el, text: a.text, approved: false } }
      // The image brief carries the title, so editing the title un-approves the image too.
      const dropsImage = a.key === 'title' && !!(s.asset?.reviewed || s.asset?.approved)
      return {
        ...s,
        elements,
        packageApproval: null,
        asset: dropsImage ? { ...s.asset!, reviewed: false, reviewedBy: null, approved: false, approvedBy: null } : s.asset,
        audit: log(
          s,
          'Element edited',
          `${ELEMENT_LABELS[a.key]}${withdrew ? ' · approval of this element withdrawn' : ''}${s.packageApproval ? ' · package approval withdrawn' : ''}${dropsImage ? ' · image review and approval withdrawn (the brief carries the title)' : ''}`,
        ),
      }
    }
    case 'note': {
      if (!s.elements) return s
      const elements = { ...s.elements, [a.key]: { ...s.elements[a.key], note: a.note } }
      return { ...s, elements, audit: log(s, 'Source note added', `${ELEMENT_LABELS[a.key]}: ${a.note}`) }
    }
    case 'lock': {
      if (!s.elements) return s
      const el = s.elements[a.key]
      return { ...s, elements: { ...s.elements, [a.key]: { ...el, locked: !el.locked } }, audit: log(s, el.locked ? 'Element unlocked' : 'Element locked', ELEMENT_LABELS[a.key]) }
    }
    case 'approveElement': {
      if (!s.elements || failingFor(s.elements, a.key)) return s
      const el = s.elements[a.key]
      return { ...s, elements: { ...s.elements, [a.key]: { ...el, approved: true } }, audit: log(s, 'Element approved', ELEMENT_LABELS[a.key]) }
    }
    case 'approveAll': {
      // Reviewer-only bulk approval. Deliberately strict: it is refused outright
      // while any element still fails a check, so nothing is approved by halves.
      if (!s.elements || s.role !== 'Reviewer') return s
      const blocked = ELEMENT_KEYS.filter((k) => failingFor(s.elements!, k))
      if (blocked.length) return s
      const pending = ELEMENT_KEYS.filter((k) => !s.elements![k].approved)
      // A delivered image is part of what the Reviewer signs off, not a separate errand.
      const imagePending = !!s.asset && s.asset.status === 'delivered' && !s.asset.reviewed
      if (!pending.length && !imagePending) return s
      const elements = cloneElements(s.elements)
      for (const k of pending) elements[k] = { ...elements[k], approved: true }
      const parts = [...pending.map((k) => ELEMENT_LABELS[k]), ...(imagePending ? [`image ${s.asset!.assetId ?? ''} (reviewed)`.trim()] : [])]
      return {
        ...s,
        elements,
        asset: imagePending ? { ...s.asset!, reviewed: true, reviewedBy: s.role } : s.asset,
        audit: log(s, 'All items approved', `${parts.length} item(s) approved together: ${parts.join(', ')}`),
      }
    }
    case 'withdrawElement': {
      if (!s.elements) return s
      const el = s.elements[a.key]
      return { ...s, packageApproval: null, elements: { ...s.elements, [a.key]: { ...el, approved: false } }, audit: log(s, 'Approval withdrawn', ELEMENT_LABELS[a.key]) }
    }
    case 'approvePackage': {
      if (!s.elements) return s
      const ok = ELEMENT_KEYS.every((k) => s.elements![k].approved && !failingFor(s.elements!, k))
      // A delivered image is part of the package: it has to be signed off too.
      const imageOk = !s.asset || s.asset.status !== 'delivered' || s.asset.approved
      if (!ok || !imageOk || s.role !== 'Approver') return s
      return {
        ...s,
        packageApproval: { by: s.role, ts: Date.now() },
        audit: log(s, 'Package approved', `All elements approved and all checks passing${s.asset?.approved ? `; image ${s.asset.assetId ?? ''} approved` : '; no image in this package'}`),
      }
    }
    case 'withdrawPackage':
      return { ...s, packageApproval: null, handoffDone: false, audit: log(s, 'Package approval withdrawn', 'Manual withdrawal') }
    case 'saveVersion': {
      if (!s.elements) return s
      return { ...s, versions: snapshot(s, s.elements, a.note || 'Manual save'), audit: log(s, 'Version saved', a.note || 'Manual save') }
    }
    case 'restore': {
      const v = s.versions.find((x) => x.id === a.id)
      if (!v || !s.elements) return s
      const next = cloneElements(s.elements)
      const skipped: string[] = []
      for (const k of ELEMENT_KEYS) {
        if (next[k].locked || next[k].approved) {
          if (next[k].text !== v.elements[k].text) skipped.push(ELEMENT_LABELS[k])
          continue
        }
        next[k] = { ...next[k], text: v.elements[k].text, sourceRefs: v.elements[k].sourceRefs, approved: false }
      }
      const note = `Restored version ${v.n}`
      return {
        ...s,
        elements: next,
        packageApproval: null,
        versions: snapshot(s, next, note),
        audit: log(s, 'Version restored', note + (skipped.length ? ` · Skipped locked/approved: ${skipped.join(', ')}` : '')),
      }
    }
    case 'requestAsset': {
      if (!s.elements || s.asset) return s
      const asset: AssetRequest = {
        id: uid('img'),
        status: 'requested',
        assetId: null,
        requestedAt: Date.now(),
        deliveredAt: null,
        by: s.role,
        spec: { ...RETAILER_IMAGE_SPEC },
        titleAtRequest: s.elements.title.text,
        reviewed: false,
        reviewedBy: null,
        approved: false,
        approvedBy: null,
      }
      return { ...s, asset, audit: log(s, 'Image requested from GCOS (simulated)', `Brief raised for ${RETAILER_IMAGE_SPEC.retailer} · ${RETAILER_IMAGE_SPEC.aspect} · ${RETAILER_IMAGE_SPEC.px}px – nothing was sent; GCOS is not integrated`) }
    }
    case 'deliverAsset': {
      if (!s.asset || s.asset.status === 'delivered') return s
      const assetId = `TAB-${String(Math.abs(hash(s.asset.id)) % 90000 + 10000)}`
      return {
        ...s,
        asset: { ...s.asset, status: 'delivered', assetId, deliveredAt: Date.now() },
        audit: log(s, 'Image delivered by GCOS (simulated)', `Mock asset ${assetId} placed in the image slot – no real asset exists`),
      }
    }
    case 'cancelAsset':
      if (!s.asset) return s
      return { ...s, asset: null, audit: log(s, 'Image request cancelled', 'GCOS request withdrawn (simulated)') }
    case 'reviewAsset': {
      // First hand: the Reviewer checks the image against the approved copy.
      if (!s.asset || s.asset.status !== 'delivered' || s.asset.reviewed) return s
      if (s.role !== 'Reviewer') return s
      return {
        ...s,
        asset: { ...s.asset, reviewed: true, reviewedBy: s.role },
        audit: log(s, 'Image reviewed', `${s.asset.assetId ?? 'asset'} checked against the copy; now waiting on the Approver`),
      }
    }
    case 'unreviewAsset': {
      // Pulling the review also pulls anything built on top of it.
      if (!s.asset || !s.asset.reviewed) return s
      return {
        ...s,
        asset: { ...s.asset, reviewed: false, reviewedBy: null, approved: false, approvedBy: null },
        packageApproval: null,
        audit: log(s, 'Image review withdrawn', `${s.asset.assetId ?? 'asset'}${s.asset.approved ? ' · approval withdrawn with it' : ''}`),
      }
    }
    case 'approveAsset': {
      // Second hand: the Approver, and only on an image somebody has reviewed.
      if (!s.asset || s.asset.status !== 'delivered' || s.asset.approved) return s
      if (s.role !== 'Approver' || !s.asset.reviewed) return s
      return {
        ...s,
        asset: { ...s.asset, approved: true, approvedBy: s.role },
        audit: log(s, 'Image approved', `${s.asset.assetId ?? 'asset'} approved (reviewed by ${s.asset.reviewedBy})`),
      }
    }
    case 'withdrawAsset': {
      if (!s.asset || !s.asset.approved) return s
      return {
        ...s,
        asset: { ...s.asset, approved: false, approvedBy: null },
        packageApproval: null,
        audit: log(s, 'Image approval withdrawn', s.asset.assetId ?? 'asset'),
      }
    }
    case 'bumpRegen':
      return { ...s, regen: { ...s.regen, [a.key]: (s.regen[a.key] ?? 0) + 1 } }
    case 'handoff':
      return { ...s, handoffDone: true, audit: log(s, 'Handoff prepared (simulated)', 'Nothing was sent anywhere – GCOS/TAP/syndication are not implemented in this demo') }
    case 'reset':
      return initial(a.theme)
  }
}

const KEY = 'acos-proto-v1'
function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...initial(), ...JSON.parse(raw), highlight: [] }
  } catch {
    /* ignore */
  }
  const prefersDark = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches
  return initial(prefersDark ? 'dark' : 'light')
}

interface Ctx {
  state: State
  dispatch: React.Dispatch<Action>
  busy: Set<ElementKey | 'all'>
  generateAll: () => Promise<void>
  regenerate: (key: ElementKey, instruction?: string) => Promise<void>
  /** MOCKED: raises the GCOS brief, then "delivers" after a short fake delay */
  requestImage: () => Promise<void>
  assetBusy: boolean
  reset: () => void
}
const StoreCtx = createContext<Ctx | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load)
  const [busy, setBusy] = useState<Set<ElementKey | 'all'>>(new Set())

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      /* ignore */
    }
    document.documentElement.classList.toggle('dark', state.theme === 'dark')
  }, [state])

  const mark = (k: ElementKey | 'all', on: boolean) =>
    setBusy((b) => {
      const n = new Set(b)
      if (on) n.add(k)
      else n.delete(k)
      return n
    })

  const baseInput = useCallback(() => {
    const product = PRODUCTS.find((p) => p.id === state.productId)!
    return { product, claims: CLAIMS, guidelines: GUIDELINES, rules: RETAILER_RULES, retailer: state.retailer }
  }, [state.productId, state.retailer])

  const generateAll = useCallback(async () => {
    mark('all', true)
    try {
      const content = await adapter.generateContent({ ...baseInput(), attempt: state.elements ? 1 : 0 })
      dispatch({
        type: 'applyGenerated',
        content,
        label: 'Generated (mock)',
        note: state.elements ? 'Regenerated whole package (mock)' : 'First draft generated (mock)',
        all: true,
      })
    } finally {
      mark('all', false)
    }
  }, [baseInput, state.elements])

  const regenerate = useCallback(
    async (key: ElementKey, instruction?: string) => {
      mark(key, true)
      try {
        const attempt = (state.regen[key] ?? 0) + (instruction ? 0 : 1)
        const content = await adapter.generateContent({
          ...baseInput(),
          keys: [key],
          attempt,
          instruction,
          currentText: state.elements?.[key].text,
        })
        dispatch({
          type: 'applyGenerated',
          content,
          label: instruction ? 'Section rewritten (mock)' : 'Element regenerated (mock)',
          note: `${ELEMENT_LABELS[key]} ${instruction ? `rewritten: "${instruction}"` : 'regenerated'} – other elements untouched`,
        })
        if (!instruction) dispatch({ type: 'bumpRegen', key })
      } finally {
        mark(key, false)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseInput, state.regen, state.elements],
  )

  const [assetBusy, setAssetBusy] = useState(false)
  const requestImage = useCallback(async () => {
    setAssetBusy(true)
    dispatch({ type: 'requestAsset' })
    try {
      await new Promise((r) => setTimeout(r, 1600))
      dispatch({ type: 'deliverAsset' })
    } finally {
      setAssetBusy(false)
    }
  }, [])

  const reset = useCallback(() => {
    localStorage.removeItem(KEY)
    dispatch({ type: 'reset', theme: state.theme })
  }, [state.theme])

  const value = useMemo(
    () => ({ state, dispatch, busy, generateAll, regenerate, requestImage, assetBusy, reset }),
    [state, busy, generateAll, regenerate, requestImage, assetBusy, reset],
  )
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

export function useStore() {
  const c = useContext(StoreCtx)
  if (!c) throw new Error('StoreProvider missing')
  return c
}


