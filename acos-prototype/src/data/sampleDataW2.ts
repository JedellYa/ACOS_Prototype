/**
 * SAMPLE DATA for Workflow 2 (end-to-end request, process map v10).
 * Invented, neutral content only. Edit here to change what "Load sample" fills in.
 * Source-of-truth text uses a simple line format (see the hints in the intake screen):
 *   product info : "Label: value" per line
 *   claims       : one claim per line; prefix "Not approved:" to mark one as unapproved
 *   guidelines   : free lines; "Avoid: term, term" lists avoided terms
 *   retailer     : "Title max 150", "Bullets max 200", ... and "Avoid: ..." lines
 */
import type { ElementKey } from '../domain/types'
import type { ProductRow } from '../domain/w2'

export interface SampleRetailer {
  id: string
  name: string
  agent: string
  guidelines: string
  /** folder under Retailers/ in the source-of-truth library; the latest file there is loaded when this retailer is picked */
  library?: string
}

export const RETAILERS: SampleRetailer[] = [
  {
    id: 'rA',
    name: 'Sample Retailer A (Amazon-style)',
    agent: 'Retailer agent A (illustrative)',
    guidelines: [
      'Title max 150 characters',
      'Highlight max 120 characters',
      'Bullets max 200 characters each',
      'Description max 2000 characters',
      'Keywords max 250 characters',
      'No pricing, shipping or promotional wording',
      'Avoid: free shipping, guarantee, on sale, best seller',
    ].join('\n'),
  },
  {
    id: 'rB',
    name: 'Sample Retailer B',
    agent: 'Retailer agent B (illustrative)',
    guidelines: [
      'Title max 100 characters',
      'Highlight max 90 characters',
      'Bullets max 140 characters each',
      'Description max 1200 characters',
      'Keywords max 150 characters',
      'Avoid: free delivery, guaranteed, lowest price, bestseller',
    ].join('\n'),
  },
  {
    id: 'rC',
    name: 'Sample Retailer C',
    agent: 'Retailer agent C (illustrative)',
    guidelines: [
      'Title max 120 characters',
      'Bullets max 180 characters each',
      'Description max 1500 characters',
      'Avoid: discount, limited offer, guarantee',
    ].join('\n'),
  },
  { id: 'amazon', name: 'Amazon', agent: 'Retailer agent: Amazon (illustrative)', guidelines: '', library: 'Amazon' },
  { id: 'walmart', name: 'Walmart', agent: 'Retailer agent: Walmart (illustrative)', guidelines: '', library: 'Walmart' },
  { id: 'target', name: 'Target', agent: 'Retailer agent: Target (illustrative)', guidelines: '', library: 'Target' },
  { id: 'baseline', name: 'Any other retailer (baseline)', agent: 'Retailer agent: baseline (illustrative)', guidelines: '', library: 'Any retailer (baseline)' },
]

export interface SampleSources {
  productInfo: string
  claims: string
  brand: string
}

const BRAND_SAMPLE = [
  'Title order: product name, product type, key benefit, size.',
  'Bullets: start with a short benefit label, then one idea per bullet.',
  'No medical language; use only approved claims.',
  'Avoid: best, #1, number one, miracle, cure, treat',
].join('\n')

export const SAMPLE_NEW: SampleSources & { gtin: string; name: string; function: string; variant: string; size: string } = {
  gtin: '0000000000031',
  name: 'Sample Product D – Roll-on Deodorant 50 ml',
  function: 'Roll-on Deodorant',
  variant: 'Fresh',
  size: '50 ml',
  productInfo: [
    'Product name: Sample Product D',
    'Product type: Roll-on deodorant',
    'Size: 50 ml roll-on',
    'Formula: Alcohol free, gentle on skin',
    'Fragrance: Fresh, light scent',
    'Application: Smooth glide, dries quickly',
    'Packaging: Recyclable bottle where facilities exist',
    'Testing: Dermatologist tested',
  ].join('\n'),
  claims: [
    'Gentle on skin',
    'Dermatologist tested',
    'Not approved: 24-hour protection guaranteed',
    'Not approved: 100% natural',
  ].join('\n'),
  brand: BRAND_SAMPLE,
}

export interface ExistingProduct extends SampleSources {
  gtin: string
  name: string
  function: string
  variant: string
  size: string
  lastSubmitted: string
  /** brand this GTIN belongs to (matches a folder name in the library, or DEMO_BRAND) */
  brandName: string
  /** content currently live / last submitted, per element (may be thin or non-compliant on purpose) */
  existing: Partial<Record<ElementKey, string>>
}

export const DEMO_BRAND = 'Demo (sample brand)'

