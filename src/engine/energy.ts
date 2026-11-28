// Energy balance: basal rate, activity factor, weight lookup, nutrition totals, body fat.
import { addDays, ageAt } from '../lib/dates'
import { jp3Pct } from '../day/calc'
import { addPer100, zeroTotals } from '../food/nutrition'
import { sumSuppNut } from '../supps/config'
import { current } from './current'
import type { Day, EngineState, LogItem, Sprint, Totals } from './types'

/** defaults when no diet sprint exists; 80 kg stands in only until a weight has been entered */
export const DEF_PLAN = { pal: 1.55, startWeight: 80, kcalPerKg: 7700 }

/** last day of a sprint (at least one week long) */
export const sprintEnd = (p: Pick<Sprint, 'start' | 'weeks'>) => addDays(p.start, Math.max(7, Math.round(p.weeks * 7)))

/** age in whole years on a day (today by default) */
export function ageOn(d?: string): number {
  const b = current().profile.birth
  return b ? ageAt(b, d) : current().profile.age || 40
}

/** Mifflin-St Jeor basal metabolic rate for a weight, with the profile's height, age and sex */
export const bmr = (w: number) => bmrOf(w, current().profile.height, ageOn(), current().profile.sex === 'm')

/** the sprint that covers a day supplies its defaults; otherwise the most recent earlier sprint, otherwise the first one */
export function planOf(a: Pick<Sprint, 'start' | 'weeks' | 'pal' | 'startWeight' | 'kcalPerKg'>[], d: string): { pal: number; startWeight: number; kcalPerKg: number } {
  if (!a.length) return DEF_PLAN
  const by = (x: { start: string }, y: { start: string }) => (x.start < y.start ? 1 : -1)
  const cov = a.filter((p) => p.start <= d && d <= sprintEnd(p)).sort(by)[0]
  return cov || a.filter((p) => p.start <= d).sort(by)[0] || a.slice().sort(by).pop()!
}

export const planFor = (d: string) => planOf(current().sprints || [], d)

/** Mifflin-St Jeor basal metabolic rate from the plain numbers (the day band and bmr() share it) */
export const bmrOf = (w: number, heightCm: number, age: number, male: boolean) => 10 * w + 6.25 * heightCm - 5 * age + (male ? 5 : -161)

/** the most recent weight within 90 days before (and including) the day, else the plan's start weight */
export function weightFor(d: string): number {
  for (let i = 0; i < 90; i++) {
    const x = current().days[addDays(d, -i)]
    if (x && x.weight != null) return x.weight
  }
  return planFor(d).startWeight
}

/** the day's own activity factor, else the plan's */
export const palFor = (d: string) => (current().days[d] && current().days[d].pal) || planFor(d).pal

/** nutrient totals of logged foods (per-100 g values x grams) */
export function sumItems(a?: LogItem[] | null): Totals {
  const t = zeroTotals()
  for (const e of a || []) addPer100(t, e.g, e.k, e.p, e.c, e.f, e.fb, e.sa, e.caf)
  return t
}

/** nutrients from supplements taken on a day; n = number of intakes that carried nutrients */
export function suppNutOf(S: EngineState, d: string): Totals & { n: number } {
  const rows = ((S.suppLog || {})[d] || []).map((e) => ({ status: e.status, dose: e.dose, times: e.n, nut: e.nut || ((S.supps || []).find((x) => x.id === e.supp) || {}).nut }))
  return { fb: 0, caf: 0, ...sumSuppNut(rows) }
}

/** the day's intake: foods plus supplements; drinks logged without a food entry add their caffeine directly */
export function dayNut(S: EngineState, d: string): Totals & { supp: ReturnType<typeof suppNutOf> } {
  const a = sumItems(S.log[d]), b = suppNutOf(S, d)
  const ev = (((S.days || {})[d] || ({} as Day)).events || {}).caffeine || []
  const c = ev.filter((e) => !e.link).reduce((t, e) => t + (e.mg || 0), 0)
  return { k: a.k + b.k, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f, fb: a.fb, sa: a.sa + b.sa, caf: a.caf + c, supp: b }
}
export const totals = (d: string) => dayNut(current(), d)

/** anything eaten or taken on the day */
export const hasIntake = (S: EngineState, d: string) => (S.log[d] || []).length > 0 || suppNutOf(S, d).n > 0

/** Jackson-Pollock 3-site body fat in percent, with the age on the day of measuring (d) */
const jp3 = (a: number, c: number, t: number, d?: string) => jp3Pct(a + c + t, ageOn(d), current().profile.sex === 'f')

/** the body fat value a day's entry yields: scale value, or the skinfold formula when all three folds are present (d = the day, for the age) */
export function bfValue(day: Day | undefined, d: string): number | null {
  const b = day && day.bf
  if (!b) return null
  const v = b.method === 'scale' ? b.manual : (b.a! > 0 && b.c! > 0 && b.t! > 0 ? jp3(b.a!, b.c!, b.t!, d) : null)
  return v != null && v > 0 ? v : null
}

/** the most recent body fat value, rounded to one decimal */
export function latestBf(): { d: string; v: number } | null {
  const days = current().days
  for (const d of Object.keys(days).sort().reverse()) {
    const v = bfValue(days[d], d)
    if (v != null) return { d, v: Math.round(v * 10) / 10 }
  }
  return null
}

/** does the day hold anything the user entered? */
export function hasData(d: string): boolean {
  const S = current(), x = S.days[d]
  if ((S.log[d] || []).length || (S.sessions[d] || []).length || (S.suppLog[d] || []).some((e) => e.status !== 'planned') || (S.blood || []).some((b) => b.date === d)) return true
  if (!x) return false
  return x.weight != null || x.pal != null || !!(x.insulin && Object.keys(x.insulin).length > 0) || !!(x.sleep && (x.sleep.bed || x.sleep.wake || x.sleep.q)) || !!x.comment
    || x.tags.length > 0 || (x.sport || []).length > 0 || x.bf != null || Object.values(x.values).some((v) => v != null && v !== '') || Object.values(x.events).some((a) => a.length)
}
