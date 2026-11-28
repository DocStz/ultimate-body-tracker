// Diet sprints: goal arithmetic, daily plan numbers, the forecast and its chart, and the review against the data.
import { MON, addDays, fmt, parse, today } from '../lib/dates'
import { current } from './current'
import { DEF_PLAN, bfValue, bmr, dayNut, hasIntake, palFor, sprintEnd, totals } from './energy'
import type { EngineState, Sprint, SprintKind } from './types'

export { sprintEnd }
export const KINDS: [SprintKind, string][] = [['loss', 'Weight loss'], ['gain', 'Weight gain'], ['maintain', 'Maintenance']]
/** lean-mass shares offered in the sprint editor (percent of the weight change) */
export const QS = [0, 5, 10, 15, 20, 22, 25, 30, 40, 50, 60, 70, 80, 90]

export interface Goal {
  kind: SprintKind; delta: number; amount: number; loss: number; target: number
  endBf: number | null; err: string | null; lean: number | null; leanEnd: number | null
}

/** the weight change a sprint aims for, derived from its goal (weight or body fat) and lean-mass share */
export function goal(p: Sprint): Goal {
  const kind = p.kind || 'loss', W = p.startWeight, q = Math.min(0.9, Math.max(0, (p.leanShare || 0) / 100))
  const b0 = p.startBf != null && p.startBf > 0 ? p.startBf / 100 : null, lean = b0 != null ? W * (1 - b0) : null
  let delta: number | null = null, endBf: number | null = null, err: string | null = null
  if (kind === 'maintain') return { kind, delta: 0, amount: 0, loss: 0, target: W, endBf: b0 != null ? b0 * 100 : null, err: null, lean, leanEnd: lean }
  const want = kind === 'gain' ? 1 : -1
  if (p.goalMode === 'bf') {
    const g = p.goalBf != null && p.goalBf > 0 ? p.goalBf / 100 : null, den = g == null ? 0 : (1 - q) - g
    if (b0 == null || g == null) err = 'Enter the start and the goal body fat.'
    else if (Math.abs(den) < 0.02 || Math.abs(g - b0) < 1e-9) err = 'Not reachable with this lean mass share.'
    else {
      delta = (g - b0) * W / den
      if (delta * want <= 0) err = kind === 'gain' ? 'With this lean mass share, gaining weight moves body fat away from that goal.' : (g >= b0 ? 'The goal must be below the start body fat.' : 'With this lean mass share, losing weight moves body fat away from that goal.')
      else if (Math.abs(delta) > W * (kind === 'gain' ? 0.25 : 0.4)) err = 'That would take a change of ' + fmt(Math.abs(delta), 1) + ' kg, more than a sprint can plausibly cover. Check the goal and the lean mass share.'
      else endBf = g * 100
    }
  } else {
    const t = p.targetWeight
    delta = t != null && t > 0 ? t - W : null
    if (delta == null) err = 'Enter a target weight.'
    else if (delta * want <= 0) err = kind === 'gain' ? 'The target weight must be above the start weight.' : 'The target weight must be below the start weight.'
    else if (b0 != null) endBf = Math.min(70, Math.max(0, (b0 * W + (1 - q) * delta) / (W + delta) * 100))
  }
  if (err) delta = 0
  const dl = delta ?? 0
  return { kind, delta: dl, amount: Math.abs(dl), loss: -dl, target: W + dl, endBf, err, lean, leanEnd: lean != null ? lean + q * dl : null }
}

export interface PlanNumbers { n: number; b: number; out: number; def: number; intake: number; ok: boolean }

/** days, basal rate, expenditure, daily deficit and intake that the sprint plans with */
export function planNumbers(p: Sprint): PlanNumbers {
  const n = Math.max(7, Math.round((p.weeks > 0 ? p.weeks : 1) * 7)), w = p.startWeight > 0 ? p.startWeight : DEF_PLAN.startWeight
  const b = bmr(w), out = b * (p.pal > 0 ? p.pal : DEF_PLAN.pal), k = p.kcalPerKg > 0 ? p.kcalPerKg : 7700, def = -goal(p).delta * k / n
  return { n, b, out, def, intake: out - def, ok: out - def > b }
}

