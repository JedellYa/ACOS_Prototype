/**
 * SAMPLE DATA – the ONLY file you need to edit to swap the demo content.
 * Everything here is invented / neutral. No real Unilever, retailer or
 * consumer data. Replace with approved sample content before a client demo.
 */
import type {
  Claim,
  ElementKey,
  GeneratedContent,
  Guideline,
  Product,
  RetailerRules,
  ReuseSource,
} from '../domain/types'

export const PRODUCTS: Product[] = [
  {
    id: 'pA',
    name: 'Sample Dove-style Product A – Moisturising Body Wash 400 ml',
    category: 'Personal care / Body wash',
    scripted: true,
    gtin: '0000000000000',
    facts: [
      { id: 'f1', label: 'Product type', value: 'Body wash' },
      { id: 'f2', label: 'Size / format', value: '400 ml pump bottle' },
      { id: 'f3', label: 'Key ingredient (sample)', value: 'Moisturising cream' },
      { id: 'f4', label: 'Formula (sample)', value: 'pH balanced, gentle on skin' },
      { id: 'f5', label: 'Fragrance (sample)', value: 'Soft floral' },
      { id: 'f6', label: 'Packaging (sample)', value: 'Recyclable bottle where facilities exist' },
      { id: 'f7', label: 'Testing (sample)', value: 'Dermatologist tested' },
    ],
  },
  {
    id: 'pB',
    name: 'Sample Product B – Antiperspirant Spray 150 ml',
    category: 'Personal care / Deodorant',
    scripted: false,
    facts: [
      { id: 'f1', label: 'Product type', value: 'Antiperspirant spray' },
      { id: 'f2', label: 'Size / format', value: '150 ml aerosol' },
    ],
  },
  {
    id: 'pC',
    name: 'Sample Product C – Nourishing Shampoo 250 ml',
    category: 'Hair care / Shampoo',
    scripted: false,
    facts: [
      { id: 'f1', label: 'Product type', value: 'Shampoo' },
      { id: 'f2', label: 'Size / format', value: '250 ml bottle' },
    ],
  },
  {
    id: 'pD',
    name: 'Sample Vaseline-style Product D – Intensive Care Body Lotion 400 ml',
    category: 'Personal care / Body lotion',
    scripted: true,
    gtin: '0000000100000',
    facts: [
      { id: 'f1', label: 'Product type', value: 'Body lotion' },
      { id: 'f2', label: 'Size / format', value: '400 ml pump bottle' },
      { id: 'f3', label: 'Key ingredient (sample)', value: 'Micro-droplets of petroleum jelly' },
      { id: 'f4', label: 'Formula (sample)', value: 'Non-greasy, fast absorbing' },
      { id: 'f5', label: 'Fragrance (sample)', value: 'Lightly scented' },
      { id: 'f6', label: 'Packaging (sample)', value: 'Recyclable bottle where facilities exist' },
      { id: 'f7', label: 'Testing (sample)', value: 'Dermatologist tested' },
    ],
  },
]

export const CLAIMS: Claim[] = [
  { id: 'c1', text: 'Gentle on skin', approved: true, phrases: ['gentle on skin', 'gentle'] },
  { id: 'c2', text: 'Moisturising formula', approved: true, phrases: ['moisturising'] },
  { id: 'c3', text: 'Dermatologist tested', approved: true, phrases: ['dermatologist tested'] },
  {
    id: 'c4',
    text: 'Clinically proven to heal dry skin',
    approved: false,
    phrases: ['clinically proven', 'heals', 'heal '],
  },
  { id: 'c5', text: '100% natural', approved: false, phrases: ['100% natural'] },
]

export const GUIDELINES: Guideline[] = [
  { id: 'g1', text: 'Title order: brand-style name, product type, key benefit, size.', avoidTerms: [] },
  { id: 'g2', text: 'Bullets: start with a short benefit label, then one idea per bullet.', avoidTerms: [] },
  {
    id: 'g3',
    text: 'No superlatives or unverified comparisons.',
    avoidTerms: ['best', '#1', 'number one', 'miracle'],
  },
  {
    id: 'g4',
    text: 'No medical language; use only approved claims.',
    avoidTerms: ['cure', 'treat'],
  },
  { id: 'g5', text: 'Keywords are not repeated from the title verbatim.', avoidTerms: [] },
]

