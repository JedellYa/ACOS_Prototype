import { useCallback, useEffect, useState } from 'react'
import { MockTag } from '../components/MockTag'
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
  const { d } = useW2()
  const [brands, setBrands] = useState<string[] | null>(null)
  const [brand, setBrand] = useState('')
  const [lib, setLib] = useState<LibBrand | null>(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string }[]>([])

  useEffect(() => {
    fetch('/sot/brands')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('not available'))))
      .then((j: { brands: string[] }) => {
        setBrands(j.brands)
        if (j.brands.length === 1) setBrand(j.brands[0])
      })
      .catch(() => setError('The source-of-truth library is not available here. Use the upload boxes below.'))
  }, [])

  const latestOnly = useCallback((b: LibBrand) => Object.fromEntries(b.categories.map((c) => [c.category, c.latest ? [c.latest] : []])), [])

  const refresh = useCallback(
    (name: string) => {
      setResult([])
      fetch(`/sot/${encodeURIComponent(name)}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Could not read the brand folder'))))
        .then((j: LibBrand) => {
          setLib(j)
          setPicked(latestOnly(j))
        })
        .catch((e: Error) => setError(e.message))
    },
    [latestOnly],
  )
  useEffect(() => {
    if (brand) refresh(brand)
    else setLib(null)
  }, [brand, refresh])

  const load = async () => {
    if (!lib) return
    setBusy(true)
    const out: { ok: boolean; text: string }[] = []
    for (const c of lib.categories) {
      const names = picked[c.category] ?? []
      if (!names.length) continue
      const { field, label } = FIELD[c.category]
      d({ type: 'clearSource', key: field })
      for (const n of names) {
        const f = c.files.find((x) => x.name === n)!
        if (f.size > MAX_BYTES) {
          out.push({ ok: false, text: `${label}: ${n} is ${mb(f.size)}, too large to read in the browser. Upload a smaller export instead.` })
          continue
        }
        try {
          const blob = await (await fetch(f.url)).blob()
          const r = await importFile(new File([blob], f.name), field)
          d({ type: 'addFile', key: field, name: f.name, format: r.format, text: r.text })
          out.push({ ok: true, text: `${label}: ${n} (${r.format}) loaded.` })
        } catch (e) {
          out.push({ ok: false, text: `${label}: ${n}: ${e instanceof Error ? e.message : 'could not be read'}` })
        }
      }
    }
    d({ type: 'log', actor: 'Orchestration', step: '00', text: `Sources of truth pulled from the ${lib.brand} library: ${out.filter((x) => x.ok).length} file(s) loaded, ${out.filter((x) => !x.ok).length} failed` })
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

      {lib && (
        <div className="mt-2 space-y-2">
          <div className="grid gap-2 md:grid-cols-2">
            {lib.categories.map((c) => (
              <div key={c.category} className="rounded border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-1 text-xs font-semibold">{FIELD[c.category].label} <span className="font-mono font-normal text-slate-500">/{c.category}</span></div>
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
            <button className={outlineBtn} disabled={busy} onClick={() => setPicked(latestOnly(lib))}>Reset to latest</button>
            <button className={outlineBtn} disabled={busy} onClick={() => refresh(lib.brand)}>Rescan folders</button>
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
