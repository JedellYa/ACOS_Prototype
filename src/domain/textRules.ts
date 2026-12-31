import type { ElementKey } from './types'

/**
 * Retailer text rules, read from the library lines ("Mandatory - Title: ...", "Recommended - Bullets: ...").
 * Each sentence is matched against a fixed vocabulary of rule phrasings. A matched sentence becomes a check
 * (Mandatory = fail, Recommended = warn); a sentence with no match is listed as "needs human review" so it is
 * never silently dropped. Rules about images, video, A+ and Brand Story are out of scope for text content.
 */

export type RuleKind = 'content' | 'format'
export interface TextRule {
  id: string
  keys: ElementKey[]
  severity: 'fail' | 'warn'
  kind: RuleKind
  /** the library sentence this came from, shown in the check detail */
  source: string
  /** violation message, '' when the text complies */
  test: (text: string) => string
  /** deterministic repair used by the generator (format rules only) */
  fix?: (text: string) => string
}
/** A rule that compares elements, e.g. "no repeat of title wording". Checked on the whole content package. */
export interface CrossRule {
  id: string
  severity: 'fail' | 'warn'
  source: string
  test: (c: Partial<Record<ElementKey, string>>) => string
}
/** A bullet-count rule ("4 or more", "3–10 features"). */
export interface CountRule {
  id: string
  severity: 'fail' | 'warn'
  source: string
  min: number
  max: number
}
export interface ManualRule {
  id: string
  severity: 'fail' | 'warn'
  keys: ElementKey[]
  source: string
}
export interface CompiledRules {
  textRules: TextRule[]
  crossRules: CrossRule[]
  countRules: CountRule[]
  manual: ManualRule[]
}

const BULLETS: ElementKey[] = ['bullet1', 'bullet2', 'bullet3', 'bullet4', 'bullet5', 'bullet6']
const KEY_OF: [RegExp, ElementKey[]][] = [
  [/^title$/i, ['title']],
  [/^(item )?highlights?$/i, ['highlight']],
  [/^(bullets?|key features?)$/i, BULLETS],
  [/^description$/i, ['description']],
  [/^keywords?$/i, ['keywords']],
]

export const PROMO = /\b(free (shipping|delivery)|on sale|sale|discounts?|\d+\s?% off|limited[- ]time|limited offer|best price|lowest price|best[- ]?seller|buy now|coupon|special offer|deal of the day)\b/i
export const URLS = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|co|io)\b)/i
export const PRICING = /[$£€]|\b(price[sd]?|pricing|usd|dollars?)\b/i
export const EMOJI = /\p{Extended_Pictographic}/u
const RETAILER_NAMES = /\b(?:[Aa]mazon|[Ww]almart|[Cc]ostco|[Kk]roger|Target)\b/
const AUTHENTIC = /\b(authentic|authenticity|genuine)\b/i
export const STOP = new Set('the and for with from that this your you are was were has have its our all any can will not but into out per one two three more than each own use used'.split(' '))
const SYMBOLS = /[!$?_{}^~*™®<>|\\@#=+•·▪◦►→←↑↓]/g

export const words = (t: string) => t.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []
/** Words that carry meaning (no stop words, no 1–2 letter words). */
export const contentWords = (t: string) => words(t).filter((w) => w.length > 2 && !STOP.has(w))
/** True when two or more words in a row occur twice in the text ("Bone Broth … Bone broth"). */
export function repeatsPhrase(t: string): boolean {
  const w = words(t)
  const seen = new Set<string>()
  for (let i = 0; i + 1 < w.length; i++) {
    if (STOP.has(w[i]) || STOP.has(w[i + 1])) continue
    const bg = `${w[i]} ${w[i + 1]}`
    if (seen.has(bg)) return true
    seen.add(bg)
  }
  return false
}
export const wordCount = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0)
const num = (s: string) => Number(s.replace(/,/g, ''))

