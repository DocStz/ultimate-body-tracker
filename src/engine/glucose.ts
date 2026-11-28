// Blood glucose and insulin: the GMI estimate of HbA1c, lab values, and insulin per meal.
import { MEALS } from '../food/config'
import { addDays, today } from '../lib/dates'
import { current } from './current'
import { sumItems } from './energy'
import type { Day, EngineState } from './types'

/** glucose management indicator (Bergenstal et al. 2018): mean glucose in mg/dl -> HbA1c in percent */
const gmiPct = (mgdl: number) => 3.31 + 0.02392 * mgdl
export const toMmolMol = (p: number) => (p - 2.15) * 10.929
/** values above 30 are taken as mg/dl already */
const toMgdl = (v: number) => (v > 30 ? v : v * 18.016)

/** [day, average glucose] for every day with a value, up to today */
export const bgSource = (S: EngineState): [string, number][] =>
  Object.keys(S.days).filter((d) => d <= today()).sort()
    .map((d) => { const v = ((S.days[d] || ({} as Day)).values || {}).bg; return v == null || v === '' || isNaN(+v) ? null : [d, +v] as [string, number] })
    .filter((x): x is [string, number] => x != null)

const mealIns = (S: EngineState, d: string): Record<string, number> => ((S.days || {})[d] || ({} as Day)).insulin || {}
/** sum of the meal doses of a day */
export const dayIns = (S: EngineState, d: string): number | null => {
  const v = Object.values(mealIns(S, d)).filter((x) => x != null && !isNaN(x))
  return v.length ? v.reduce((a, b) => a + b, 0) : null
}

export interface EhbPoint { d: string; mg: number; pct: number; n: number; n30: number }

/** Estimated HbA1c per day: needs 14 values in the last 30 days; weighted = exponential decay with a 30-day half-life
 *  over 120 days, unweighted = plain mean over 90 days. */
export function ehbSeries(src: [string, number][], weighted: boolean): EhbPoint[] {
  const m = new Map(src.map(([d, v]) => [d, v]))
  if (!m.size) return []
  const ds = [...m.keys()].sort(), out: EhbPoint[] = []
  for (let d = ds[0]; d <= ds[ds.length - 1]; d = addDays(d, 1)) {
    let n30 = 0
    for (let a = 0; a < 30; a++) if (m.has(addDays(d, -a))) n30++
    if (n30 < 14) continue
    let sw = 0, sv = 0, n = 0
    const win = weighted ? 120 : 90
    for (let a = 0; a < win; a++) {
      const k = addDays(d, -a)
      if (!m.has(k)) continue
      const w = weighted ? Math.pow(2, -a / 30) : 1
      sw += w; sv += w * toMgdl(m.get(k)!); n++
    }
    const mg = sv / sw
    out.push({ d, mg, pct: gmiPct(mg), n, n30 })
  }
  return out
}

/** HbA1c values from bloodwork, in percent (mmol/mol converted) */
export function labA1c(): { d: string; pct: number }[] {
  const out: { d: string; pct: number }[] = []
  for (const b of current().blood || []) for (const i of b.items) {
    if (i.value == null || !/hba1c|a1c/i.test(i.marker)) continue
    const pct = /mmol/i.test(i.unit || '') || i.value > 20 ? i.value / 10.929 + 2.15 : i.value
    out.push({ d: b.date, pct })
  }
  return out.sort((a, b) => (a.d < b.d ? -1 : 1))
}

/** one row per meal with an insulin dose: units, carbs and protein of that meal */
export function insRows(S: EngineState, days: string[]): { d: string; meal: string; u: number; c: number; p: number }[] {
  const out: { d: string; meal: string; u: number; c: number; p: number }[] = []
  for (const d of days) {
    const m = mealIns(S, d)
    for (const [k] of MEALS) {
      const u = m[k]
      if (u == null || isNaN(u)) continue
      const t = sumItems((S.log[d] || []).filter((e) => e.meal === k))
      out.push({ d, meal: k, u, c: t.c, p: t.p })
    }
  }
  return out
}
