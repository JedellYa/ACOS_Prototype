import type { Check, Claim, ElementKey, Elements, Guideline, RetailerRules } from './types'
import { ELEMENT_KEYS } from './types'
import { textViolations } from './textRules'

/** Pure checks over text + rules + claims. Re-run on every render, so edits update live. */
export function checkElement(
  key: ElementKey,
  text: string,
  rules: RetailerRules,
  claims: Claim[],
  guidelines: Guideline[],
): Check[] {
  const out: Check[] = []
  const lower = text.toLowerCase()
  const len = text.trim().length
  const lim = rules.limits[key]

  if (len === 0) {
    out.push({ id: 'len', label: 'Length', status: 'fail', detail: 'Empty – text is required.' })
  } else if (len > lim.max) {
    out.push({ id: 'len', label: 'Length', status: 'fail', detail: `${len}/${lim.max} characters – ${len - lim.max} over the limit.` })
  } else if (lim.min && len < lim.min) {
    out.push({ id: 'len', label: 'Length', status: 'warn', detail: `${len} characters – below the recommended minimum of ${lim.min}.` })
  } else {
    out.push({ id: 'len', label: 'Length', status: 'pass', detail: `${len}/${lim.max} characters.` })
  }

  const avoid = [
    ...rules.avoidTerms.map((t) => ({ t, src: 'retailer rules' })),
    ...guidelines.flatMap((g) => g.avoidTerms.map((t) => ({ t, src: 'brand guide' }))),
  ]
  const hits = avoid.filter((a) => lower.includes(a.t.toLowerCase()))
  out.push(
    hits.length
      ? { id: 'avoid', label: 'Avoid-terms', status: 'fail', detail: hits.map((h) => `"${h.t}" (${h.src})`).join(', ') }
      : { id: 'avoid', label: 'Avoid-terms', status: 'pass', detail: 'No avoided terms found.' },
  )

  const tr = rules.compiled?.textRules ?? []
  if (tr.length && len > 0) {
    const v = textViolations(tr, key, text)
    for (const { rule, why } of v) out.push({ id: `rule-${rule.id}`, label: 'Retailer rule', status: rule.severity, detail: `${why[0].toUpperCase()}${why.slice(1)}. (${rule.source})` })
    if (!v.length) out.push({ id: 'rules', label: 'Retailer rules', status: 'pass', detail: `${tr.filter((r) => r.keys.includes(key)).length} retailer text rule(s) met.` })
  }

  const bad = claims.filter((c) => !c.approved && c.phrases.some((p) => lower.includes(p.toLowerCase())))
  out.push(
    bad.length
      ? { id: 'claim', label: 'Claims', status: 'fail', detail: 'Unapproved claim: ' + bad.map((b) => `"${b.text}"`).join(', ') }
      : { id: 'claim', label: 'Claims', status: 'pass', detail: 'No unapproved claims detected.' },
  )
  return out
}

export const hasFail = (checks: Check[]) => checks.some((c) => c.status === 'fail')

export function failingKeys(
  elements: Elements,
  rules: RetailerRules,
  claims: Claim[],
  guidelines: Guideline[],
): ElementKey[] {
  return ELEMENT_KEYS.filter((k) => hasFail(checkElement(k, elements[k].text, rules, claims, guidelines)))
}