export const RETAILER_RULES: RetailerRules = {
  id: 'rAmz',
  name: 'Sample Retailer Rules (Amazon-style, placeholder)',
  limits: {
    title: { min: 20, max: 150 },
    highlight: { min: 20, max: 120 },
    bullet1: { min: 20, max: 200 },
    bullet2: { min: 20, max: 200 },
    bullet3: { min: 20, max: 200 },
    bullet4: { min: 20, max: 200 },
    bullet5: { min: 20, max: 200 },
    bullet6: { min: 20, max: 200 },
    description: { min: 100, max: 2000 },
    keywords: { min: 10, max: 250 },
  },
  avoidTerms: ['free shipping', 'guarantee', 'on sale', 'best seller'],
  notes: [
    { id: 'r1', text: 'Title max 150 characters (placeholder value)' },
    { id: 'r2', text: 'Bullets max 200 characters each (placeholder value)' },
    { id: 'r3', text: 'No pricing, shipping or promotional wording' },
    { id: 'r4', text: 'Description max 2000 characters (placeholder value)' },
  ],
}

export const OTHER_RETAILERS = ['Sample Retailer B', 'Sample Retailer C']

/**
 * PLACEHOLDER image spec for the sample retailer. Real retailer image
 * requirements are not modelled; these numbers are invented so the GCOS
 * brief has something concrete to show.
 */
export const RETAILER_IMAGE_SPEC = { aspect: '1:1', px: 1600, retailer: 'Amazon-style (sample rules)' }

/** What the mocked generator returns first. Bullet 3 deliberately breaks the rules. */
export const INITIAL_DRAFT: GeneratedContent = {
  title: {
    text: 'Sample Dove-style Product A Moisturising Body Wash, Gentle on Skin, 400 ml',
    sourceRefs: ['f1', 'f2', 'c1', 'c2', 'g1', 'r1'],
  },
  highlight: {
    text: 'A moisturising body wash with a gentle, pH balanced formula and a soft floral scent.',
    sourceRefs: ['f3', 'f4', 'f5', 'c2'],
  },
  bullet1: {
    text: 'GENTLE CLEANSING – Dermatologist tested formula that is gentle on skin.',
    sourceRefs: ['f4', 'f7', 'c1', 'c3', 'g2'],
  },
  bullet2: {
    text: 'MOISTURISING FORMULA – Contains moisturising cream so skin feels soft after every wash.',
    sourceRefs: ['f3', 'c2', 'g2'],
  },
  bullet3: {
    text: 'CLINICALLY PROVEN – Heals dry skin and is the best body wash you can buy.',
    sourceRefs: ['c4', 'g3'],
  },
  bullet4: {
    text: 'SOFT FLORAL SCENT – A light, fresh floral fragrance for everyday use.',
    sourceRefs: ['f5', 'g2'],
  },
  bullet5: {
    text: 'EASY TO USE – 400 ml pump bottle for convenient, mess-free dispensing.',
    sourceRefs: ['f2', 'g2'],
  },
  bullet6: {
    text: 'RECYCLABLE BOTTLE – Bottle is designed to be recycled where facilities exist.',
    sourceRefs: ['f6', 'g2'],
  },
  description: {
    text:
      'This moisturising body wash is made with a pH balanced, gentle formula and moisturising cream. ' +
      'It is dermatologist tested and leaves skin feeling soft and comfortable after every wash. ' +
      'The soft floral fragrance makes it a pleasant part of your daily routine, and the 400 ml pump bottle makes it easy to dispense the right amount. ' +
      'The bottle is recyclable where facilities exist.',
    sourceRefs: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'c1', 'c2', 'c3', 'r4'],
  },
  keywords: {
    text: 'body wash, moisturising body wash, gentle body wash, pH balanced, floral scent, pump bottle',
    sourceRefs: ['f1', 'f2', 'f4', 'f5', 'g5'],
  },
}