export interface Forecast { plan: number[]; proj: number[]; meas: [number, number][]; n: number }

/** planned curve (intake as planned), projected curve (logged intake where available, measured weights pulled in) and measurements */
function forecast(p: Sprint): Forecast {
  const pn = planNumbers(p), t = today(), plan: number[] = [], proj: number[] = [], meas: [number, number][] = []
  let wp = p.startWeight, wj = p.startWeight
  for (let i = 0; i <= pn.n; i++) {
    const d = addDays(p.start, i)
    if (i > 0) {
      const y = addDays(p.start, i - 1)
      wp += (pn.intake - bmr(wp) * p.pal) / p.kcalPerKg
      const logged = y < t ? totals(y).k : 0
      wj += ((logged > 0 ? logged : pn.intake) - bmr(wj) * palFor(y)) / p.kcalPerKg
    }
    const m = current().days[d] && current().days[d].weight
    if (m != null) { wj = m; meas.push([i, m]) }
    plan.push(wp); proj.push(wj)
  }
  return { plan, proj, meas, n: pn.n }
}

/** the forecast as an inline SVG (plan dashed, projection blue, measurements as dots) */
export function chart(p: Sprint): { svg: string; f: Forecast } {
  const f = forecast(p), W = 500, H = 240, L = 38, R = 10, T = 10, B = 24, all = f.plan.concat(f.proj, f.meas.map((m) => m[1]))
  const lo = Math.floor(Math.min(...all) - 0.3)
  let hi = Math.ceil(Math.max(...all) + 0.3)
  if (hi - lo < 2) hi = lo + 2
  const X = (i: number) => L + (W - L - R) * i / f.n, Y = (w: number) => T + (H - T - B) * (hi - w) / (hi - lo)
  const path = (a: number[]) => a.map((w, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(w).toFixed(1)).join('')
  let g = ''
  const step = (hi - lo) > 6 ? 2 : 1
  for (let w = lo; w <= hi; w += step) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(w) + '" y2="' + Y(w) + '" stroke="var(--line)"/><text x="' + (L - 6) + '" y="' + (Y(w) + 4) + '" text-anchor="end" font-size="12" fill="var(--muted)">' + w + '</text>'
  for (let i = 0; i <= f.n; i += 7) g += '<line x1="' + X(i) + '" x2="' + X(i) + '" y1="' + (H - B) + '" y2="' + (H - B + (i % 14 ? 4 : 7)) + '" stroke="var(--muted)"/>'
  const lab = (s: string) => { const d = parse(s); return d.getDate() + ' ' + MON[d.getMonth()] }
  g += '<text x="' + L + '" y="' + (H - 4) + '" font-size="12" fill="var(--muted)">' + lab(p.start) + '</text><text x="' + (W - R) + '" y="' + (H - 4) + '" text-anchor="end" font-size="12" fill="var(--muted)">' + lab(addDays(p.start, f.n)) + '</text>'
  g += '<path d="' + path(f.plan) + '" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="5 4"/><path d="' + path(f.proj) + '" fill="none" stroke="var(--blue)" stroke-width="2.2"/>'
  g += f.meas.map(([i, w]) => '<circle cx="' + X(i) + '" cy="' + Y(w) + '" r="3.5" fill="var(--surface)" stroke="var(--red)" stroke-width="2"/>').join('')
  return { svg: '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Weight forecast" style="min-width:320px;font-family:var(--sans)">' + g + '</svg>', f }
}

export interface ReviewBase { from: string; last: string; nDays: number; nW: number; span: number; nFed: number; running: boolean; started: boolean }
export type Review = (ReviewBase & { ok: false }) | (ReviewBase & {
  ok: true; slopeWeek: number; intake: number; est: number; measured: number; unc: number; gap: number; gapPct: number
  eqPal: number; rated: number; planChange: number; trendChange: number; cover: number
  lean: { v: number; from: string; to: string } | null
})

/** Back-calculates the real expenditure from logged intake and the weight trend (least squares over the sprint,
 *  first week excluded) and compares it with the formula: requires 10 weigh-ins over 14 days and 7 logged days. */
export function sprintReview(p: Sprint, S: EngineState): Review {
  const t = today(), end = sprintEnd(p), last = end < t ? end : t, from = addDays(p.start, 7), days: string[] = []
  for (let d = from; d <= last && days.length < 400; d = addDays(d, 1)) days.push(d)
  const wF = (d: string) => { for (let i = 0; i < 90; i++) { const x = S.days[addDays(d, -i)]; if (x && x.weight != null) return x.weight } return p.startWeight }
  const pal = (d: string) => (S.days[d] && S.days[d].pal) || p.pal
  const W = days.map((d, i) => ({ i, w: S.days[d] ? S.days[d].weight : null })).filter((x): x is { i: number; w: number } => x.w != null)
  const span = W.length ? W[W.length - 1].i - W[0].i : 0, fed = days.filter((d) => hasIntake(S, d))
  const base: ReviewBase = { from, last, nDays: days.length, nW: W.length, span, nFed: fed.length, running: end >= t, started: p.start <= t }
  if (W.length < 10 || span < 14 || fed.length < 7) return { ...base, ok: false }
  const n = W.length, mx = W.reduce((a, x) => a + x.i, 0) / n, my = W.reduce((a, x) => a + x.w, 0) / n
  let sxx = 0, sxy = 0
  W.forEach((x) => { sxx += (x.i - mx) ** 2; sxy += (x.i - mx) * (x.w - my) })
  const b = sxy / sxx, a0 = my - b * mx
  let sse = 0
  W.forEach((x) => { sse += (x.w - (a0 + b * x.i)) ** 2 })
  const se = n > 2 ? Math.sqrt(sse / (n - 2) / sxx) : 0
  const intake = fed.reduce((q, d) => q + dayNut(S, d).k, 0) / fed.length
  const est = days.reduce((q, d) => q + bmr(wF(d)) * pal(d), 0) / days.length
  const mBmr = days.reduce((q, d) => q + bmr(wF(d)), 0) / days.length
  const rated = days.reduce((q, d) => q + pal(d), 0) / days.length
  const measured = intake - b * p.kcalPerKg, unc = 4 * se * p.kcalPerKg, pn = planNumbers(p)
  // lean share actually observed: first and last body fat value inside the sprint, at least 14 days apart
  let lean: { v: number; from: string; to: string } | null = null
  const all: { d: string; w: number; f: number }[] = []
  for (let d = p.start; d <= last && all.length < 400; d = addDays(d, 1)) {
    const f = bfValue(S.days[d], d)
    if (f != null && S.days[d].weight != null) all.push({ d, w: S.days[d].weight!, f: f / 100 })
  }
  if (all.length >= 2) {
    const A = all[0], Z = all[all.length - 1], dW = A.w - Z.w
    if (Math.round((parse(Z.d).getTime() - parse(A.d).getTime()) / 864e5) >= 14 && Math.abs(dW) > 0.5) lean = { v: Math.max(0, Math.min(100, (1 - (A.w * A.f - Z.w * Z.f) / dW) * 100)), from: A.d, to: Z.d }
  }
  return { ...base, ok: true, slopeWeek: b * 7, intake, est, measured, unc, gap: measured - est, gapPct: (measured - est) / est * 100, eqPal: measured / mBmr, rated,
    planChange: -pn.def * (days.length - 1) / p.kcalPerKg, trendChange: b * (days.length - 1), cover: fed.length / days.length, lean }
}

const uid = () => Math.random().toString(36).slice(2, 10)

/** a new sprint with sensible defaults: 10 weeks, 4 kg down, lean share 22 % */
export function newSprint(name: string, w: number, bf: number | null): Sprint {
  return { kind: 'loss', id: uid(), created: Date.now(), name, start: today(), startWeight: w, goalMode: 'weight', targetWeight: Math.round((w - 4) * 10) / 10,
    startBf: bf == null ? null : bf, goalBf: bf == null ? null : Math.max(5, Math.round(bf - 4)), leanShare: 22, weeks: 10, pal: 1.55, kcalPerKg: 7700 }
}