const CLAIMS_BODY = ['Gentle on skin', 'Moisturising formula', 'Dermatologist tested', 'Not approved: Clinically proven to heal dry skin', 'Not approved: 100% natural'].join('\n')
const CLAIMS_DEO = ['Gentle on skin', 'Dermatologist tested', 'Not approved: 24-hour protection guaranteed', 'Not approved: 100% natural'].join('\n')

function bodyWash(gtin: string, variant: string, size: string, scent: string, existing: ExistingProduct['existing'], lastSubmitted: string): ExistingProduct {
  return {
    gtin,
    name: `Sample Product A – ${variant} Body Wash ${size}`,
    function: 'Body Wash',
    variant,
    size,
    lastSubmitted,
    brandName: DEMO_BRAND,
    productInfo: [
      'Product name: Sample Product A',
      'Product type: Moisturising body wash',
      `Size: ${size} pump bottle`,
      'Key ingredient: Moisturising cream',
      'Formula: pH balanced, gentle on skin',
      `Fragrance: ${scent}`,
      'Packaging: Recyclable bottle where facilities exist',
      'Testing: Dermatologist tested',
    ].join('\n'),
    claims: CLAIMS_BODY,
    brand: BRAND_SAMPLE,
    existing,
  }
}

const CATALOGUE_BASE: ExistingProduct[] = [
  // Knorr Bone Broth: no facts or claims here on purpose. They come from the Knorr library folders (scoped by GTIN).
  ...[
    ['48001021006', 'Chicken Flavor'],
    ['48001021013', 'Beef Flavor'],
    ['48001021082', 'Variety Pack'],
  ].map(([gtin, variant]): ExistingProduct => ({
    gtin,
    name: `Knorr Bone Broth ${variant} (15 on-the-go sticks)`,
    function: 'Bone Broth',
    variant,
    size: '15 sticks',
    lastSubmitted: '2026-10-01',
    brandName: 'Knorr',
    productInfo: '',
    claims: '',
    brand: '',
    existing: {},
  })),
  {
    ...bodyWash(
      '0000000000017',
      'Vanilla',
      '400 ml',
      'Soft sweet vanilla',
      {
        title: 'Sample Product A body wash',
        highlight: 'Body wash for soft skin.',
        bullet1: 'Gentle body wash.',
        bullet2: 'Contains moisturising cream so skin feels soft after every wash and stays comfortable all day long.',
        bullet3: '100% natural and the best body wash you can buy.',
        description: 'A body wash for everyday use.',
        keywords: 'wash',
      },
      '2026-09-14',
    ),
    name: 'Sample Dove-style Product A – Moisturising Body Wash 400 ml',
  },
  {
    gtin: '0000000000024',
    name: 'Sample Product C – Nourishing Shampoo 250 ml',
    function: 'Shampoo',
    variant: 'Fruity',
    size: '250 ml',
    lastSubmitted: '2026-08-02',
    brandName: DEMO_BRAND,
    productInfo: [
      'Product name: Sample Product C',
      'Product type: Nourishing shampoo',
      'Size: 250 ml bottle',
      'Formula: Mild daily-use formula',
      'Fragrance: Fresh fruity',
      'Packaging: Recyclable bottle where facilities exist',
    ].join('\n'),
    claims: ['Mild daily-use formula', 'Nourishing care', 'Not approved: Repairs damaged hair in one wash'].join('\n'),
    brand: BRAND_SAMPLE,
    existing: {
      title: 'Sample Product C Nourishing Shampoo for daily use, 250 ml',
      highlight: 'A mild, nourishing shampoo with a fresh fruity scent for daily use.',
      bullet1: 'MILD FORMULA – Mild daily-use formula suitable for regular washing.',
      bullet2: 'NOURISHING CARE – Nourishing care for hair that feels soft and manageable.',
    },
  },
  // Shape 1: same variant (Vanilla), different function
  {
    gtin: '0000000000048',
    name: 'Sample Product A – Vanilla Dry Spray 150 ml',
    function: 'Dry Spray',
    variant: 'Vanilla',
    size: '150 ml',
    lastSubmitted: '2026-09-30',
    brandName: DEMO_BRAND,
    productInfo: [
      'Product name: Sample Product A',
      'Product type: Dry spray deodorant',
      'Size: 150 ml aerosol can',
      'Formula: Alcohol free, gentle on skin',
      'Fragrance: Soft sweet vanilla',
      'Application: Dries instantly, no residue',
      'Packaging: Recyclable can where facilities exist',
      'Testing: Dermatologist tested',
    ].join('\n'),
    claims: CLAIMS_DEO,
    brand: BRAND_SAMPLE,
    existing: { title: 'Sample Product A dry spray', highlight: 'Dry spray deodorant.', bullet1: 'Quick drying.' },
  },
  {
    gtin: '0000000000055',
    name: 'Sample Product A – Vanilla Deodorant Stick 50 g',
    function: 'Deodorant Stick',
    variant: 'Vanilla',
    size: '50 g',
    lastSubmitted: '2026-09-30',
    brandName: DEMO_BRAND,
    productInfo: [
      'Product name: Sample Product A',
      'Product type: Deodorant stick',
      'Size: 50 g stick',
      'Formula: Alcohol free, gentle on skin',
      'Fragrance: Soft sweet vanilla',
      'Application: Smooth glide, dries quickly',
      'Packaging: Recyclable pack where facilities exist',
      'Testing: Dermatologist tested',
    ].join('\n'),
    claims: CLAIMS_DEO,
    brand: BRAND_SAMPLE,
    existing: { title: 'Sample Product A deodorant stick, 50 g', bullet1: 'Smooth glide that dries quickly and is 24-hour protection guaranteed.' },
  },
  // Shape 2: same function (Body Wash), different variant
  bodyWash('0000000000062', 'Chocolate', '400 ml', 'Warm cocoa', { title: 'Sample Product A chocolate body wash' }, '2026-07-21'),
  bodyWash('0000000000079', 'Strawberry', '400 ml', 'Sweet strawberry', {}, '2026-07-21'),
  // Shape 3: same function + variant (Body Wash, Vanilla), different size
  bodyWash('0000000000086', 'Vanilla', '250 ml', 'Soft sweet vanilla', { title: 'Sample Product A vanilla body wash 250 ml', highlight: 'Vanilla body wash for soft skin.' }, '2026-08-11'),
  bodyWash('0000000000093', 'Vanilla', '700 ml', 'Soft sweet vanilla', { title: 'Sample Product A vanilla body wash family size', bullet1: 'Gentle body wash in a big refill-friendly bottle.' }, '2026-08-11'),
]

