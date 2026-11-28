// The Ciqual table ships with the app (public/ciqual.tsv) and is cached for offline use.
export interface Ciq { n: string; nl: string; k: number; p: number; c: number; f: number; fb: number; sa: number; code: string }

let cache: Ciq[] | null = null
let loading: Promise<Ciq[]> | null = null
let failed = false
/** true after a failed load (offline or file missing); the next search tries again */
export const ciqualFailed = () => failed

export function loadCiqual(): Promise<Ciq[]> {
  if (cache) return Promise.resolve(cache)
  if (!loading) {
    failed = false
    loading = fetch('/ciqual.tsv')
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text() })
      .then((t) => {
        cache = t.split('\n').filter(Boolean).map((l) => {
          const a = l.split('\t')
          return { n: a[0], nl: a[0].toLowerCase(), k: +a[1], p: +a[2], c: +a[3], f: +a[4], fb: a[5] === '' ? 0 : +a[5], code: a[6], sa: a[7] == null || a[7] === '' ? 0 : +a[7] }
        })
        return cache
      })
      .catch((e) => { console.error('[ciqual] table not loaded', e); failed = true; loading = null; return [] })
  }
  return loading
}
export const ciqualCount = () => cache?.length ?? 0

/** every word must match; entries starting with the first word rank first */
export function ciqSearch(list: Ciq[], q: string, limit = 25): Ciq[] {
  const w = q.toLowerCase().split(/[\s,]+/).filter((x) => x.length > 1)
  if (!w.length) return []
  return list
    .filter((x) => w.every((t) => x.nl.includes(t)))
    .map((x) => ({ x, s: (x.nl.startsWith(w[0]) ? 0 : x.nl.split(/[\s,]+/).some((t) => t.startsWith(w[0])) ? 1 : 2) * 1000 + x.nl.length }))
    .sort((a, b) => a.s - b.s)
    .slice(0, limit)
    .map((r) => r.x)
}
