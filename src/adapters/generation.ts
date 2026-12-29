import { ALTERNATES, ALTERNATES_BY_PRODUCT, DRAFTS, INITIAL_DRAFT } from '../data/sampleData'
import type { ElementKey, GeneratedContent, GeneratedPiece, Guideline, Claim, Product, RetailerRules } from '../domain/types'
import { ELEMENT_KEYS } from '../domain/types'

export interface GenerationInput {
  product: Product
  claims: Claim[]
  guidelines: Guideline[]
  rules: RetailerRules
  retailer: string
  /** which elements to produce; omit for all */
  keys?: ElementKey[]
  /** how many times this element has been regenerated (mock uses it to cycle outputs) */
  attempt?: number
  /** optional copywriter instruction for a section rewrite */
  instruction?: string
  currentText?: string
}

/**
 * Seam for a real generation service. The prototype ships only `mockAdapter`;
 * swap it by implementing this interface – no UI code needs to change.
 */
export interface GenerationAdapter {
  generateContent(input: GenerationInput): Promise<Partial<GeneratedContent>>
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** MOCKED: returns scripted text after a short fake delay. No model is called. */
export const mockAdapter: GenerationAdapter = {
  async generateContent(input) {
    await delay(input.keys && input.keys.length === 1 ? 700 : 1400)
    const keys = input.keys ?? ELEMENT_KEYS
    const draft = DRAFTS[input.product.id] ?? INITIAL_DRAFT
    const alternates = ALTERNATES_BY_PRODUCT[input.product.id] ?? ALTERNATES
    const out: Partial<GeneratedContent> = {}
    for (const k of keys) {
      const attempt = input.attempt ?? 0
      let piece: GeneratedPiece
      if (input.instruction && input.currentText) {
        piece = rewrite(k, input.instruction, input.currentText, attempt, alternates)
      } else if (attempt === 0 && !input.keys) {
        piece = draft[k]
      } else {
        const alts = alternates[k]
        piece = alts[attempt % alts.length]
      }
      out[k] = { ...piece, sourceRefs: [...piece.sourceRefs] }
    }
    return out
  },
}

function rewrite(
  k: ElementKey,
  instruction: string,
  current: string,
  attempt: number,
  alternates: typeof ALTERNATES = ALTERNATES,
): GeneratedPiece {
  const alts = alternates[k]
  const base = alts[attempt % alts.length]
  const ins = instruction.toLowerCase()
  if (/short|trim|concise/.test(ins)) {
    const first = current.split(/[.,–-]/)[0].trim()
    return { text: first.length > 15 ? first + '.' : base.text, sourceRefs: base.sourceRefs }
  }
  return base
}

export const adapter: GenerationAdapter = mockAdapter