/** Alternative scripted outputs, cycled through on regenerate. All pass the checks. */
export const ALTERNATES: Record<ElementKey, { text: string; sourceRefs: string[] }[]> = {
  title: [
    {
      text: 'Sample Dove-style Product A Body Wash, Moisturising and Gentle on Skin, 400 ml Pump Bottle',
      sourceRefs: ['f1', 'f2', 'c1', 'c2', 'g1', 'r1'],
    },
    {
      text: 'Sample Dove-style Product A Moisturising Body Wash for Soft Skin, Dermatologist Tested, 400 ml',
      sourceRefs: ['f1', 'f2', 'c2', 'c3', 'g1', 'r1'],
    },
  ],
  highlight: [
    {
      text: 'Gentle on skin and moisturising, this pH balanced body wash leaves a soft floral scent.',
      sourceRefs: ['f4', 'f5', 'c1', 'c2'],
    },
    {
      text: 'Dermatologist tested body wash with moisturising cream for soft, comfortable skin.',
      sourceRefs: ['f3', 'f7', 'c2', 'c3'],
    },
  ],
  bullet1: [
    {
      text: 'GENTLE ON SKIN – A pH balanced formula that is dermatologist tested and gentle on skin.',
      sourceRefs: ['f4', 'f7', 'c1', 'c3', 'g2'],
    },
  ],
  bullet2: [
    {
      text: 'MOISTURISING CREAM – Moisturising formula helps skin feel soft and smooth after washing.',
      sourceRefs: ['f3', 'c2', 'g2'],
    },
  ],
  bullet3: [
    {
      text: 'SKIN-FRIENDLY CARE – Moisturising and gentle on skin, for a comfortable everyday clean.',
      sourceRefs: ['c1', 'c2', 'g2', 'g3'],
    },
    {
      text: 'DERMATOLOGIST TESTED – A gentle on skin formula you can use every day.',
      sourceRefs: ['c1', 'c3', 'g2'],
    },
  ],
  bullet4: [
    {
      text: 'FRESH FLORAL SCENT – A soft floral fragrance that lingers lightly after your wash.',
      sourceRefs: ['f5', 'g2'],
    },
  ],
  bullet5: [
    {
      text: 'PUMP BOTTLE – The 400 ml pump bottle dispenses an easy, controlled amount each time.',
      sourceRefs: ['f2', 'g2'],
    },
  ],
  bullet6: [
    {
      text: 'RECYCLABLE PACK – The bottle is recyclable where facilities exist; please check local rules.',
      sourceRefs: ['f6', 'g2'],
    },
  ],
  description: [
    {
      text:
        'Give your skin a gentle, moisturising clean with this body wash. Its pH balanced formula contains moisturising cream and is dermatologist tested. ' +
        'A soft floral scent adds a fresh feel to your daily routine. The 400 ml pump bottle is easy to use and is recyclable where facilities exist.',
      sourceRefs: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'c1', 'c2', 'c3', 'r4'],
    },
  ],
  keywords: [
    {
      text: 'body wash, shower gel, moisturising wash, sensitive skin care, floral body wash, 400 ml',
      sourceRefs: ['f1', 'f2', 'f5', 'g5'],
    },
  ],
}

/**
 * Vaseline-style lotion draft. Same shape as the body-wash draft above, and
 * bullet 3 breaks the rules in the same deliberate way (unapproved claim +
 * superlative), so the walkthrough teaches the same lesson on either product.
 */
export const INITIAL_DRAFT_D: GeneratedContent = {
  title: {
    text: 'Sample Vaseline-style Product D Intensive Care Body Lotion, Gentle on Skin, 400 ml',
    sourceRefs: ['f1', 'f2', 'c1', 'c2', 'g1', 'r1'],
  },
  highlight: {
    text: 'A moisturising body lotion with a non-greasy formula that absorbs fast.',
    sourceRefs: ['f3', 'f4', 'c2'],
  },
  bullet1: {
    text: 'DEEP MOISTURE – Moisturising formula with micro-droplets of petroleum jelly.',
    sourceRefs: ['f3', 'c2', 'g2'],
  },
  bullet2: {
    text: 'NON-GREASY – Absorbs fast so skin feels soft and comfortable, not sticky.',
    sourceRefs: ['f4', 'g2'],
  },
  bullet3: {
    text: 'CLINICALLY PROVEN – Heals very dry skin and is the best lotion you can buy.',
    sourceRefs: ['c4', 'g3'],
  },
  bullet4: {
    text: 'DERMATOLOGIST TESTED – A gentle on skin formula suitable for everyday use.',
    sourceRefs: ['f7', 'c1', 'c3', 'g2'],
  },
  bullet5: {
    text: 'EASY TO USE – 400 ml pump bottle for convenient, mess-free dispensing.',
    sourceRefs: ['f2', 'g2'],
  },
  bullet6: {
    text: 'RECYCLABLE BOTTLE – Bottle is designed to be recycled where facilities exist.',
    sourceRefs: ['f6', 'g2'],
  },
  description: {
    text:
      'This intensive care body lotion is made with micro-droplets of petroleum jelly to help lock in moisture. ' +
      'The non-greasy formula absorbs quickly and is dermatologist tested, leaving skin feeling soft and comfortable. ' +
      'It is lightly scented for everyday use, and the 400 ml pump bottle makes it easy to dispense the right amount. ' +
      'The bottle is recyclable where facilities exist.',
    sourceRefs: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'c1', 'c2', 'c3', 'r4'],
  },
  keywords: {
    text: 'body lotion, intensive care lotion, non-greasy lotion, dry skin lotion, pump bottle, 400 ml',
    sourceRefs: ['f1', 'f2', 'f4', 'g5'],
  },
}

