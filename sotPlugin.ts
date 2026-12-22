/**
 * Source-of-truth library: serves brand folders from disk to the prototype.
 *
 *   <root>/<Brand>/product-information | claims | brand-guidelines | retailer-guidelines/<files>
 *
 * Root defaults to the folder that contains this project (Unilever_Prototype); override with ACOS_SOT_ROOT.
 * Endpoints (dev and preview server only; read-only):
 *   GET /sot/brands                      -> brands that have at least one category folder
 *   GET /sot/<brand>                     -> categories with their files, newest first
 *   GET /sot/<brand>/<category>/<file>   -> the file itself
 * "Latest" = files with a date in the name (e.g. SIGNED 02.18.2025) rank first, newest date first; the rest follow by modified date.
 */
import fs from 'node:fs'
import path from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

export const CATEGORIES = ['product-information', 'claims', 'brand-guidelines', 'retailer-guidelines'] as const
const IGNORE = /^(readme|\.|~\$|thumbs\.db|desktop\.ini)/i
const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv',
  txt: 'text/plain',
  md: 'text/markdown',
  json: 'application/json',
}

function nameDate(name: string): number | null {
  let best: number | null = null
  for (const m of name.matchAll(/\b(\d{2})[.\-_](\d{2})[.\-_](20\d{2})\b/g)) {
    const t = Date.UTC(+m[3], +m[1] - 1, +m[2])
    if (!Number.isNaN(t) && (best === null || t > best)) best = t
  }
  return best
}

const send = (res: ServerResponse, code: number, body: unknown) => {
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

export function sotPlugin(projectDir: string): Plugin {
  const root = path.resolve(process.env.ACOS_SOT_ROOT ?? path.join(projectDir, '..'))
  const isDir = (p: string) => {
    try {
      return fs.statSync(p).isDirectory()
    } catch {
      return false
    }
  }
  /** Resolve inside <root>/<brand>/<category> only; anything that escapes that folder (.., absolute paths) is refused. */
  const safe = (brand: string, category: string, file?: string) => {
    const base = path.resolve(root, brand, category)
    if (!base.startsWith(root + path.sep) || path.dirname(path.dirname(base)) !== root) return null
    if (file === undefined) return base
    if (file !== path.basename(file) || file.includes('\0')) return null
    return path.join(base, file)
  }
  const brands = () =>
    fs
      .readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isDirectory() && CATEGORIES.some((c) => isDir(path.join(root, e.name, c))))
      .map((e) => e.name)

  function listBrand(brand: string) {
    const out = CATEGORIES.map((category) => {
      const dir = safe(brand, category)
      const files =
        dir && isDir(dir)
          ? fs
              .readdirSync(dir, { withFileTypes: true })
              .filter((e) => e.isFile() && !IGNORE.test(e.name))
              .map((e) => {
                const st = fs.statSync(path.join(dir, e.name))
                const nd = nameDate(e.name)
                return {
                  name: e.name,
                  size: st.size,
                  modified: st.mtimeMs,
                  effective: nd ?? st.mtimeMs,
                  dated: nd !== null,
                  basis: nd !== null ? 'date in file name' : 'modified date',
                  url: `/sot/${encodeURIComponent(brand)}/${category}/${encodeURIComponent(e.name)}`,
                }
              })
              // a date written in the name is a deliberate version marker; modified dates are often just the copy time
              .sort((a, b) => Number(b.dated) - Number(a.dated) || b.effective - a.effective || b.modified - a.modified || a.name.localeCompare(b.name))
          : []
      return { category, files, latest: files[0]?.name ?? null }
    })
    return { brand, categories: out }
  }

  const handler = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = (req.url ?? '').split('?')[0]
    if (!url.startsWith('/sot/') && url !== '/sot') return next()
    try {
      const parts = url.split('/').slice(2).filter(Boolean).map(decodeURIComponent)
      if (parts.length === 1 && parts[0] === 'brands') return send(res, 200, { root, brands: brands() })
      if (parts.length === 1) {
        if (!brands().includes(parts[0])) return send(res, 404, { error: 'Unknown brand' })
        return send(res, 200, listBrand(parts[0]))
      }
      if (parts.length === 3 && (CATEGORIES as readonly string[]).includes(parts[1]) && brands().includes(parts[0])) {
        const f = safe(parts[0], parts[1], parts[2])
        if (!f || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(res, 404, { error: 'File not found' })
        res.setHeader('Content-Type', MIME[path.extname(f).slice(1).toLowerCase()] ?? 'application/octet-stream')
        res.setHeader('Content-Length', fs.statSync(f).size)
        fs.createReadStream(f).pipe(res)
        return
      }
      return send(res, 404, { error: 'Not found' })
    } catch (e) {
      return send(res, 500, { error: e instanceof Error ? e.message : 'error' })
    }
  }

  return {
    name: 'acos-source-of-truth-library',
    configureServer: (s) => void s.middlewares.use(handler),
    configurePreviewServer: (s) => void s.middlewares.use(handler),
  }
}
