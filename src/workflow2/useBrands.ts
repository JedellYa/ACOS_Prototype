import { useEffect, useState } from 'react'

let cache: Promise<string[]> | null = null

/** Brand folders in the source-of-truth library: null while loading, an empty list when the library is not available. Fetched once and shared by all screens. */
export function useBrands(): string[] | null {
  const [brands, setBrands] = useState<string[] | null>(null)
  useEffect(() => {
    cache ??= fetch('/sot/brands')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('not available'))))
      .then((j: { brands: string[] }) => j.brands)
      .catch(() => [] as string[])
    let live = true
    void cache.then((b) => {
      if (live) setBrands(b)
    })
    return () => {
      live = false
    }
  }, [])
  return brands
}