function repeats(text: string, max: number): string {
  const seen = new Map<string, number>()
  for (const w of words(text)) if (w.length > 2 && !STOP.has(w)) seen.set(w, (seen.get(w) ?? 0) + 1)
  const over = [...seen].filter(([, n]) => n > max).map(([w, n]) => `"${w}" ×${n}`)
  return over.length ? `word repeated more than ${max} times: ${over.join(', ')}` : ''
}

/** Longest run of consecutive words two texts share. */
export function sharedRun(a: string, b: string): { n: number; text: string } {
  const A = words(a)
  const B = words(b)
  let best = { n: 0, text: '' }
  const prev = new Array<number>(B.length + 1).fill(0)
  for (let i = 1; i <= A.length; i++) {
    let diag = 0
    for (let j = 1; j <= B.length; j++) {
      const tmp = prev[j]
      prev[j] = A[i - 1] === B[j - 1] ? diag + 1 : 0
      if (prev[j] > best.n) best = { n: prev[j], text: A.slice(i - prev[j], i).join(' ') }
      diag = tmp
    }
  }
  return best
}

const stripEnd = (t: string) => t.replace(/[\s.!?;:,]+$/, '')
const capFirst = (t: string) => t.replace(/^(\s*)(\p{Ll})/u, (_, s: string, c: string) => s + c.toUpperCase())
const letters = (t: string) => t.replace(/[^\p{L}]/gu, '')
const isAllCaps = (t: string) => letters(t).length > 3 && t === t.toUpperCase()
const titleCase = (t: string) => t.toLowerCase().replace(/(^|[\s(–-])(\p{L})/gu, (_, p: string, c: string) => p + c.toUpperCase())

function splitSentences(s: string): string[] {
  const safe = s.replace(/\b(incl|e\.g|i\.e|approx|etc)\./gi, (m) => m.replace('.', '\u0001'))
  return safe
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/)
    .map((x) => x.replace(/\u0001/g, '.').trim())
    .filter(Boolean)
}

/** Turn one sentence into zero or more rules. Returns the rules; an empty list means the sentence is not understood. */
const JUDGEMENT = /competitor( references| names| mentions)?|unsubstantiated|brand first|title case|lead with|strongest (benefit )?first|benefit-led|unique copy|matching the packaging|one benefit each|open (on|with)|identify, convince/

