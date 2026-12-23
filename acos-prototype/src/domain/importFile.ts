/**
 * Reads client source files in the format they arrive in and converts them to the
 * simple line format ACOS parses (see parseSources). Runs fully in the browser.
 * Supported: txt, md, csv, tsv, json, xml, html, xlsx/xlsm, docx, pptx, pdf (text layer).
 * Not supported: legacy .xls/.doc/.ppt, scanned images or image-only PDFs (would need OCR).
 */
import type { ProductRow } from './w2'

export type Field = 'productInfo' | 'claims' | 'brand' | 'retailer'

type Block = { type: 'line'; text: string } | { type: 'row'; cells: string[] }

export interface ImportResult {
  text: string
  format: string
  note?: string
}

export const ACCEPT = '.txt,.md,.csv,.tsv,.json,.xml,.html,.htm,.xlsx,.xlsm,.docx,.pptx,.pdf'

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()

/* ---------- CSV ---------- */
function parseCsv(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? ''
  const delim = [',', ';', '\t'].map((d) => ({ d, n: first.split(d).length })).sort((a, b) => b.n - a.n)[0].d
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') q = false
      else cell += c
    } else if (c === '"') q = true
    else if (c === delim) {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.map((r) => r.map(clean)).filter((r) => r.some(Boolean))
}

const rowsToBlocks = (rows: string[][]): Block[] => rows.map((cells) => ({ type: 'row', cells }))

/* ---------- JSON / XML ---------- */
function flattenJson(v: unknown, key: string, out: Block[]) {
  if (v == null) return
  if (Array.isArray(v)) {
    if (v.length && v.every((x) => x && typeof x === 'object' && !Array.isArray(x))) {
      const objs = v as Record<string, unknown>[]
      const heads = [...new Set(objs.flatMap((o) => Object.keys(o)))]
      out.push({ type: 'row', cells: heads })
      for (const o of objs) out.push({ type: 'row', cells: heads.map((h) => (o[h] == null ? '' : String(o[h]))) })
    } else if (/avoid|banned|prohibit/i.test(key)) out.push({ type: 'line', text: `Avoid: ${v.join(', ')}` })
    else for (const x of v) flattenJson(x, key, out)
  } else if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    if (typeof o.max === 'number' || typeof o.max === 'string') out.push({ type: 'line', text: `${key} max ${o.max}` })
    else for (const [k, x] of Object.entries(o)) flattenJson(x, k, out)
  } else if (key) {
    out.push({ type: 'line', text: `${key}: ${String(v)}` })
  } else out.push({ type: 'line', text: String(v) })
}

function xmlLeaves(node: Element, out: Block[]) {
  const kids = Array.from(node.children)
  if (!kids.length) {
    const t = clean(node.textContent ?? '')
    if (t) out.push({ type: 'line', text: `${node.localName}: ${t}` })
  } else kids.forEach((k) => xmlLeaves(k, out))
}

/* ---------- Office (zip) ---------- */
const parseXml = (s: string) => new DOMParser().parseFromString(s, 'application/xml')
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

async function unzip(file: File) {
  const JSZip = (await import('jszip')).default
  return JSZip.loadAsync(await file.arrayBuffer())
}

async function readXlsx(file: File): Promise<Block[]> {
  const zip = await unzip(file)
  const shared: string[] = []
  const ss = zip.file('xl/sharedStrings.xml')
  if (ss) {
    const d = parseXml(await ss.async('string'))
    d.querySelectorAll('si').forEach((si) => shared.push(Array.from(si.getElementsByTagName('t')).map((t) => t.textContent ?? '').join('')))
  }
  const sheets = Object.keys(zip.files)
    .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => parseInt(a.replace(/\D/g, '')) - parseInt(b.replace(/\D/g, '')))
  const blocks: Block[] = []
  for (const name of sheets) {
    const d = parseXml(await zip.file(name)!.async('string'))
    d.querySelectorAll('row').forEach((r) => {
      const cells: string[] = []
      r.querySelectorAll('c').forEach((c) => {
        const col = (c.getAttribute('r') ?? '').replace(/\d/g, '')
        let idx = 0
        for (const ch of col) idx = idx * 26 + (ch.charCodeAt(0) - 64)
        idx = Math.max(idx - 1, cells.length)
        const t = c.getAttribute('t')
        const v = c.querySelector('v')?.textContent ?? ''
        const val = t === 's' ? (shared[Number(v)] ?? '') : t === 'inlineStr' ? Array.from(c.getElementsByTagName('t')).map((x) => x.textContent).join('') : v
        while (cells.length < idx) cells.push('')
        cells[idx] = clean(val)
      })
      if (cells.some(Boolean)) blocks.push({ type: 'row', cells })
    })
  }
  return blocks
}

