import type { CompiledRules } from './textRules'

export type ElementKey =
  | 'title'
  | 'highlight'
  | 'bullet1'
  | 'bullet2'
  | 'bullet3'
  | 'bullet4'
  | 'bullet5'
  | 'bullet6'
  | 'description'
  | 'keywords'

export const ELEMENT_KEYS: ElementKey[] = [
  'title',
  'highlight',
  'bullet1',
  'bullet2',
  'bullet3',
  'bullet4',
  'bullet5',
  'bullet6',
  'description',
  'keywords',
]

export const ELEMENT_LABELS: Record<ElementKey, string> = {
  title: 'Title',
  highlight: 'Item highlight',
  bullet1: 'Feature bullet 1',
  bullet2: 'Feature bullet 2',
  bullet3: 'Feature bullet 3',
  bullet4: 'Feature bullet 4',
  bullet5: 'Feature bullet 5',
  bullet6: 'Feature bullet 6',
  description: 'Long description',
  keywords: 'Keywords',
}

export type Role = 'Creator' | 'Reviewer' | 'Approver'
export const ROLES: Role[] = ['Creator', 'Reviewer', 'Approver']

export interface Fact {
  id: string
  label: string
  value: string
}
export interface Product {
  id: string
  name: string
  category: string
  scripted: boolean
  facts: Fact[]
  /** placeholder GTIN, shown in the GCOS image brief */
  gtin?: string
}
export interface Claim {
  id: string
  text: string
  approved: boolean
  /** lower-case phrases that indicate the claim is being made in copy */
  phrases: string[]
}
export interface Guideline {
  id: string
  text: string
  avoidTerms: string[]
}
export interface Limit {
  min?: number
  max: number
}
export interface RetailerRules {
  id: string
  name: string
  limits: Record<ElementKey, Limit>
  avoidTerms: string[]
  notes: { id: string; text: string }[]
  /** machine-checked text rules read from the "Mandatory - …" / "Recommended - …" lines (library retailers only) */
  compiled?: CompiledRules
}

export interface Element {
  key: ElementKey
  text: string
  /** ids of facts / claims / guidelines / rules the text is based on */
  sourceRefs: string[]
  locked: boolean
  approved: boolean
  note?: string
}
export type Elements = Record<ElementKey, Element>

export interface Version {
  id: string
  n: number
  elements: Elements
  author: Role
  note: string
  ts: number
}
export interface AuditEntry {
  id: string
  ts: number
  role: Role
  action: string
  detail: string
}

export interface GeneratedPiece {
  text: string
  sourceRefs: string[]
}
export type GeneratedContent = Record<ElementKey, GeneratedPiece>

export interface ReuseSource {
  id: string
  kind: 'origination' | 'other-retailer'
  label: string
  description: string
  pieces: Partial<GeneratedContent>
}

/**
 * MOCKED image supply request to GCOS. ACOS does not produce imagery; this
 * records only what ACOS would hand over and what it would get back.
 * Nothing is sent anywhere.
 */
export type AssetStatus = 'requested' | 'delivered'
export interface AssetRequest {
  id: string
  status: AssetStatus
  /** mock GCOS asset reference, assigned on delivery */
  assetId: string | null
  requestedAt: number
  deliveredAt: number | null
  by: Role
  /** retailer image spec the request was raised against */
  spec: { aspect: string; px: number; retailer: string }
  /** title at the moment of the request, so later copy edits can be flagged */
  titleAtRequest: string
  /**
   * A delivered asset passes the same two hands as the copy: the Reviewer
   * checks it against the approved text, then the Approver signs it off.
   * The Approver cannot approve an image nobody has reviewed.
   */
  reviewed: boolean
  reviewedBy: Role | null
  approved: boolean
  approvedBy: Role | null
}

export type CheckStatus = 'pass' | 'warn' | 'fail'
export interface Check {
  id: string
  label: string
  status: CheckStatus
  detail: string
}
