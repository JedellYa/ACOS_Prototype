import { useCallback, useEffect, useRef, useState } from 'react'
import { MockTag } from '../components/MockTag'
import { DEMO_BRAND, RETAILERS } from '../data/sampleDataW2'
import { ACCEPT, importFile } from '../domain/importFile'
import { useW2, type SourceKey } from './store'
import { outlineBtn, primaryBtn } from './ui'
import { useBrands } from './useBrands'

interface LibFile {
  name: string
  size: number
  modified: number
  effective: number
  basis: string
  url: string
}
interface LibCategory {
  category: string
  files: LibFile[]
  latest: string | null
}
interface LibBrand {
  brand: string
  categories: LibCategory[]
}
/** One input (product info, claims, brand, retailer) with the folder it reads from and saves to. */
type Card = LibCategory & { key: string; title?: string; dest?: string; folder: string; /** retailer id when this card is one retailer lane's guidelines */ lane?: string }

const FIELD: Record<string, { field: SourceKey; label: string }> = {
  'product-information': { field: 'productInfo', label: 'Product information' },
  claims: { field: 'claims', label: 'Approved claims' },
  'brand-guidelines': { field: 'brand', label: 'Brand guidelines' },
  'retailer-guidelines': { field: 'retailer', label: 'Retailer guidelines' },
}
const ORDER = Object.keys(FIELD)
const MANUAL = '*manual'
const MAX_BYTES = 60 * 1024 * 1024
const mb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const day = (t: number) => new Date(t).toISOString().slice(0, 10)
type Status = { ok: boolean; text: string }