async function readDocx(file: File): Promise<Block[]> {
  const zip = await unzip(file)
  const f = zip.file('word/document.xml')
  if (!f) throw new Error('Not a valid .docx file')
  const d = parseXml(await f.async('string'))
  const text = (p: Element) => clean(Array.from(p.getElementsByTagNameNS(W, 't')).map((t) => t.textContent).join(''))
  const blocks: Block[] = []
  const body = d.getElementsByTagNameNS(W, 'body')[0]
  for (const n of Array.from(body?.children ?? [])) {
    if (n.localName === 'p') {
      const t = text(n)
      if (t) blocks.push({ type: 'line', text: t })
    } else if (n.localName === 'tbl') {
      n.querySelectorAll('tr').forEach((tr) => {
        const cells = Array.from(tr.children).filter((c) => c.localName === 'tc').map((tc) => clean(Array.from(tc.getElementsByTagNameNS(W, 'p')).map(text).join(' ')))
        if (cells.some(Boolean)) blocks.push({ type: 'row', cells })
      })
    }
  }
  return blocks
}

async function readPptx(file: File): Promise<Block[]> {
  const zip = await unzip(file)
  const slides = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => parseInt(a.replace(/\D/g, '')) - parseInt(b.replace(/\D/g, '')))
  const blocks: Block[] = []
  for (const n of slides) {
    const d = parseXml(await zip.file(n)!.async('string'))
    d.querySelectorAll('p').forEach((p) => {
      const t = clean(Array.from(p.getElementsByTagName('a:t')).map((x) => x.textContent).join(''))
      if (t) blocks.push({ type: 'line', text: t })
    })
    d.querySelectorAll('tr').forEach((tr) => {
      const cells = Array.from(tr.getElementsByTagName('a:tc')).map((tc) => clean(tc.textContent ?? ''))
      if (cells.some(Boolean)) blocks.push({ type: 'row', cells })
    })
  }
  return blocks
}

async function readPdf(file: File): Promise<Block[]> {
  const pdfjs = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const blocks: Block[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent()
    const rows = new Map<number, { x: number; s: string }[]>()
    for (const it of content.items) {
      if (!('str' in it) || !it.str.trim()) continue
      const y = Math.round(it.transform[5] / 3)
      rows.set(y, [...(rows.get(y) ?? []), { x: it.transform[4], s: it.str }])
    }
    ;[...rows.entries()]
      .sort((a, b) => b[0] - a[0])
      .forEach(([, parts]) => blocks.push({ type: 'line', text: clean(parts.sort((a, b) => a.x - b.x).map((p) => p.s).join(' ')) }))
  }
  return blocks
}

/* ---------- blocks -> ACOS line format ---------- */
const NOT_APPROVED = /^(no|false|n|not|unapproved|rejected|declined|0|expired|withdrawn)/i
const isNum = (s: string) => /^[\d.,]+$/.test(s.trim())

