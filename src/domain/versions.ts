import type { Elements, ElementKey } from './types'
import { ELEMENT_KEYS } from './types'

export const cloneElements = (e: Elements): Elements => JSON.parse(JSON.stringify(e))

export function changedKeys(a: Elements, b: Elements): ElementKey[] {
  return ELEMENT_KEYS.filter((k) => a[k].text !== b[k].text)
}

export const fmtTime = (ts: number) =>
  new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