/** Regenerate options for the Vaseline-style product. All pass the checks. */
export const ALTERNATES_D: Record<ElementKey, { text: string; sourceRefs: string[] }[]> = {
  title: [
    {
      text: 'Sample Vaseline-style Product D Body Lotion, Moisturising and Non-Greasy, 400 ml Pump Bottle',
      sourceRefs: ['f1', 'f2', 'c2', 'g1', 'r1'],
    },
    {
      text: 'Sample Vaseline-style Product D Intensive Care Lotion for Dry Skin, Dermatologist Tested, 400 ml',
      sourceRefs: ['f1', 'f2', 'c3', 'g1', 'r1'],
    },
  ],
  highlight: [
    { text: 'Non-greasy, fast absorbing body lotion that is gentle on skin.', sourceRefs: ['f4', 'c1'] },
    { text: 'Dermatologist tested lotion with a moisturising formula for soft skin.', sourceRefs: ['f7', 'c2', 'c3'] },
  ],
  bullet1: [{ text: 'MOISTURISING FORMULA – Helps lock in moisture for softer feeling skin.', sourceRefs: ['c2', 'g2'] }],
  bullet2: [{ text: 'FAST ABSORBING – A non-greasy lotion that sinks in quickly after smoothing on.', sourceRefs: ['f4', 'g2'] }],
  bullet3: [
    { text: 'EVERYDAY CARE – Moisturising and gentle on skin, for comfortable skin every day.', sourceRefs: ['c1', 'c2', 'g2', 'g3'] },
    { text: 'DERMATOLOGIST TESTED – A gentle on skin formula you can use daily.', sourceRefs: ['c1', 'c3', 'g2'] },
  ],
  bullet4: [{ text: 'LIGHTLY SCENTED – A soft, light fragrance that suits everyday use.', sourceRefs: ['f5', 'g2'] }],
  bullet5: [{ text: 'PUMP BOTTLE – The 400 ml pump dispenses a controlled amount each time.', sourceRefs: ['f2', 'g2'] }],
  bullet6: [{ text: 'RECYCLABLE PACK – The bottle is recyclable where facilities exist; check local rules.', sourceRefs: ['f6', 'g2'] }],
  description: [
    {
      text:
        'Help dry skin feel soft and comfortable with this intensive care body lotion. Micro-droplets of petroleum jelly help lock in moisture, ' +
        'and the non-greasy formula absorbs quickly. It is dermatologist tested and lightly scented for everyday use. ' +
        'The 400 ml pump bottle is easy to use and is recyclable where facilities exist.',
      sourceRefs: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'c1', 'c2', 'c3', 'r4'],
    },
  ],
  keywords: [
    { text: 'body lotion, dry skin lotion, non greasy moisturiser, daily body lotion, 400 ml pump', sourceRefs: ['f1', 'f2', 'f4', 'g5'] },
  ],
}

/** Scripted output per product. Products not listed here are "not scripted". */
export const DRAFTS: Record<string, GeneratedContent> = { pA: INITIAL_DRAFT, pD: INITIAL_DRAFT_D }
export const ALTERNATES_BY_PRODUCT: Record<string, Record<ElementKey, { text: string; sourceRefs: string[] }[]>> = {
  pA: ALTERNATES,
  pD: ALTERNATES_D,
}

/** Other sources for the "reuse" dialog – illustrative texts only. */
export const REUSE_SOURCES: ReuseSource[] = [
  {
    id: 'master',
    kind: 'origination',
    label: 'Sample master copy (Origination)',
    description:
      'Illustrative origination content. The retailer variant is an Adaptation that maps back to this master.',
    pieces: {
      title: {
        text: 'Sample Dove-style Product A Moisturising Body Wash for Soft, Gentle Skin, 400 ml Pump Bottle, Floral Scent',
        sourceRefs: ['f1', 'f2', 'c1', 'c2', 'g1', 'r1'],
      },
      highlight: {
        text: 'Moisturising body wash with a pH balanced, gentle formula; dermatologist tested, with a soft floral scent.',
        sourceRefs: ['f3', 'f4', 'f5', 'f7', 'c2', 'c3'],
      },
      bullet4: {
        text: 'SOFT FLORAL SCENT – A light floral fragrance designed for daily use.',
        sourceRefs: ['f5', 'g2'],
      },
      bullet5: {
        text: 'EASY DISPENSING – 400 ml pump bottle for a controlled amount every time.',
        sourceRefs: ['f2', 'g2'],
      },
    },
  },
  {
    id: 'retB',
    kind: 'other-retailer',
    label: 'Sample Retailer B copy',
    description:
      'Illustrative copy written for another retailer. Contains wording that breaks the Amazon-style rules, so you can see the checks react.',
    pieces: {
      title: {
        text: 'Sample Dove-style Product A Body Wash 400 ml – Free Shipping, Best Seller',
        sourceRefs: ['f1', 'f2'],
      },
      highlight: {
        text: 'Our gentle, moisturising body wash – dermatologist tested, with a soft floral scent.',
        sourceRefs: ['f3', 'f5', 'c1', 'c2', 'c3'],
      },
      bullet6: {
        text: 'ECO-AWARE – Recyclable bottle where facilities exist. Satisfaction guarantee included.',
        sourceRefs: ['f6'],
      },
    },
  },
]