function fromSentence(sentence: string, keys: ElementKey[], severity: 'fail' | 'warn', src: string, n: { i: number }): { text: TextRule[]; cross: CrossRule[]; count: CountRule[]; handled: boolean; manual: string[] } {
  const s = sentence.toLowerCase()
  const text: TextRule[] = []
  const cross: CrossRule[] = []
  const count: CountRule[] = []
  let handled = false
  const manual: string[] = []
  const add = (kind: RuleKind, test: TextRule['test'], fix?: TextRule['fix']) => {
    text.push({ id: `t${n.i++}`, keys, severity, kind, source: src, test, fix })
    handled = true
  }

  // character ranges "10–255 characters", "50–75 characters" (the max end of a mandatory range is the hard limit, already checked)
  const cr = s.match(/(\d[\d,]*)\s*[–-]\s*(\d[\d,]*)\s*characters/)
  if (cr) {
    const lo = num(cr[1])
    const hi = num(cr[2])
    add('format', (t) => (t.trim().length && t.trim().length < lo ? `${t.trim().length} characters, below ${lo}` : severity === 'warn' && t.trim().length > hi ? `${t.trim().length} characters, above ${hi}` : ''))
  }
  if (/\b\d[\d,]*\s*characters?\b.*\b(or fewer|max)/.test(s) || /\bmax\w*\b.*characters/.test(s) || /system max/.test(s)) handled = true
  // word counts "150+ words", "150–350 words"
  const wr = s.match(/(\d[\d,]*)\s*\+\s*words?/)
  if (wr) add('format', (t) => (t.trim() && wordCount(t) < num(wr[1]) ? `${wordCount(t)} words, at least ${num(wr[1])} needed` : ''))
  const wr2 = s.match(/(\d[\d,]*)\s*[–-]\s*(\d[\d,]*)\s*words/)
  if (wr2) add('format', (t) => (t.trim() && (wordCount(t) < num(wr2[1]) || wordCount(t) > num(wr2[2])) ? `${wordCount(t)} words, expected ${num(wr2[1])}–${num(wr2[2])}` : ''))
  // bullet counts
  if (keys === BULLETS) {
    const atLeast = s.match(/at least (\d+)/) ?? s.match(/\b(\d+) or more\b/)
    const range = s.match(/\b(\d+)\s*[–-]\s*(\d+)\s*(features|bullets)/)
    if (range) count.push({ id: `c${n.i++}`, severity, source: src, min: Number(range[1]), max: Number(range[2]) })
    else if (atLeast) count.push({ id: `c${n.i++}`, severity, source: src, min: Number(atLeast[1]), max: 6 })
    if (range || atLeast) handled = true
  }
  if (/\ball[- ]caps\b/.test(s) || /proper capitali[sz]ation/.test(s)) add('format', (t) => (isAllCaps(t) ? 'text is in ALL CAPS' : ''), (t) => (isAllCaps(t) ? titleCase(t) : t))
  if (/start with a capital|capitali[sz]e|capitali[sz]ed fragments|sentence-case starter/.test(s)) add('format', (t) => (t.trim() && /^\p{Ll}/u.test(t.trim()) ? 'does not start with a capital letter' : ''), capFirst)
  if (/no end punctuation/.test(s)) add('format', (t) => (/[.!?;:,]\s*$/.test(t) ? 'ends with punctuation' : ''), stripEnd)
  if (/no word used more than twice|repeated keywords?|keyword stuffing/.test(s)) add('format', (t) => repeats(t, 2))
  if (/promo/.test(s) || /advertising/.test(s)) add('content', (t) => (PROMO.test(t) ? `promotional wording "${t.match(PROMO)![0]}"` : ''))
  if (/\burls?\b/.test(s)) add('content', (t) => (URLS.test(t) ? `contains a URL ("${t.match(URLS)![0]}")` : ''))
  if (/\bpric(e|ing)\b/.test(s)) add('content', (t) => (PRICING.test(t) ? `contains pricing ("${t.match(PRICING)![0]}")` : ''))
  if (/retailer names/.test(s)) add('content', (t) => (RETAILER_NAMES.test(t) ? `names a retailer ("${t.match(RETAILER_NAMES)![0]}")` : ''))
  if (/authenticity|authentic/.test(s)) add('content', (t) => (AUTHENTIC.test(t) ? `authenticity claim ("${t.match(AUTHENTIC)![0]}")` : ''))
  if (/\bno html\b|\bhtml\b.*\bno\b/.test(s) && !/incl\. html/.test(s)) add('format', (t) => (/<\/?[a-z][^>]*>/i.test(t) ? 'contains HTML' : ''), (t) => t.replace(/<\/?[a-z][^>]*>/gi, ' ').replace(/\s{2,}/g, ' ').trim())
  if (/\blists?\b|numbered/.test(s) && /\bno\b/.test(s)) add('format', (t) => (/^\s*(\d+[.)]|[-*•])\s/m.test(t) ? 'contains a list' : ''), (t) => t.replace(/^\s*(\d+[.)]|[-*•])\s+/gm, ''))
  if (/one (plain-text |continuous )?paragraph/.test(s)) add('format', (t) => (/\n/.test(t.trim()) ? 'is not one paragraph' : ''), (t) => t.replace(/\s*\n+\s*/g, ' '))
  if (/emoji/.test(s)) add('content', (t) => (EMOJI.test(t) ? 'contains an emoji' : ''))
  if (/bullet symbols|special-character bullets/.test(s)) add('content', (t) => (/[•·▪◦►→←↑↓]/.test(t) ? 'contains a bullet symbol or arrow' : ''))
  // forbidden symbols: any symbol named in a sentence that bans things
  if (/\bno\b|symbols|without/.test(s)) {
    const named = [...new Set(sentence.match(SYMBOLS) ?? [])]
    if (named.length) add('content', (t) => { const hit = named.filter((c) => t.includes(c)); return hit.length ? `contains ${hit.map((c) => `"${c}"`).join(' ')}` : '' })
  }
  // cross-element
  if (keys.length === 1 && keys[0] === 'highlight' && /no repeat of title wording/.test(s)) {
    cross.push({ id: `x${n.i++}`, severity, source: src, test: (c) => { const r = sharedRun(c.highlight ?? '', c.title ?? ''); return c.highlight && c.title && r.n >= 3 ? `repeats title wording ("${r.text}")` : '' } })
    handled = true
  }
  if (keys === BULLETS && /duplicate the description/.test(s)) {
    cross.push({ id: `x${n.i++}`, severity, source: src, test: (c) => bulletsVsDescription(c) })
    handled = true
  }
  if (keys.length === 1 && keys[0] === 'description' && /(never|do(n't| not)) repeat the bullets/.test(s)) {
    cross.push({ id: `x${n.i++}`, severity, source: src, test: (c) => bulletsVsDescription(c) })
    handled = true
  }
  if (keys.length === 1 && keys[0] === 'highlight' && /comma-separated/.test(s)) add('format', (t) => (t.trim() && !t.includes(',') ? 'is not a comma-separated list of phrases' : ''))
  // wording the library asks for that only a person can judge: handled sentences still list these for review
  const judgement = s.match(JUDGEMENT)
  if (judgement) manual.push(judgement[0])
  if (/needs a compliant \d+-character title/.test(s)) handled = true
  return { text, cross, count, handled, manual }
}

function bulletsVsDescription(c: Partial<Record<ElementKey, string>>): string {
  const d = c.description ?? ''
  if (!d.trim()) return ''
  for (const k of BULLETS) {
    const b = c[k] ?? ''
    if (!b.trim()) continue
    const r = sharedRun(b, d)
    if (r.n >= 8) return `${k} and the description share "${r.text}"`
  }
  return ''
}

/** Compile the rule lines of one retailer guideline text. */
export function compileTextRules(lines: string[]): CompiledRules {
  const out: CompiledRules = { textRules: [], crossRules: [], countRules: [], manual: [] }
  const n = { i: 1 }
  for (const line of lines) {
    const m = line.match(/^(mandatory|recommended)\s*-\s*([^:]+):\s*(.+)$/i)
    if (!m) continue
    const keys = KEY_OF.find(([re]) => re.test(m[2].trim()))?.[1]
    if (!keys) continue // images, video, A+, Brand Story: not text content
    const severity = /^mandatory/i.test(m[1]) ? 'fail' : 'warn'
    for (const sentence of splitSentences(m[3])) {
      const src = `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} – ${m[2].trim()}: ${sentence}`
      const r = fromSentence(sentence, keys, severity, src, n)
      out.textRules.push(...r.text)
      out.crossRules.push(...r.cross)
      out.countRules.push(...r.count)
      if (!r.handled) out.manual.push({ id: `m${n.i++}`, severity, keys, source: src })
      else if (r.manual.length) out.manual.push({ id: `m${n.i++}`, severity, keys, source: `${src} (judgement: ${r.manual.join(', ')})` })
    }
  }
  return out
}

/** Violations of the compiled rules for one element. */
export function textViolations(rules: TextRule[], key: ElementKey, text: string, only?: RuleKind): { rule: TextRule; why: string }[] {
  if (!text.trim()) return []
  return rules
    .filter((r) => r.keys.includes(key) && (!only || r.kind === only))
    .map((rule) => ({ rule, why: rule.test(text) }))
    .filter((x) => x.why)
}

/** Apply every format repair that has one. */
export function conform(rules: TextRule[], key: ElementKey, text: string): string {
  let t = text
  for (const r of rules) if (r.fix && r.keys.includes(key)) t = r.fix(t)
  return t.trim()
}
