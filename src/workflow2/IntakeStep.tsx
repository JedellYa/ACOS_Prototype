import { Fragment, useRef, useState } from 'react'
import { MockTag } from '../components/MockTag'
import { EXISTING_CATALOGUE, RETAILERS, SAMPLE_GROUPS, SAMPLE_NEW } from '../data/sampleDataW2'
import { ELEMENT_KEYS, ELEMENT_LABELS } from '../domain/types'
import { ACCEPT, importFile, importProducts, parseProductList, PRODUCT_ACCEPT } from '../domain/importFile'
import { classifyGroup, emptyRow, productIssues, WORK_LABELS, type WorkType } from '../domain/w2'
import { missingSources, useW2, type W2State } from './store'
import { SourceLibrary } from './SourceLibrary'
import { outlineBtn, primaryBtn, StepFrame } from './ui'

function SourceBox({ label, hint, field, tag }: { label: string; hint: string; field: keyof W2State['sources']; tag: 'illustrative' | 'placeholder' | 'mocked' }) {
  const { s, d, products } = useW2()
  const file = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [over, setOver] = useState(false)
  const text = s.sources[field]
  const files = s.sourceFiles[field]
  // shared product info is optional when every GTIN carries its own facts
  const provided = !!text.trim() || (field === 'productInfo' && products.length > 0 && products.every((p) => p.facts.trim()))

  const addFiles = async (list: FileList | File[]) => {
    setBusy(true)
    const errs: string[] = []
    for (const f of Array.from(list)) {
      try {
        const r = await importFile(f, field)
        d({ type: 'addFile', key: field, name: f.name, format: r.format, text: r.text })
      } catch (e) {
        errs.push(`${f.name}: ${e instanceof Error ? e.message : 'could not be read'}`)
      }
    }
    setErrors(errs)
    setBusy(false)
  }

  return (
    <div
      className={`rounded-lg border bg-white p-3 dark:bg-slate-900 ${over ? 'border-blue-500 ring-2 ring-blue-300' : 'border-slate-200 dark:border-slate-700'}`}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files)
      }}
    >
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <label htmlFor={`src-${field}`} className="mr-auto text-sm font-semibold">
          {label} <MockTag kind={tag} />
        </label>
        <span className={`text-xs font-medium ${provided ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>{provided ? '✓ provided' : '✕ missing'}</span>
        <button className={outlineBtn + ' !px-2 !py-0.5 !text-xs'} disabled={busy} onClick={() => file.current?.click()}>
          {busy ? 'Reading…' : 'Upload file(s)'}
        </button>
        <button
          className={outlineBtn + ' !px-2 !py-0.5 !text-xs'}
          onClick={() => {
            setErrors([])
            d({ type: 'clearSource', key: field })
          }}
        >
          Clear
        </button>
        <input
          ref={file}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          aria-label={`Upload ${label}`}
          onChange={(e) => {
            if (e.target.files?.length) void addFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </div>
      {files.length > 0 && (
        <ul className="mb-1.5 flex flex-wrap gap-1" aria-label="Uploaded files">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-1 rounded-full border border-blue-300 bg-blue-50 px-2 py-0.5 text-[11px] dark:border-blue-800 dark:bg-blue-950">
              📄 {f.name} <span className="font-semibold">· {f.format}</span>
              <button aria-label={`Remove ${f.name}`} className="ml-0.5 px-0.5 hover:text-rose-600" onClick={() => d({ type: 'removeFile', key: field, id: f.id })}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      {errors.length > 0 && (
        <ul role="alert" className="mb-1.5 space-y-0.5 rounded border border-rose-300 bg-rose-50 p-1.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
          {errors.map((e) => (
            <li key={e}>✕ {e}</li>
          ))}
        </ul>
      )}
      <textarea
        id={`src-${field}`}
        value={text}
        onChange={(e) => d({ type: 'source', key: field, text: e.target.value })}
        rows={5}
        placeholder="Type or paste here, drop files onto this box, or use Upload file(s)"
        className="w-full rounded border border-slate-300 bg-white p-2 font-mono text-xs dark:border-slate-600 dark:bg-slate-950"
      />
      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
        {hint} {files.length > 0 && 'Text read from your files is shown above – check it and edit if the conversion is off.'}
      </p>
    </div>
  )
}

const cell = 'w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs dark:border-slate-600 dark:bg-slate-950'
const PASTE_HINT = 'One product per line: GTIN, Function, Variant, Size, Name\n0000000000048, Dry Spray, Vanilla, 150 ml, Sample Product A Dry Spray'

function ProductsSection() {
  const { s, d, products } = useW2()
  const file = useRef<HTMLInputElement>(null)
  const [paste, setPaste] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string }[]>([])
  const [openFacts, setOpenFacts] = useState<number[]>([])
  const issues = productIssues(products)
  const shape = classifyGroup(products)

  const readFiles = async (list: FileList | File[]) => {
    setBusy(true)
    const out: { ok: boolean; text: string }[] = []
    for (const f of Array.from(list)) {
      try {
        const r = await importProducts(f)
        d({ type: 'addProducts', rows: r.rows, origin: `${r.format} file ${f.name}` })
        out.push({ ok: true, text: `${f.name}: ${r.rows.length} product row(s) read (${r.format}).` })
      } catch (e) {
        out.push({ ok: false, text: `${f.name}: ${e instanceof Error ? e.message : 'could not be read'}` })
      }
    }
    setMsg(out)
    setBusy(false)
  }

  const addPasted = () => {
    const rows = parseProductList(paste)
    if (!rows.length) {
      setMsg([{ ok: false, text: 'Nothing to add: paste one product per line.' }])
      return
    }
    d({ type: 'addProducts', rows, origin: 'pasted list' })
    setMsg([{ ok: true, text: `${rows.length} product row(s) read from the pasted list.` }])
    setPaste('')
  }

  const addSampleNew = () => {
    d({ type: 'addProducts', rows: [{ gtin: SAMPLE_NEW.gtin, name: SAMPLE_NEW.name, function: SAMPLE_NEW.function, variant: SAMPLE_NEW.variant, size: SAMPLE_NEW.size, facts: SAMPLE_NEW.productInfo }], origin: 'sample new product' })
    if (!s.sources.claims.includes(SAMPLE_NEW.claims)) d({ type: 'source', key: 'claims', text: s.sources.claims.trim() ? `${s.sources.claims.trim()}\n${SAMPLE_NEW.claims}` : SAMPLE_NEW.claims })
    if (!s.sources.brand.trim()) d({ type: 'source', key: 'brand', text: SAMPLE_NEW.brand })
  }

  return (
    <fieldset className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <legend className="px-1 text-sm font-semibold">Products in this request (one or many GTINs)</legend>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        A request can hold a group: the same variant in several functions, the same function in several variants, one product in several sizes, or any mix. Each GTIN keeps its own content, checks, version, approval and send status. Fill the table in any of three ways, or type into it.
      </p>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold">1 · Tick products from the ACOS data warehouse <MockTag kind="mocked" /></p>
          <div className="flex flex-wrap gap-1">
            {SAMPLE_GROUPS.map((g) => (
              <button key={g.id} className={outlineBtn + ' !px-2 !py-0.5 !text-[11px]'} onClick={() => d({ type: 'loadGroup', gtins: g.gtins })}>
                {g.label}
              </button>
            ))}
          </div>
          <ul className="max-h-48 space-y-0.5 overflow-y-auto rounded border border-slate-200 p-1 dark:border-slate-700" aria-label="Data warehouse products">
            {EXISTING_CATALOGUE.map((p) => (
              <li key={p.gtin}>
                <label className="flex cursor-pointer items-start gap-1.5 rounded px-1 py-0.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800">
                  <input type="checkbox" className="mt-0.5" checked={products.some((x) => x.gtin === p.gtin)} onChange={() => d({ type: 'toggleCatalogue', gtin: p.gtin })} aria-label={`${p.function} ${p.variant} ${p.size} ${p.gtin}`} />
                  <span>
                    {p.function} · {p.variant} · {p.size}
                    <span className="block font-mono text-[10px] text-slate-500 dark:text-slate-400">{p.gtin} · last submitted {p.lastSubmitted}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="paste-products" className="text-xs font-semibold">2 · Paste a list</label>
          <textarea id="paste-products" value={paste} onChange={(e) => setPaste(e.target.value)} rows={5} placeholder={PASTE_HINT} className="w-full rounded border border-slate-300 bg-white p-2 font-mono text-xs dark:border-slate-600 dark:bg-slate-950" />
          <button className={outlineBtn + ' !text-xs'} disabled={!paste.trim()} onClick={addPasted}>Add pasted rows</button>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold">3 · Upload Excel or CSV</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Columns: GTIN, Function, Variant, Size, Name (header optional). Any extra column becomes a fact for that GTIN.</p>
          <button className={outlineBtn + ' !text-xs'} disabled={busy} onClick={() => file.current?.click()}>{busy ? 'Reading…' : 'Upload product list'}</button>
          <input
            ref={file}
            type="file"
            multiple
            accept={PRODUCT_ACCEPT}
            className="sr-only"
            aria-label="Upload product list"
            onChange={(e) => {
              if (e.target.files?.length) void readFiles(e.target.files)
              e.target.value = ''
            }}
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button className={outlineBtn + ' !text-xs'} onClick={() => d({ type: 'addProducts', rows: [emptyRow()], origin: 'blank row' })}>Add blank row</button>
            <button className={outlineBtn + ' !text-xs'} onClick={addSampleNew}>Add sample new product</button>
            <button className={outlineBtn + ' !text-xs'} disabled={!products.length} onClick={() => { setMsg([]); d({ type: 'clearProducts' }) }}>Clear all</button>
          </div>
        </div>
      </div>

      {msg.length > 0 && (
        <ul role="status" className="space-y-0.5 text-xs">
          {msg.map((m) => (
            <li key={m.text} className={m.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>{m.ok ? '✓' : '✕'} {m.text}</li>
          ))}
        </ul>
      )}

      {products.length === 0 ? (
        <p className="rounded border border-dashed border-slate-400 p-3 text-sm">No products yet. Tick, paste, upload or add a row.</p>
      ) : (
        <>
          <div className="rounded border border-blue-300 bg-blue-50 p-2 text-sm dark:border-blue-800 dark:bg-blue-950" role="status" aria-label="Group classification">
            <b>{shape.label}</b>
            {shape.detail && <span className="block text-xs text-slate-600 dark:text-slate-300">{shape.detail}</span>}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-xs" aria-label="Products">
              <thead className="bg-slate-100 dark:bg-slate-800">
                <tr>
                  {['#', 'GTIN', 'Function', 'Variant', 'Size', 'Name', 'Check', ''].map((h) => (
                    <th key={h} className="px-1.5 py-1">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {products.map((p, i) => {
                  const probs = issues.find((x) => x.index === i)?.problems ?? []
                  const rej = s.items[p.gtin]?.rejection
                  return (
                    <Fragment key={i}>
                      <tr className="border-t border-slate-200 align-top dark:border-slate-700">
                        <td className="px-1.5 py-1 font-mono">{i + 1}</td>
                        {(['gtin', 'function', 'variant', 'size', 'name'] as const).map((f) => (
                          <td key={f} className="px-1 py-0.5">
                            <input aria-label={`${f === 'gtin' ? 'GTIN' : f[0].toUpperCase() + f.slice(1)} row ${i + 1}`} value={p[f]} onChange={(e) => d({ type: 'updateProduct', index: i, patch: { [f]: f === 'gtin' ? e.target.value.trim() : e.target.value } })} className={cell + (f === 'gtin' ? ' font-mono' : '')} />
                          </td>
                        ))}
                        <td className="px-1.5 py-1">
                          {probs.length ? <span className="text-rose-700 dark:text-rose-400">✕ {probs.join('; ')}</span> : <span className="text-emerald-700 dark:text-emerald-400">✓</span>}
                          {rej && !s.items[p.gtin]?.sent && <span className="block text-amber-800 dark:text-amber-300">Syndigo: {rej.reason}</span>}
                        </td>
                        <td className="whitespace-nowrap px-1 py-0.5">
                          <button className={outlineBtn + ' !px-1.5 !py-0.5 !text-[11px]'} aria-expanded={openFacts.includes(i)} onClick={() => setOpenFacts(openFacts.includes(i) ? openFacts.filter((x) => x !== i) : [...openFacts, i])}>
                            Facts{p.facts.trim() ? ' ✓' : ''}
                          </button>{' '}
                          <button className={outlineBtn + ' !px-1.5 !py-0.5 !text-[11px]'} aria-label={`Remove row ${i + 1}`} onClick={() => d({ type: 'removeProduct', index: i })}>✕</button>
                        </td>
                      </tr>
                      {openFacts.includes(i) && (
                        <tr>
                          <td />
                          <td colSpan={7} className="px-1 pb-2">
                            <textarea aria-label={`Facts for row ${i + 1}`} rows={4} value={p.facts} onChange={(e) => d({ type: 'updateProduct', index: i, patch: { facts: e.target.value } })} placeholder={'This GTIN only, one "Label: value" per line. Overrides the shared product information below.'} className="w-full rounded border border-slate-300 bg-white p-1.5 font-mono text-xs dark:border-slate-600 dark:bg-slate-950" />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </fieldset>
  )
}

export function IntakeStep() {
  const { s, d, sharedParsed: parsed, products } = useW2()
  const missing = missingSources(s)
  const liveMissing = s.intakeMissing !== null && s.intakeMissing.length > 0 ? missing : []
  const reworked = products.filter((p) => s.items[p.gtin]?.rejection && !s.items[p.gtin]?.sent && !s.items[p.gtin]?.locked)

  const workOpts: { id: WorkType; hint: string }[] = [
    { id: 'new', hint: 'Write every element from the sources of truth.' },
    { id: 'enhance', hint: 'Keep compliant text, rewrite thin or failing elements. Needs existing products with content.' },
    { id: 'partial', hint: 'Write only the elements you tick; keep the rest.' },
  ]

  return (
    <StepFrame id="00" refs={['R07', 'R05', 'R38']}>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        In production this request arrives from a SynOps / Workfront ticket <MockTag kind="not-implemented" />. Here you create it by hand. Every check from the process map runs when you submit; anything missing goes back to the client.
      </p>
      {reworked.length > 0 && (
        <div role="status" className="rounded border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <b>Syndigo sent {reworked.length === 1 ? 'one GTIN' : `${reworked.length} GTINs`} back for rework:</b>{' '}
          {reworked.map((p) => `${p.gtin} (${s.items[p.gtin]!.rejection!.reason})`).join(', ')}. Only {reworked.length === 1 ? 'that GTIN' : 'those GTINs'} will be regenerated; the rest of the group keeps its status.
        </div>
      )}

      <fieldset className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <legend className="px-1 text-sm font-semibold">Retailer</legend>
        <div className="grid gap-2 md:grid-cols-4">
          {RETAILERS.map((r) => (
            <label key={r.id} className={`flex cursor-pointer items-center gap-2 rounded border p-2 text-sm ${s.retailerId === r.id ? 'border-blue-500 bg-blue-50 dark:bg-blue-950' : 'border-slate-200 dark:border-slate-700'}`}>
              <input type="radio" name="retailer" checked={s.retailerId === r.id} onChange={() => d({ type: 'retailer', id: r.id })} />
              {r.name} {r.library ? <MockTag kind="works">Guidelines from library</MockTag> : <MockTag kind="placeholder" />}
            </label>
          ))}
        </div>
      </fieldset>

      <ProductsSection />

      <fieldset className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <legend className="px-1 text-sm font-semibold">Work type</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {workOpts.map((w) => (
            <label key={w.id} className={`cursor-pointer rounded border p-2 text-sm ${s.workType === w.id ? 'border-blue-500 bg-blue-50 dark:bg-blue-950' : 'border-slate-200 dark:border-slate-700'}`}>
              <input type="radio" name="work" className="mr-2" checked={s.workType === w.id} onChange={() => d({ type: 'patch', patch: { workType: w.id } })} />
              <b>{WORK_LABELS[w.id]}</b>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{w.hint}</span>
            </label>
          ))}
        </div>
        {s.workType === 'enhance' && products.some((p) => !EXISTING_CATALOGUE.some((c) => c.gtin === p.gtin.trim())) && (
          <p role="alert" className="mt-2 text-sm text-amber-800 dark:text-amber-300">Enhancement needs existing products with content. Some GTINs are not in the data warehouse: pick them from the list, or switch the work type.</p>
        )}
        {s.workType === 'partial' && (
          <div className="mt-3">
            <p className="mb-1 text-xs font-medium">Which elements should ACOS write?</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {ELEMENT_KEYS.map((k) => (
                <label key={k} className="flex items-center gap-1 text-sm">
                  <input type="checkbox" checked={s.partialKeys.includes(k)} onChange={(e) => d({ type: 'patch', patch: { partialKeys: e.target.checked ? [...s.partialKeys, k] : s.partialKeys.filter((x) => x !== k) } })} />
                  {ELEMENT_LABELS[k]}
                </label>
              ))}
            </div>
          </div>
        )}
      </fieldset>

      <div>
        <h3 className="mb-1 text-sm font-semibold">Sources of truth and guidelines</h3>
        <div className="mb-3"><SourceLibrary /></div>
        <p className="mb-1 text-xs font-semibold">Or upload / type them yourself</p>
        <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
          Upload the files exactly as the client sent them (Excel, Word, PowerPoint, PDF, CSV, JSON, XML, HTML or text; several at once, or drag them onto a box), or type/paste. Selecting a retailer or an existing product pre-fills sample text you can replace. ACOS reads it live: the checks and generation below use exactly what is in these boxes.
        </p>
        <div className="grid gap-3 lg:grid-cols-2">
          <SourceBox label="Shared product information (all GTINs)" field="productInfo" tag="mocked" hint={'One "Label: value" per line, e.g. "Size: 400 ml pump bottle". Applies to every GTIN; lines in a GTIN\'s own Facts override it, and Function / Variant / Size are added as facts. Needs a "Product name" line (shared or per GTIN).'} />
          <SourceBox label="Approved claims" field="claims" tag="illustrative" hint='One claim per line, for the whole group. Start a line with "Not approved:" to mark it unapproved. Limit a claim to some GTINs with "Applies to Variant=Vanilla: …" (also Function=, Size=).' />
          <SourceBox label="Brand guidelines" field="brand" tag="illustrative" hint='Free lines. "Avoid: term, term" lists terms the copy must not use.' />
          <SourceBox label="Latest retailer guidelines" field="retailer" tag="placeholder" hint='e.g. "Title max 150 characters", "Bullets max 200 characters each", "Avoid: free shipping, guarantee".' />
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Read so far: {parsed.facts.length} shared product facts · {parsed.claims.filter((c) => c.approved).length} approved / {parsed.claims.filter((c) => !c.approved).length} unapproved claims (group-wide) · {parsed.guidelines.length} brand lines · title limit {parsed.rules.limits.title.max}, bullet limit {parsed.rules.limits.bullet1.max}, {parsed.rules.avoidTerms.length} retailer avoid-terms.
        </p>
      </div>

      <div className="rounded-lg border border-slate-300 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-semibold">Request {s.requestId}</span>
          <button className={primaryBtn} onClick={() => d({ type: 'submitIntake' })}>
            Submit request and run intake checks{products.length > 1 ? ` (${products.length} GTINs)` : ''}
          </button>
        </div>
        {s.intakeMissing && s.intakeMissing.length > 0 && (
          <div role="alert" className="mt-3 rounded border border-rose-300 bg-rose-50 p-2 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
            <b>Returned to client by People (R38).</b> Missing:
            <ul className="list-disc pl-5">
              {(liveMissing.length ? liveMissing : s.intakeMissing).map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            {liveMissing.length === 0 && <p className="mt-1">Everything is now provided – submit again.</p>}
          </div>
        )}
      </div>
    </StepFrame>
  )
}