/** Primary way to fill the sources of truth: pick a brand, take the latest files from its folders, or upload new ones into them. */
export function SourceLibrary() {
  const { s, d, products } = useW2()
  // one guidelines card per chosen retailer (each retailer is its own lane)
  const lanes = s.retailerIds.map((id) => RETAILERS.find((r) => r.id === id)).filter((r): r is (typeof RETAILERS)[number] => !!r)
  const laneText = (id: string) => (id === s.retailerId ? s.sources.retailer : (s.lanes[id]?.retailerText ?? ''))
  const laneFiles = (id: string) => (id === s.retailerId ? s.sourceFiles.retailer : (s.lanes[id]?.retailerFiles ?? []))
  const brands = useBrands()
  // the request's brand picks the folder; the demo brand has none, so its cards are session-only
  const demo = s.brand === DEMO_BRAND
  const brand = demo ? '' : s.brand
  const [lib, setLib] = useState<LibBrand | null>(null)
  const [retRaw, setRet] = useState<Record<string, LibCategory>>({})
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Status[]>([])
  const autoDone = useRef<Record<string, string>>({})
  const keepPick = useRef<Record<string, string[]> | null>(null)
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({})
  const retailerKey = s.retailerIds.join(',')
  const unavailable = brands !== null && brands.length === 0
  const sessionOnly = unavailable || demo

  /** Read one library file into a source box (a retailer lane's guidelines when `lane` is given). */
  const loadOne = useCallback(
    async (f: LibFile, field: SourceKey, label: string, lane?: string): Promise<Status> => {
      if (f.size > MAX_BYTES) return { ok: false, text: `${label}: ${f.name} is ${mb(f.size)}, too large to read in the browser. Upload a smaller export instead.` }
      try {
        const blob = await (await fetch(f.url)).blob()
        const r = await importFile(new File([blob], f.name), field)
        d({ type: 'addFile', key: field, name: f.name, format: r.format, text: r.text, lane })
        return { ok: true, text: `${label}: ${f.name} (${r.format}) loaded.` }
      } catch (e) {
        return { ok: false, text: `${label}: ${f.name}: ${e instanceof Error ? e.message : 'could not be read'}` }
      }
    },
    [d],
  )

  /** List the library folders of the chosen retailers (only `id` when given). */
  const fetchRet = useCallback(
    (id?: string) => {
      const targets = s.retailerIds.map((x) => RETAILERS.find((r) => r.id === x)).filter((r) => r?.library && (!id || r.id === id))
      return Promise.all(
        targets.map((r) =>
          fetch(`/sot/retailers/${encodeURIComponent(r!.library!)}`)
            .then((x) => (x.ok ? x.json() : Promise.reject(new Error('no library'))))
            .then((j: LibCategory) => setRet((p) => ({ ...p, [r!.id]: { category: 'retailer-guidelines', files: j.files, latest: j.latest } })))
            .catch(() => setError('The retailer guideline library is not available here.')),
        ),
      ).then(() => undefined)
    },
    [retailerKey], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const fetchBrand = useCallback(
    (name: string) =>
      fetch(`/sot/${encodeURIComponent(name)}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Could not read the brand folder'))))
        .then((j: LibBrand) => setLib(j))
        .catch((e: Error) => setError(e.message)),
    [],
  )

  // Retailer guidelines are shared by all brands: every chosen library retailer lists its folder, and its latest file loads into its own lane.
  useEffect(() => {
    const missing = s.retailerIds.filter((id) => !retRaw[id] && RETAILERS.find((r) => r.id === id)?.library)
    for (const id of missing) void fetchRet(id)
  }, [retailerKey, fetchRet]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const live = new Set(s.retailerIds)
    for (const k of Object.keys(autoDone.current)) if (!live.has(k)) delete autoDone.current[k]
    for (const r of lanes) {
      const listing = retRaw[r.id]
      if (!listing?.files.length || laneText(r.id).trim()) continue
      const latest = listing.files.find((f) => f.name === listing.latest) ?? listing.files[0]
      // a lane the user loaded or uploaded into by hand is never auto-filled again (clearing it mid-load must not trigger the latest file)
      if (busy || autoDone.current[r.id] === latest.name || autoDone.current[r.id] === MANUAL) continue
      autoDone.current[r.id] = latest.name
      const label = `Retailer guidelines (${r.name})`
      void loadOne(latest, 'retailer', label, r.id).then((res) => setResult((p) => [...p.filter((x) => !x.text.startsWith(label)), res]))
    }
  }, [retRaw, retailerKey, s.sources.retailer, s.lanes, loadOne, busy]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setLib(null)
    setResult([])
    if (brand) void fetchBrand(brand)
  }, [brand, fetchBrand])

  /** The inputs. Product info, claims and brand guidelines come from the brand folder; each chosen retailer has its own guidelines card, always from the shared Retailers folder (never a brand folder). */
  const cards: Card[] = ORDER.flatMap((category): Card[] => {
    if (category === 'retailer-guidelines') {
      return lanes.map((r): Card => {
        const title = `Retailer guidelines · ${r.id === 'baseline' ? 'Generic (all other retailers)' : r.name}`
        const listing = retRaw[r.id]
        if (r.library && listing) return { ...listing, key: `${category}:${r.id}`, lane: r.id, title, dest: `/sot/retailers/${encodeURIComponent(r.library)}/${category}`, folder: `Retailers/${r.library}/${category}` }
        return { category, files: [], latest: null, key: `${category}:${r.id}`, lane: r.id, title, folder: `Retailers/${r.library ?? '(sample retailer, no folder)'}` }
      })
    }
    const c = lib?.categories.find((x) => x.category === category)
    if (c) return [{ ...c, key: category, dest: `/sot/${encodeURIComponent(brand)}/${category}`, folder: `${brand}/${category}` }]
    return sessionOnly ? [{ category, files: [], latest: null, key: category, folder: category }] : []
  })
  const latestOf = (cs: Card[]) => Object.fromEntries(cs.map((c) => [c.key, c.latest ? [c.latest] : []]))
  useEffect(() => {
    const base = latestOf(cards)
    const keep = keepPick.current
    setPicked((cur) => (keep ? { ...base, ...cur, ...keep } : { ...base, ...Object.fromEntries(Object.entries(cur).filter(([k]) => !(k in base) || cards.find((c) => c.key === k)?.files.some((f) => cur[k].includes(f.name)))) }))
    keepPick.current = null
  }, [lib, retRaw, retailerKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const load = async () => {
    setBusy(true)
    const out: Status[] = []
    for (const c of cards) {
      const names = (picked[c.key] ?? []).filter((n) => c.files.some((x) => x.name === n))
      if (!names.length) continue
      const { field, label } = FIELD[c.category]
      if (c.lane) autoDone.current[c.lane] = MANUAL
      d({ type: 'clearSource', key: field, lane: c.lane })
      for (const n of names) out.push(await loadOne(c.files.find((x) => x.name === n)!, field, c.title ?? label, c.lane))
    }
    d({ type: 'log', actor: 'Orchestration', step: '00', text: `Sources of truth pulled from the library (${brand || 'retailer only'}${lanes.length ? `, guidelines for ${lanes.map((r) => r.name).join(', ')}` : ''}): ${out.filter((x) => x.ok).length} file(s) loaded, ${out.filter((x) => !x.ok).length} failed` })
    setResult(out)
    setBusy(false)
  }

  /** Save uploaded files into the card's folder, then use them as that input's source. */
  const upload = async (c: Card, list: FileList | File[]) => {
    const { field, label } = FIELD[c.category]
    if (c.lane) autoDone.current[c.lane] = MANUAL
    setBusy(true)
    const out: Status[] = []
    const saved: string[] = []
    let first = true
    for (const f of Array.from(list)) {
      let name = f.name
      let note = ''
      if (c.dest) {
        try {
          const r = await fetch(`${c.dest}/${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'X-ACOS-Upload': '1', 'Content-Type': 'application/octet-stream' }, body: f })
          const j = (await r.json()) as { name?: string; error?: string }
          if (!r.ok) throw new Error(j.error ?? 'save failed')
          name = j.name ?? f.name
          saved.push(name)
          note = ` saved to ${c.folder}${name !== f.name ? ` as "${name}"` : ''}`
        } catch (e) {
          note = ` NOT saved to the folder (${e instanceof Error ? e.message : 'save failed'}); used for this session only`
        }
      } else note = ' used for this session only (no folder available)'
      if (f.size > MAX_BYTES) {
        out.push({ ok: false, text: `${label}: ${name} is ${mb(f.size)}, too large to read in the browser;${note}.` })
        continue
      }
      try {
        const r = await importFile(f, field)
        if (first) d({ type: 'clearSource', key: field, lane: c.lane })
        first = false
        d({ type: 'addFile', key: field, name, format: r.format, text: r.text, lane: c.lane })
        out.push({ ok: true, text: `${label}: ${name} (${r.format}) loaded;${note}.` })
      } catch (e) {
        out.push({ ok: false, text: `${label}: ${f.name}: ${e instanceof Error ? e.message : 'could not be read'};${note}.` })
      }
    }
    if (saved.length) {
      keepPick.current = { [c.key]: saved }
      if (c.lane) await fetchRet(c.lane)
      else await fetchBrand(brand)
    }
    d({ type: 'log', actor: 'People', step: '00', text: `${out.filter((x) => x.ok).length} ${label.toLowerCase()} file(s) uploaded${saved.length ? ` and saved to ${c.folder}` : ''}` })
    setResult(out)
    setBusy(false)
  }

  const toggle = (key: string, name: string, on: boolean) => setPicked({ ...picked, [key]: on ? [...(picked[key] ?? []), name] : (picked[key] ?? []).filter((x) => x !== name) })
  const total = cards.reduce((n, c) => n + (picked[c.key] ?? []).filter((x) => c.files.some((f) => f.name === x)).length, 0)
  const provided = (c: Card, field: SourceKey) => (c.lane ? !!laneText(c.lane).trim() : !!s.sources[field].trim()) || (field === 'productInfo' && products.length > 0 && products.every((p) => p.facts.trim()))

  return (
    <section aria-label="Source of truth library" className="rounded-lg border-2 border-blue-400 bg-blue-50/60 p-2.5 dark:border-blue-700 dark:bg-blue-950/30">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-sm font-semibold">Source of truth library <MockTag kind="simulated">Local folders</MockTag></h3>
        {s.brand && <span className="text-xs font-medium">Brand: {s.brand}</span>}
      </div>
      <p className="text-[11px] text-slate-600 dark:text-slate-300">
        Latest file per input is ticked (newest date in the file name, else modified date). Upload files to add a new version: they are saved into the folder shown and used right away.
      </p>
      {unavailable && <p role="status" className="mt-1 text-xs text-amber-800 dark:text-amber-300">The source-of-truth library is not available here, so files cannot be saved to folders. Uploads still work for this session.</p>}
      {error && <p role="status" className="mt-1 text-xs text-amber-800 dark:text-amber-300">{error}</p>}
      {!s.brand && <p className="mt-1 text-xs">Choose the request's brand above to see and upload its source files.</p>}
      {demo && <p className="mt-1 text-xs">The demo brand has no library folders: sample GTINs bring their own sample facts and claims, or upload files for this session.</p>}

      {cards.length > 0 && (
        <div className="mt-2 space-y-2">
          <div className="grid gap-2 md:grid-cols-2">
            {cards.map((c) => {
              const { field, label } = FIELD[c.category]
              const ok = provided(c, field)
              const names = (c.lane ? laneFiles(c.lane) : s.sourceFiles[field]).map((f) => f.name)
              const text = c.lane ? laneText(c.lane) : s.sources[field]
              const lineCount = text ? text.split('\n').length : 0
              return (
                <div key={c.key} className="rounded border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <span className="mr-auto text-xs font-semibold">{c.title ?? label}</span>
                    {c.lane && names.length > 0 && <span className="max-w-[16rem] truncate rounded bg-emerald-100 px-1.5 text-[10px] font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" title={names.join(', ')}>Using {names.join(', ')}</span>}
                    <span className={`text-[11px] font-medium ${ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>{ok ? '✓ provided' : '✕ missing'}</span>
                    <button className={outlineBtn + ' !px-2 !py-0.5 !text-[11px]'} disabled={busy} onClick={() => fileInputs.current[c.key]?.click()}>Upload files</button>
                    <input
                      ref={(el) => { fileInputs.current[c.key] = el }}
                      type="file"
                      multiple
                      accept={ACCEPT}
                      className="sr-only"
                      aria-label={`Upload ${c.title ?? label}`}
                      onChange={(e) => {
                        if (e.target.files?.length) void upload(c, e.target.files)
                        e.target.value = ''
                      }}
                    />
                  </div>
                  <p className="mb-0.5 truncate font-mono text-[10px] text-slate-500" title={c.folder}>{c.dest ? `/${c.folder}` : 'no folder (session only)'}</p>
                  {c.files.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No files in this folder yet.</p>
                  ) : (
                    <ul className="max-h-24 space-y-0.5 overflow-y-auto">
                      {c.files.map((f) => (
                        <li key={f.name}>
                          <label className="flex cursor-pointer items-start gap-1.5 text-[11px]">
                            <input type="checkbox" className="mt-0.5" aria-label={f.name} checked={(picked[c.key] ?? []).includes(f.name)} onChange={(e) => toggle(c.key, f.name, e.target.checked)} />
                            <span className="min-w-0">
                              <span className="break-words">{f.name}</span>{' '}
                              {f.name === c.latest && <span className="rounded bg-emerald-100 px-1 text-[10px] font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">Latest</span>}
                              <span className="text-[10px] text-slate-500 dark:text-slate-400"> {day(f.effective)} · {mb(f.size)}</span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                  {lineCount > 0 && (
                    <details className="mt-1 text-[11px]">
                      <summary className="cursor-pointer text-slate-600 dark:text-slate-300">In use: {names.length ? names.join(', ') : 'text added without a file'} ({lineCount} lines)</summary>
                      <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-1.5 font-mono text-[10px] dark:bg-slate-950">{text.slice(0, 4000)}{text.length > 4000 ? '\n…' : ''}</pre>
                    </details>
                  )}
                </div>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className={primaryBtn + ' !px-3 !py-1.5'} disabled={busy || total === 0} onClick={() => void load()}>
              {busy ? 'Reading files…' : `Load ${total} selected file${total === 1 ? '' : 's'}`}
            </button>
            <button className={outlineBtn} disabled={busy} onClick={() => setPicked(latestOf(cards))}>Reset to latest</button>
            <button className={outlineBtn} disabled={busy} onClick={() => { autoDone.current = {}; if (brand) void fetchBrand(brand); void fetchRet() }}>Rescan folders</button>
            <span className="text-[11px] text-slate-500">Loading replaces that input's text.</span>
          </div>
        </div>
      )}
      {result.length > 0 && (
        <ul role="status" className="mt-1.5 space-y-0.5 text-xs">
          {result.map((r) => <li key={r.text} className={r.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>{r.ok ? '✓' : '✕'} {r.text}</li>)}
        </ul>
      )}
    </section>
  )
}