/** Vaseline has no GTIN list of its own yet: it gets a copy of the demo sample products under placeholder GTINs (the 8th digit is 1 instead of 0), so the tick list and shape groups work the same way. */
const vaselineGtin = (g: string) => `${g.slice(0, 7)}1${g.slice(8)}`
const VASELINE_SAMPLE: ExistingProduct[] = CATALOGUE_BASE.filter((p) => p.brandName === DEMO_BRAND).map((p) => ({
  ...p,
  gtin: vaselineGtin(p.gtin),
  brandName: 'Vaseline',
  name: p.name.replace(/^Sample (Dove-style )?Product/, 'Vaseline sample product'),
}))
export const EXISTING_CATALOGUE: ExistingProduct[] = [...CATALOGUE_BASE, ...VASELINE_SAMPLE]

/** Ready-made groups for the demo, one per shape. */
export const SAMPLE_GROUPS: { id: string; label: string; gtins: string[] }[] = [
  { id: 'shape1', label: 'Shape 1 · Vanilla: Body Wash, Dry Spray, Deodorant Stick', gtins: ['0000000000017', '0000000000048', '0000000000055'] },
  { id: 'shape2', label: 'Shape 2 · Body Wash: Vanilla, Chocolate, Strawberry', gtins: ['0000000000017', '0000000000062', '0000000000079'] },
  { id: 'shape3', label: 'Shape 3 · Vanilla Body Wash: 250 / 400 / 700 ml', gtins: ['0000000000086', '0000000000017', '0000000000093'] },
  { id: 'shape4', label: 'Shape 4 · Mixed', gtins: ['0000000000017', '0000000000086', '0000000000048', '0000000000062'] },
]

/** The shape groups for a brand that has the sample products (Demo, Vaseline); none for others. */
export const sampleGroupsFor = (brand: string) => (brand === DEMO_BRAND ? SAMPLE_GROUPS : brand === 'Vaseline' ? SAMPLE_GROUPS.map((g) => ({ ...g, gtins: g.gtins.map(vaselineGtin) })) : [])

export const catalogueRow = (p: ExistingProduct): ProductRow => ({ gtin: p.gtin, name: p.name, function: p.function, variant: p.variant, size: p.size, facts: p.productInfo, brandName: p.brandName })
export const REJECTION_REASONS = [
  { id: 'content', label: 'Content issue', routed: 'Routed back to 00 Intake (content is reworked)' },
  { id: 'attribute', label: 'Attribute issue', routed: 'Routed to PIM (outside this prototype); nothing to resend here' },
  { id: 'technical', label: 'Technical issue', routed: 'Resend from 08 (no content change)' },
] as const

/** Brand the data warehouse holds this GTIN under (undefined when unknown). */
export const catalogueBrand = (gtin: string): string | undefined => EXISTING_CATALOGUE.find((p) => p.gtin === gtin)?.brandName
