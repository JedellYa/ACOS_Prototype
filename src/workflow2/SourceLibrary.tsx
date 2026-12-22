import { useCallback, useEffect, useRef, useState } from 'react'
import { MockTag } from '../components/MockTag'
import { RETAILERS } from '../data/sampleDataW2'
import { importFile } from '../domain/importFile'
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

const FIELD: Record<string, { field: SourceKey; label: string }> = {
  'product-information': { field: 'productInfo', label: 'Product information' },
  claims: { field: 'claims', label: 'Approved claims' },
  'brand-guidelines': { field: 'brand', label: 'Brand guidelines' },
  'retailer-guidelines': { field: 'retailer', label: 'Retailer guidelines' },
}
const MAX_BYTES = 60 * 1024 * 1024
const mb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const day = (t: number) => new Date(t).toISOString().slice(0, 10)

/** Primary way to fill the sources of truth: pick a brand, take the latest files from its library folders. */
export function SourceLibrary() {
  const { s, d } = useW2()
  const retailer = RETAILERS.find((r) => r.id === s.retailerId)
  const [brands, setBrands] = useState<string[] | null>(null)
  const [brand, setBrand] = useState('')
  const [lib, setLib] = useState<LibBrand | null>(null)
  const [retRaw, setRet] = useState<(LibCategory & { for: string }) | null>(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string }[]>([])
  const autoDone = useRef('')
  // a listing only counts for the retailer it was fetched for (it can lag one render behind a retailer change)
  const ret = retRaw && retRaw.for === retailer?.id ? retRaw : null

  /** Read one library file into a source box. Returns a status line. */
  const loadOne = useCallback(
    async (f: LibFile, field: SourceKey, label: string) => {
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

  // Retailer guidelines are shared by all brands: pick a library retailer and its latest file loads by itself.
  useEffect(() => {
    setRet(null)
    if (!retailer?.library) return
    fetch(`/sot/retailers/${encodeURIComponent(retailer.library)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no library'))))
      .then((j: { files: LibFile[]; latest: string | null }) => setRet({ for: retailer.id, category: 'retailer-guidelines', files: j.files, latest: j.latest }))
      .catch(() => setError('The retailer guideline library is not available here. Upload the retailer guidelines below.'))
  }, [retailer?.id, retailer?.library]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ret?.files.length || !retailer || s.sources.retailer.trim()) return
    const key = `${retailer.id}|${ret.files[0].name}`
    if (autoDone.current === key) return
    autoDone.current = key
    void loadOne(ret.files[0], 'retailer', `Retailer guidelines (${retailer.name})`).then((r) => setResult((p) => [...p.filter((x) => !x.text.startsWith('Retailer guidelines')), r]))
  }, [ret, retailer, s.sources.retailer, loadOne])

  useEffect(() => {
    fetch('/sot/brands')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('not available'))))
      .then((j: { brands: string[] }) => {
        setBrands(j.brands)
        if (j.brands.length === 1) setBrand(j.brands[0])
      })
      .catch(() => setError('The source-of-truth library is not available here. Use the upload boxes below.'))
  }, [])

  /** The cards shown: the brand's four folders, with the retailer card replaced by the retailer library when one is picked. */
  const cards: (LibCategory & { title?: string })[] = lib
    ? lib.categories.map((c) => (c.category === 'retailer-guidelines' && ret ? { ...ret, title: `Retailer guidelines · ${retailer!.name}` } : c))
    : ret
      ? [{ ...ret, title: `Retailer guidelines · ${retailer!.name}` }]
      : []
  const latestOf = (cs: LibCategory[]) => Object.fromEntries(cs.map((c) => [c.category, c.latest ? [c.latest] : []]))
  useEffect(() => setPicked(latestOf(cards)), [lib, ret]) // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(
    (name: string) => {
      setResult([])
      fetch(`/sot/${encodeURIComponent(name)}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Could not read the brand folder'))))
        .then((j: LibBrand) => setLib(j))
        .catch((e: Error) => setError(e.message))
    },
    [],
  )
  useEffect(() => {
    if (brand) refresh(brand)
    else setLib(null)
  }, [brand, refresh])

  const load = async () => {
    if (!cards.length) return
    setBusy(true)
    const out: { ok: boolean; text: string }[] = []
    for (const c of cards) {
      const names = picked[c.category] ?? []
      if (!names.length) continue
      const { field, label } = FIELD[c.category]
      d({ type: 'clearSource', key: field })
      for (const n of names) out.push(await loadOne(c.files.find((x) => x.name === n)!, field, c.title ?? label))
    }
    d({ type: 'log', actor: 'Orchestration', step: '00', text: `Sources of truth pulled from the library (${lib ? lib.brand : 'retailer only'}${ret ? `, ${retailer!.name} guidelines` : ''}): ${out.filter((x) => x.ok).length} file(s) loaded, ${out.filter((x) => !x.ok).length} failed` })
    setResult(out)
    setBusy(false)
  }

  const toggle = (cat: string, name: string, on: boolean) => setPicked({ ...picked, [cat]: on ? [...(picked[cat] ?? []), name] : (picked[cat] ?? []).filter((x) => x !== name) })
  const total = Object.values(picked).reduce((n, a) => n + a.length, 0)

  return (
    <section aria-label="Source of truth library" className="rounded-lg border-2 border-blue-400 bg-blue-50/60 p-3 dark:border-blue-700 dark:bg-blue-950/30">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-sm font-semibold">Source of truth library <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">Primary</span> <MockTag kind="simulated">Local folders</MockTag></h3>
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
      <p className="text-xs text-slate-600 dark:text-slate-300">
        Pulls the latest source-of-truth files for a brand from its folders (<span className="font-mono">Brand/product-information, claims, brand-guidelines, retailer-guidelines</span>). “Latest” is the file with the newest date written in its name (e.g. SIGNED 02.18.2025); files without a date rank after those, by modified date. If the brand is not here, use the upload boxes below.
      </p>
      {error && <p role="status" className="mt-1 text-xs text-amber-800 dark:text-amber-300">{error}</p>}
      {brands && brands.length === 0 && <p className="mt-1 text-xs">No brand folders found.</p>}

      {cards.length > 0 && (
        <div className="mt-2 space-y-2">
          <div className="grid gap-2 md:grid-cols-2">
            {cards.map((c) => (
              <div key={c.category} className="rounded border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-1 text-xs font-semibold">{c.title ?? FIELD[c.category].label} <span className="font-mono font-normal text-slate-500">/{c.title ? `Retailers/${retailer!.library}/` : ''}{c.category}</span></div>
                {c.files.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No files in this folder yet. Use the upload box below.</p>
                ) : (
                  <ul className="space-y-0.5">
                    {c.files.map((f) => (
                      <li key={f.name}>
                        <label className="flex cursor-pointer items-start gap-1.5 text-xs">
                          <input type="checkbox" className="mt-0.5" aria-label={f.name} checked={(picked[c.category] ?? []).includes(f.name)} onChange={(e) => toggle(c.category, f.name, e.target.checked)} />
                          <span className="min-w-0">
                            <span className="break-words">{f.name}</span>{' '}
                            {f.name === c.latest && <span className="rounded bg-emerald-100 px-1 text-[10px] font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">Latest</span>}
                            <span className="block text-[10px] text-slate-500 dark:text-slate-400">{day(f.effective)} ({f.basis}) · {mb(f.size)}</span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className={primaryBtn} disabled={busy || total === 0} onClick={() => void load()}>
              {busy ? 'Reading files…' : `Load ${total} selected file${total === 1 ? '' : 's'} (latest by default)`}
            </button>
            <button className={outlineBtn} disabled={busy} onClick={() => setPicked(latestOf(cards))}>Reset to latest</button>
            <button className={outlineBtn} disabled={busy} onClick={() => { if (lib) refresh(lib.brand); autoDone.current = ''; setRet(null); if (retailer?.library) fetch(`/sot/retailers/${encodeURIComponent(retailer.library)}`).then((r) => r.json()).then((j: LibCategory) => setRet({ for: retailer.id, category: 'retailer-guidelines', files: j.files, latest: j.latest })) }}>Rescan folders</button>
            <span className="text-[11px] text-slate-500">Loading replaces the text in the matching box below; folders with no files leave their box alone.</span>
          </div>
          {result.length > 0 && (
            <ul role="status" className="space-y-0.5 text-xs">
              {result.map((r) => <li key={r.text} className={r.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>{r.ok ? '✓' : '✕'} {r.text}</li>)}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