function tableToLines(field: Field, rows: string[][]): string[] {
  const out: string[] = []
  const head = rows[0]
  const headerLike = rows.length > 1 && head.every((c) => c && !isNum(c))

  if (field === 'claims') {
    // claim matrix: one row per "Claim 1", "Claim 2"… with a column per product (e.g. a claim dossier)
    const claimRows = rows.filter((r) => /^claim\s*\d*\s*:?$/i.test(r[0] ?? ''))
    if (claimRows.length >= 2) {
      const seen = new Set<string>()
      for (const r of claimRows)
        for (const c of r.slice(1)) {
          const t = c.replace(/^["']+|["']+$/g, '').trim()
          if (t && !/^(tbd|n\/a|na|none|-)$/i.test(t) && !seen.has(t.toLowerCase())) {
            seen.add(t.toLowerCase())
            out.push(t)
          }
        }
      return out
    }
    let ci = 0
    let si = -1
    let data = rows
    if (headerLike) {
      const c = head.findIndex((h) => /claim|statement|text|wording/i.test(h))
      ci = c >= 0 ? c : 0
      si = head.findIndex((h) => /status|approv|state|valid/i.test(h))
      data = rows.slice(1)
    } else if (rows[0].length > 1) si = 1
    for (const r of data) {
      const t = r[ci]
      if (!t) continue
      out.push(si >= 0 && r[si] && NOT_APPROVED.test(r[si].trim()) ? `Not approved: ${t}` : t)
    }
    return out
  }

  if (field === 'retailer') {
    const maxCol = headerLike ? head.findIndex((h) => /max|limit|length|char/i.test(h)) : -1
    for (const r of headerLike ? rows.slice(1) : rows) {
      const [a, ...rest] = r
      if (!a) continue
      if (/avoid|prohibit|banned|forbidden/i.test(a)) out.push(`Avoid: ${rest.filter(Boolean).join(', ')}`)
      else if (maxCol > 0 && r[maxCol]) out.push(`${a} max ${r[maxCol]}`)
      else if (rest.length === 1 && isNum(rest[0])) out.push(`${a} max ${rest[0]}`)
      else out.push(r.filter(Boolean).join(': '))
    }
    return out
  }

  if (field === 'productInfo') {
    // wide format: header row + a single data row
    if (headerLike && rows.length === 2 && head.length >= 3) return head.map((h, i) => (rows[1][i] ? `${h}: ${rows[1][i]}` : '')).filter(Boolean)
    const labelHeader = headerLike && head.length === 2 && /attribute|field|label|name|property|key|spec/i.test(head[0]) && /value|detail|content|spec/i.test(head[1])
    for (const r of labelHeader ? rows.slice(1) : rows) {
      const cells = r.filter(Boolean)
      if (cells.length >= 2) out.push(`${r[0]}: ${r.slice(1).filter(Boolean).join(', ')}`)
      else if (cells.length === 1) out.push(cells[0])
    }
    return out
  }

  for (const r of rows) out.push(r.filter(Boolean).join(': '))
  return out
}

export function blocksToText(field: Field, blocks: Block[]): string {
  const out: string[] = []
  let table: string[][] = []
  const flush = () => {
    if (table.length) out.push(...tableToLines(field, table))
    table = []
  }
  for (const b of blocks) {
    if (b.type === 'row') table.push(b.cells)
    else {
      flush()
      out.push(b.text)
    }
  }
  flush()
  return out.join('\n')
}

/* ---------- entry point ---------- */
export async function importFile(file: File, field: Field): Promise<ImportResult> {
  const ext = (file.name.split('.').pop() ?? '').toLowerCase()
  if (ext === 'txt' || ext === 'md') return { text: (await file.text()).replace(/\r/g, '').trim(), format: ext === 'md' ? 'Markdown' : 'Text' }
  const { blocks, format } = await readBlocks(file, ext)
  const text = blocksToText(field, blocks).trim()
  if (!text) {
    throw new Error(
      format === 'PDF'
        ? 'No text found in this PDF. It may be a scan or image; reading images needs OCR, which is not built.'
        : `No readable content found in this ${format} file.`,
    )
  }
  return { text, format, note: format === 'PDF' ? 'PDF text is read in reading order; check the result below.' : undefined }
}

/** Reads any supported (non-plain-text) file into table rows and lines. Shared by the source boxes and the product-list import. */
async function readBlocks(file: File, ext: string): Promise<{ blocks: Block[]; format: string }> {
  let blocks: Block[]
  let format: string
  switch (ext) {
    case 'csv':
    case 'tsv':
      format = ext.toUpperCase()
      blocks = rowsToBlocks(parseCsv(await file.text()))
      break
    case 'json': {
      format = 'JSON'
      blocks = []
      flattenJson(JSON.parse(await file.text()), '', blocks)
      break
    }
    case 'xml': {
      format = 'XML'
      blocks = []
      const d = parseXml(await file.text())
      if (d.querySelector('parsererror')) throw new Error('Invalid XML')
      xmlLeaves(d.documentElement, blocks)
      break
    }
    case 'html':
    case 'htm': {
      format = 'HTML'
      const d = new DOMParser().parseFromString(await file.text(), 'text/html')
      blocks = []
      d.querySelectorAll('h1,h2,h3,h4,p,li,tr').forEach((el) => {
        if (el.tagName === 'TR') {
          const cells = Array.from(el.children).map((c) => clean(c.textContent ?? ''))
          if (cells.some(Boolean)) blocks.push({ type: 'row', cells })
        } else if (!el.closest('table')) {
          const t = clean(el.textContent ?? '')
          if (t) blocks.push({ type: 'line', text: t })
        }
      })
      break
    }
    case 'xlsx':
    case 'xlsm':
      format = 'Excel'
      blocks = await readXlsx(file)
      break
    case 'docx':
      format = 'Word'
      blocks = await readDocx(file)
      break
    case 'pptx':
      format = 'PowerPoint'
      blocks = await readPptx(file)
      break
    case 'pdf':
      format = 'PDF'
      blocks = await readPdf(file)
      break
    case 'xls':
    case 'doc':
    case 'ppt':
      throw new Error(`Legacy .${ext} files are not supported. Save as .${ext}x (or .csv) and upload again.`)
    default:
      throw new Error(`.${ext || 'unknown'} is not a supported format. Supported: ${ACCEPT.replace(/\./g, '')}.`)
  }
  return { blocks, format }
}

/* ---------- product lists (Workflow 2 groups of GTINs) ---------- */
const looksGtin = (c: string) => /^\d{6,14}$/.test(c.replace(/\s/g, ''))
const cleanGtin = (c: string) => c.replace(/\s/g, '').replace(/\.0+$/, '')

/** Table rows -> product rows. Header (GTIN / Function / Variant / Size / Name; extra columns become per-GTIN facts) or positional GTIN, Function, Variant, Size, Name. */
export function tableToProducts(rows: string[][]): ProductRow[] {
  if (!rows.length) return []
  const hasHeader = !rows[0].some(looksGtin)
  const head = hasHeader ? rows[0] : []
  const data = hasHeader ? rows.slice(1) : rows
  const find = (re: RegExp) => head.findIndex((h) => re.test(h))
  let idx = { gtin: 0, function: 1, variant: 2, size: 3, name: 4, brand: hasHeader ? -1 : 5 }
  if (hasHeader) {
    const g = find(/gtin|ean|upc|barcode/i)
    idx = { gtin: g >= 0 ? g : 0, function: find(/function|product type|category|form\b/i), variant: find(/variant|flavou?r|scent|fragrance/i), size: find(/size|pack|volume|weight|content/i), name: find(/name|title|description/i), brand: find(/^\s*brand\b/i) }
  }
  const mapped = new Set(Object.values(idx).filter((i) => i >= 0))
  const out: ProductRow[] = []
  for (const r of data) {
    const at = (i: number) => (i >= 0 ? (r[i] ?? '').trim() : '')
    const facts = hasHeader ? head.map((h, i) => (!mapped.has(i) && h && r[i]?.trim() ? `${h}: ${r[i].trim()}` : '')).filter(Boolean) : []
    const row: ProductRow = { gtin: cleanGtin(at(idx.gtin)), function: at(idx.function), variant: at(idx.variant), size: at(idx.size), name: at(idx.name), facts: facts.join('\n') }
    if (at(idx.brand)) row.brandName = at(idx.brand)
    if (row.gtin || row.function || row.variant || row.size || row.name) out.push(row)
  }
  return out
}

/** Pasted list: one product per line, "GTIN, Function, Variant, Size, Name[, Brand]" (comma, semicolon or tab; an optional header line is fine). */
export function parseProductList(text: string): ProductRow[] {
  const t = text.replace(/\r/g, '').trim()
  return t ? tableToProducts(parseCsv(t)) : []
}

export interface ProductImport {
  rows: ProductRow[]
  format: string
}

export const PRODUCT_ACCEPT = '.csv,.tsv,.txt,.md,.xlsx,.xlsm,.json,.xml,.html,.htm,.docx,.pptx'

/** Reads a product-list file: Excel, CSV/TSV, JSON, text, Word/PowerPoint tables and the like. */
export async function importProducts(file: File): Promise<ProductImport> {
  const ext = (file.name.split('.').pop() ?? '').toLowerCase()
  if (ext === 'txt' || ext === 'md') {
    const rows = parseProductList(await file.text())
    if (!rows.length) throw new Error('No product rows found in this text file.')
    return { rows, format: ext === 'md' ? 'Markdown' : 'Text' }
  }
  if (ext === 'pdf') throw new Error('PDF product lists are not supported here. Use Excel, CSV or paste the list.')
  const { blocks, format } = await readBlocks(file, ext)
  const rows = tableToProducts(blocks.flatMap((b) => (b.type === 'row' ? [b.cells] : parseCsv(b.text))))
  if (!rows.length) throw new Error(`No product rows found in this ${format} file. Expected columns: GTIN, Function, Variant, Size, Name.`)
  return { rows, format }
}
