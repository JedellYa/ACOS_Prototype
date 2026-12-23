import { useCallback, useEffect, useRef, useState } from 'react'
import { MockTag } from '../components/MockTag'
import { RETAILERS } from '../data/sampleDataW2'
import { ACCEPT, importFile } from '../domain/importFile'
import { useW2, type SourceKey } from './store'
import { outlineBtn, primaryBtn } from './ui'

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
type Card = LibCategory & { title?: string; dest?: string; folder: string }

const FIELD: Record<string, { field: SourceKey; label: string }> = {
  'product-information': { field: 'productInfo', label: 'Product information' },
  claims: { field: 'claims', label: 'Approved claims' },
  'brand-guidelines': { field: 'brand', label: 'Brand guidelines' },
  'retailer-guidelines': { field: 'retailer', label: 'Retailer guidelines' },
}
const ORDER = Object.keys(FIELD)
const MAX_BYTES = 60 * 1024 * 1024
const mb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const day = (t: number) => new Date(t).toISOString().slice(0, 10)
type Status = { ok: boolean; text: string }

/** Primary way to fill the sources of truth: pick a brand, take the latest files from its folders, or upload new ones into them. */
export function SourceLibrary() {
  const { s, d, products } = useW2()
  const retailer = RETAILERS.find((r) => r.id === s.retailerId)
  const [brands, setBrands] = useState<string[] | null>(null)
  const [brand, setBrand] = useState('')
  const [lib, setLib] = useState<LibBrand | null>(null)
  const [retRaw, setRet] = useState<(LibCategory & { for: string }) | null>(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Status[]>([])
  const autoDone = useRef('')
  const keepPick = useRef<Record<string, string[]> | null>(null)
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({})
  // a listing only counts for the retailer it was fetched for (it can lag one render behind a retailer change)
  const ret = retRaw && retRaw.for === retailer?.id ? retRaw : null
  const unavailable = brands !== null && brands.length === 0

  /** Read one library file into a source box. */
  const loadOne = useCallback(
    async (f: LibFile, field: SourceKey, label: string): Promise<Status> => {
      if (f.size > MAX_BYTES) return { ok: false, text: `${label}: ${f.name} is ${mb(f.size)}, too large to read in the browser. Upload a smaller export instead.` }
      try {
        const blob = await (await fetch(f.url)).blob()
        const r = await importFile(new File([blob], f.name), field)
        d({ type: 'addFile', key: field, name: f.name, format: r.format, text: r.text })
        return { ok: true, text: `${label}: ${f.name} (${r.format}) loaded.` }
      } catch (e) {
        return { ok: false, text: `${label}: ${f.name}: ${e instanceof Error ? e.message : 'could not be read'}` }
      }
    },
    [d],
  )

  const fetchRet = useCallback(() => {
    if (!retailer?.library) return Promise.resolve()
    return fetch(`/sot/retailers/${encodeURIComponent(retailer.library)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no library'))))
      .then((j: LibCategory) => setRet({ for: retailer.id, category: 'retailer-guidelines', files: j.files, latest: j.latest }))
      .catch(() => setError('The retailer guideline library is not available here.'))
  }, [retailer?.id, retailer?.library]) // eslint-disable-line react-hooks/exhaustive-deps
  const fetchBrand = useCallback(
    (name: string) =>
      fetch(`/sot/${encodeURIComponent(name)}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Could not read the brand folder'))))
        .then((j: LibBrand) => setLib(j))
        .catch((e: Error) => setError(e.message)),
    [],
  )

  // Retailer guidelines are shared by all brands: pick a library retailer and its latest file loads by itself.
  useEffect(() => {
    setRet(null)
    void fetchRet()
  }, [fetchRet])
  useEffect(() => {
    if (!ret?.files.length || !retailer || s.sources.retailer.trim()) return
    const latest = ret.files.find((f) => f.name === ret.latest) ?? ret.files[0]
    const key = `${retailer.id}|${latest.name}`
    if (autoDone.current === key) return
    autoDone.current = key
    void loadOne(latest, 'retailer', `Retailer guidelines (${retailer.name})`).then((r) => setResult((p) => [...p.filter((x) => !x.text.startsWith('Retailer guidelines')), r]))
  }, [ret, retailer, s.sources.retailer, loadOne])

  useEffect(() => {
    fetch('/sot/brands')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('not available'))))
      .then((j: { brands: string[] }) => {
        setBrands(j.brands)
        if (j.brands.length === 1) setBrand(j.brands[0])
      })
      .catch(() => {
        setBrands([])
        setError('The source-of-truth library is not available here, so files cannot be saved to folders. Uploads still work for this session.')
      })
  }, [])
  useEffect(() => {
    setLib(null)
    setResult([])
    if (brand) void fetchBrand(brand)
  }, [brand, fetchBrand])

  /** The four inputs. Product info, claims and brand guidelines come from the brand folder; retailer guidelines always come from the shared Retailers folder (never a brand folder). */
  const cards: Card[] = ORDER.flatMap((category): Card[] => {
    if (category === 'retailer-guidelines') {
      if (!retailer) return []
      if (ret) return [{ ...ret, title: `Retailer guidelines · ${retailer.name}`, dest: `/sot/retailers/${encodeURIComponent(retailer.library!)}/${category}`, folder: `Retailers/${retailer.library}/${category}` }]
      return [{ category, files: [], latest: null, title: `Retailer guidelines · ${retailer.name}`, folder: `Retailers/${retailer.library ?? '(sample retailer, no folder)'}` }]
    }
    const c = lib?.categories.find((x) => x.category === category)
    if (c) return [{ ...c, dest: `/sot/${encodeURIComponent(brand)}/${category}`, folder: `${brand}/${category}` }]
    return unavailable ? [{ category, files: [], latest: null, folder: category }] : []
  })
  const latestOf = (cs: LibCategory[]) => Object.fromEntries(cs.map((c) => [c.category, c.latest ? [c.latest] : []]))
  useEffect(() => {
    const base = latestOf(cards)
    setPicked(keepPick.current ? { ...base, ...keepPick.current } : base)
    keepPick.current = null
  }, [lib, ret]) // eslint-disable-line react-hooks/exhaustive-deps

  const load = async () => {
    setBusy(true)
    const out: Status[] = []
    for (const c of cards) {
      const names = picked[c.category] ?? []
      if (!names.length) continue
      const { field, label } = FIELD[c.category]
      d({ type: 'clearSource', key: field })
      for (const n of names) out.push(await loadOne(c.files.find((x) => x.name === n)!, field, c.title ?? label))
    }
    d({ type: 'log', actor: 'Orchestration', step: '00', text: `Sources of truth pulled from the library (${brand || 'retailer only'}${ret ? `, ${retailer!.name} guidelines` : ''}): ${out.filter((x) => x.ok).length} file(s) loaded, ${out.filter((x) => !x.ok).length} failed` })
    setResult(out)
    setBusy(false)
  }

  /** Save uploaded files into the card's folder, then use them as that input's source. */
  const upload = async (c: Card, list: FileList | File[]) => {
    const { field, label } = FIELD[c.category]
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
        if (first) d({ type: 'clearSource', key: field })
        first = false
        d({ type: 'addFile', key: field, name, format: r.format, text: r.text })
        out.push({ ok: true, text: `${label}: ${name} (${r.format}) loaded;${note}.` })
      } catch (e) {
        out.push({ ok: false, text: `${label}: ${f.name}: ${e instanceof Error ? e.message : 'could not be read'};${note}.` })
      }
    }
    if (saved.length) {
      keepPick.current = { [c.category]: saved }
      if (c.dest?.startsWith('/sot/retailers/')) await fetchRet()
      else await fetchBrand(brand)
    }
    d({ type: 'log', actor: 'People', step: '00', text: `${out.filter((x) => x.ok).length} ${label.toLowerCase()} file(s) uploaded${saved.length ? ` and saved to ${c.folder}` : ''}` })
    setResult(out)
    setBusy(false)
  }

  const toggle = (cat: string, name: string, on: boolean) => setPicked({ ...picked, [cat]: on ? [...(picked[cat] ?? []), name] : (picked[cat] ?? []).filter((x) => x !== name) })
  const total = cards.reduce((n, c) => n + (picked[c.category] ?? []).filter((x) => c.files.some((f) => f.name === x)).length, 0)
  const provided = (field: SourceKey) => !!s.sources[field].trim() || (field === 'productInfo' && products.length > 0 && products.every((p) => p.facts.trim()))

  return (
    <section aria-label="Source of truth library" className="rounded-lg border-2 border-blue-400 bg-blue-50/60 p-2.5 dark:border-blue-700 dark:bg-blue-950/30">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-sm font-semibold">Source of truth library <MockTag kind="simulated">Local folders</MockTag></h3>
        {brands && brands.length > 0 && (
          <label className="flex items-center gap-1 text-xs font-medium">
            Brand
            <select aria-label="Brand" value={brand} onChange={(e) => setBrand(e.target.value)} className="rounded border border-slate-300 bg-white px-1 py-0.5 text-sm dark:border-slate-600 dark:bg-slate-900">
              <option value="">Choose a brand…</option>
              {brands.map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
        )}
      </div>
      <p className="text-[11px] text-slate-600 dark:text-slate-300">
        Latest file per input is ticked (newest date in the file name, else modified date). Upload files to add a new version: they are saved into the folder shown and used right away.
      </p>
      {error && <p role="status" className="mt-1 text-xs text-amber-800 dark:text-amber-300">{error}</p>}
      {brands && brands.length > 0 && !brand && cards.length === 0 && <p className="mt-1 text-xs">Choose a brand to see and upload its source files.</p>}

      {cards.length > 0 && (
        <div className="mt-2 space-y-2">
          <div className="grid gap-2 md:grid-cols-2">
            {cards.map((c) => {
              const { field, label } = FIELD[c.category]
              const ok = provided(field)
              const names = s.sourceFiles[field].map((f) => f.name)
              const lineCount = s.sources[field] ? s.sources[field].split('\n').length : 0
              return (
                <div key={c.category} className="rounded border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <span className="mr-auto text-xs font-semibold">{c.title ?? label}</span>
                    <span className={`text-[11px] font-medium ${ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>{ok ? '✓ provided' : '✕ missing'}</span>
                    <button className={outlineBtn + ' !px-2 !py-0.5 !text-[11px]'} disabled={busy} onClick={() => fileInputs.current[c.category]?.click()}>Upload files</button>
                    <input
                      ref={(el) => { fileInputs.current[c.category] = el }}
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
                            <input type="checkbox" className="mt-0.5" aria-label={f.name} checked={(picked[c.category] ?? []).includes(f.name)} onChange={(e) => toggle(c.category, f.name, e.target.checked)} />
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
                      <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-1.5 font-mono text-[10px] dark:bg-slate-950">{s.sources[field].slice(0, 4000)}{s.sources[field].length > 4000 ? '\n…' : ''}</pre>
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
            <button className={outlineBtn} disabled={busy} onClick={() => { autoDone.current = ''; if (brand) void fetchBrand(brand); void fetchRet() }}>Rescan folders</button>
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
