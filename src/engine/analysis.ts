// Analysis: the variables offered for charts and correlation, plus the statistics helpers.
import { TAGS } from '../day/config'
import { MEALS } from '../food/config'
import { sleepSpan, type SleepSpan } from '../day/calc'
import { addDays } from '../lib/dates'
import { current } from './current'
import { bfValue, bmr, dayNut, hasIntake, planFor } from './energy'
import { bgSource, dayIns, ehbSeries, insRows } from './glucose'
import { GIRTHS_E, VITALS_E } from './keys'
import type { Day, EngineState, Ev, SessItem, Sleep } from './types'

export interface AnaVar { g: string; id: string; label: string; unit: string; fn: (d: string) => number | null }

/** reps across all sets of an exercise item */
export const totalRepsOf = (it: SessItem) => (it.reps == null ? null : it.repsMode === 'perset' ? (it.sets || 1) * it.reps : it.reps)
const bkey = (n?: string | null) => (n || '').trim().toLowerCase()

/** bed and wake times of a night; empty when no sleep entry exists */
export const sleepTimes = (sl: Sleep | undefined, d: string): Partial<SleepSpan> => (sl ? sleepSpan(sl.bed, sl.wake, sl.bedDate, sl.wakeDate, d) : {})
const sleepMin = (sl: Sleep | undefined, d: string) => sleepTimes(sl, d).min ?? null

/** Every variable the Analysis and Overview screens can plot, each as a function of the day. */
export function anaVars(S: EngineState): AnaVar[] {
  const V: AnaVar[] = []
  const add = (g: string, id: string, label: string, unit: string, fn: (d: string) => number | null) => V.push({ g, id, label, unit, fn })
  const touched = (d: string) => !!(S.days[d] || (S.log[d] || []).length || (S.sessions[d] || []).length)
  const val = (k: string) => (d: string) => { const x = S.days[d], v = x && x.values ? x.values[k] : null; return v == null || v === '' || isNaN(+v) ? null : +v }
  const ev = (id: string, d: string): Ev[] => (S.days[d] && S.days[d].events && S.days[d].events[id]) || []
  const cnt = (id: string) => (d: string) => (touched(d) ? ev(id, d).length : null)
  const sum = (id: string, k: 'a' | 'd' | 'l') => (d: string) => (touched(d) ? ev(id, d).reduce((a, e) => a + (e[k] || 0), 0) : null)
  const mean = (id: string, k: 'a' | 'l' | 'bg') => (d: string) => { const a = ev(id, d).filter((e) => e[k] != null); return a.length ? a.reduce((t, e) => t + e[k]!, 0) / a.length : null }
  const lastT = (id: string) => (d: string) => { const a = ev(id, d).map((e) => e.t).filter(Boolean).sort() as string[]; if (!a.length) return null; const [h, m] = a[a.length - 1].split(':').map(Number); return h + m / 60 }
  const has = (d: string) => hasIntake(S, d), food = (k: 'k' | 'p' | 'c' | 'f' | 'fb' | 'sa') => (d: string) => (has(d) ? dayNut(S, d)[k] : null)
  const pct = (i: 0 | 1 | 2) => (d: string) => { if (!has(d)) return null; const t = dayNut(S, d), k = [t.p * 4, t.c * 4, t.f * 9], q = k[0] + k[1] + k[2]; return q ? k[i] / q * 100 : null }
  const wFor = (d: string) => { for (let i = 0; i < 90; i++) { const x = S.days[addDays(d, -i)]; if (x && x.weight != null) return x.weight } return planFor(d).startWeight }
  const out = (d: string) => bmr(wFor(d)) * ((S.days[d] && S.days[d].pal) || planFor(d).pal)
  const ses = (d: string, k?: string) => (S.sessions[d] || []).filter((x) => !k || x.kind === k), items = (d: string, k?: string) => ses(d, k).flatMap((x) => x.items)

  add('Body', 'weight', 'Weight', 'kg', (d) => (S.days[d] && S.days[d].weight != null ? S.days[d].weight! : null))
  add('Body', 'bf', 'Body fat', '%', (d) => bfValue(S.days[d], d))
  GIRTHS_E.forEach(([k, l]) => add('Body', k, l, 'cm', val(k)))
  add('Energy balance', 'intake', 'Intake', 'kcal', food('k'))
  add('Energy balance', 'out', 'Expenditure (model)', 'kcal', (d) => (touched(d) ? out(d) : null))
  add('Energy balance', 'bal', 'Balance (intake minus expenditure)', 'kcal', (d) => (has(d) ? dayNut(S, d).k - out(d) : null))
  add('Energy balance', 'pal', 'Activity factor', '', (d) => (S.days[d] && S.days[d].pal ? S.days[d].pal! : null))
  add('Energy balance', 'steps', 'Steps', 'steps', val('steps'))
  add('Energy balance', 'kcal_device', 'Calories burned (device)', 'kcal', val('kcal_device'))
  add('Nutrition', 'prot', 'Protein', 'g', food('p')); add('Nutrition', 'carb', 'Carbs', 'g', food('c')); add('Nutrition', 'fat', 'Fat', 'g', food('f'))
  add('Nutrition', 'fib', 'Fibre', 'g', food('fb')); add('Nutrition', 'salt', 'Salt', 'g', food('sa'))
  add('Nutrition', 'pprot', 'Protein share of kcal', '%', pct(0)); add('Nutrition', 'pcarb', 'Carb share of kcal', '%', pct(1)); add('Nutrition', 'pfat', 'Fat share of kcal', '%', pct(2))

  const slp = (d: string) => S.days[d] && S.days[d].sleep
  const clock = (k: 'bed' | 'wake') => (d: string) => { const z = slp(d); if (!z || !z[k]) return null; const T = sleepTimes(z, d), v = k === 'bed' ? T.bedAbs : T.wakeAbs; return v == null ? null : v / 60 }
  const mid = (d: string) => { const T = sleepTimes(slp(d), d); return T.min == null ? null : (T.bedAbs! + T.min / 2) / 60 }
  add('Blood', 'ehb', 'GMI, glucose management indicator (weighted)', '%', (() => { let cache: Map<string, number> | null = null; return (d: string) => { if (!cache) { const src = bgSource(S); cache = new Map(ehbSeries(src, true).map((p) => [p.d, p.pct])) } return cache.has(d) ? cache.get(d)! : null } })())
  add('Insulin', 'ins_day', 'Insulin per day (meal doses)', 'U', (d) => dayIns(S, d))
  add('Insulin', 'ins_c', 'Insulin per g carbs (day)', 'U/g', (d) => { const r = insRows(S, [d]), c = r.reduce((t, x) => t + x.c, 0); return r.length && c > 0 ? r.reduce((t, x) => t + x.u, 0) / c : null })
  add('Insulin', 'ins_p', 'Insulin per g protein (day)', 'U/g', (d) => { const r = insRows(S, [d]), p = r.reduce((t, x) => t + x.p, 0); return r.length && p > 0 ? r.reduce((t, x) => t + x.u, 0) / p : null })
  const preBg = (d: string, m: string) => { const v = ((S.days[d] || ({} as Day)).mealBg || {})[m]; return v == null || isNaN(+v) ? null : +v }
  MEALS.forEach(([m, l]) => add('Blood glucose before meals', 'bgpre_' + m, 'Glucose before ' + l.toLowerCase(), 'mmol/L', (d) => preBg(d, m)))
  add('Blood glucose before meals', 'bgpre_mean', 'Glucose before meals, mean of the day', 'mmol/L', (d) => { const a = MEALS.map(([m]) => preBg(d, m)).filter((v): v is number => v != null); return a.length ? a.reduce((t, v) => t + v, 0) / a.length : null })
  add('Sleep', 'sl_h', 'Sleep time', 'h', (d) => { const m = sleepMin(slp(d), d); return m == null ? null : m / 60 })
  add('Sleep', 'sl_q', 'Sleep quality (1 to 5)', '', (d) => (slp(d) && slp(d)!.q ? slp(d)!.q : null))
  add('Sleep', 'sl_bed', 'Time to bed (hours after midnight)', 'h', clock('bed')); add('Sleep', 'sl_wake', 'Time awaking', 'h', clock('wake')); add('Sleep', 'sl_mid', 'Midpoint of sleep (hours after midnight)', 'h', mid)
  add('Sleep', 'sl_reg', 'Sleep irregularity (spread of the midpoint over 7 nights)', 'min', (d) => { const a: number[] = []; for (let i = 0; i < 7; i++) { const q = mid(addDays(d, -i)); if (q != null) a.push(q) } if (a.length < 4) return null; const mu = a.reduce((p, c) => p + c, 0) / a.length; return Math.sqrt(a.reduce((p, c) => p + (c - mu) ** 2, 0) / (a.length - 1)) * 60 })
  add('Sleep', 'rhr', 'Resting heart rate (night)', 'bpm', val('rhr')); add('Sleep', 'hrv', 'HRV', 'ms', val('hrv'))
  add('State', 'act', 'Activation', '', val('activation')); add('State', 'tone', 'Tone', '', val('valence'))
  add('Events', 'caf_n', 'Caffeine: drinks', '', cnt('caffeine'))
  add('Events', 'caf_s', 'Caffeine, all sources', 'mg', (d) => (has(d) || touched(d) ? dayNut(S, d).caf : null))
  add('Events', 'caf_late', 'Caffeine after 14:00, logged drinks', 'mg', (d) => (touched(d) ? ev('caffeine', d).filter((e) => e.t && e.t >= '14:00').reduce((t, e) => t + (e.mg || 0), 0) : null))
  add('Events', 'caf_t', 'Caffeine: time of the last one', 'h', lastT('caffeine'))
  const isCig = (e: Ev) => /^Cigarette/.test(e.o || '')
  add('Events', 'nic_cig', 'Nicotine: cigarettes', '', (d) => (touched(d) ? ev('nicotine', d).filter(isCig).length : null))
  add('Events', 'nic_pouch', 'Nicotine: pouches', '', (d) => (touched(d) ? ev('nicotine', d).filter((e) => e.o === 'Pouch').length : null))
  ;([['Vape', 'nic_vape', 'Nicotine: vape'], ['Gum', 'nic_gum', 'Nicotine: gum'], ['Lozenge', 'nic_lozenge', 'Nicotine: lozenges']] as const).forEach(([o, id, l]) => add('Events', id, l, '', (d) => (touched(d) ? ev('nicotine', d).filter((e) => e.o === o).length : null)))
  add('Events', 'nic_mg_cig', 'Nicotine: cigarettes, average uptake', 'mg', (d) => (touched(d) ? ev('nicotine', d).filter(isCig).reduce((t, e) => t + (e.a || 0), 0) : null))
  add('Events', 'nic_mg_oral', 'Nicotine: other products, package value', 'mg', (d) => (touched(d) ? ev('nicotine', d).filter((e) => !isCig(e)).reduce((t, e) => t + (e.a || 0), 0) : null))
  const th = (d: string) => ev('thermal', d).filter((e) => e.l != null)
  add('Events', 'th_n', 'Thermal: events', '', (d) => (touched(d) ? th(d).length : null))
  add('Events', 'th_mean', 'Thermal: mean sensation (−3 cold … +3 hot)', '', (d) => { const a = th(d); return a.length ? a.reduce((t, e) => t + e.l!, 0) / a.length : null })
  add('Events', 'th_cold', 'Thermal: cold events (sensation below 0)', '', (d) => (touched(d) ? th(d).filter((e) => e.l! < 0).length : null))
  add('Events', 'th_disc', 'Thermal: events with discomfort (preference not "no change")', '', (d) => (touched(d) ? th(d).filter((e) => e.pr != null && e.pr !== 0).length : null))
  add('Events', 'th_acc', 'Thermal: share of cold events rated "no change"', '%', (d) => { const a = th(d).filter((e) => e.l! < 0 && e.pr != null); return a.length ? a.filter((e) => e.pr === 0).length / a.length * 100 : null })
  add('Events', 'nic_mg', 'Nicotine: total', 'mg', sum('nicotine', 'a')); add('Events', 'cold', 'Cold exposure', 'min', sum('cold', 'd'))
  add('Events', 'bow_n', 'Bowel movements: number', '', cnt('bowel')); add('Events', 'ket', 'Ketones: mean of the day', 'mmol/L', mean('ketones', 'a')); add('Events', 'ket_bg', 'Ketones: blood glucose at the measurement, mean of the day', 'mmol/L', mean('ketones', 'bg'))
  VITALS_E.forEach(([k, l, u]) => add('Vitals', k, l, u, val(k)))
  const bm = new Map<string, { name: string; unit: string }>()
  for (const b of S.blood || []) for (const i of b.items) if (i.value != null && !bm.has(bkey(i.marker))) bm.set(bkey(i.marker), { name: i.marker, unit: i.unit || '' })
  ;[...bm.values()].sort((a, b) => a.name.localeCompare(b.name, 'en')).forEach((m) => add('Blood', 'bl_' + bkey(m.name), m.name, m.unit, (d) => {
    const bs = (S.blood || []).filter((b) => b.date === d)
    for (const b of bs) { const i = b.items.find((x) => bkey(x.marker) === bkey(m.name) && x.value != null); if (i) return i.value! }
    return null
  }))
  add('Training', 's_n', 'Sessions: number', '', (d) => (touched(d) ? ses(d).length : null))
  add('Training', 's_load', 'Session load (RPE × minutes)', '', (d) => (touched(d) ? ses(d).reduce((a, x) => a + (x.rpe || 0) * (x.dur || 0), 0) : null))
  add('Training', 'st_sets', 'Strength: sets', '', (d) => (touched(d) ? items(d, 'strength').reduce((a, i) => a + (i.sets || 0), 0) : null))
  add('Training', 'st_reps', 'Strength: total reps', '', (d) => (touched(d) ? items(d, 'strength').reduce((a, i) => a + (totalRepsOf(i) || 0), 0) : null))
  add('Training', 'st_ton', 'Strength: weight moved', 'kg', (d) => (touched(d) ? items(d, 'strength').reduce((a, i) => a + (totalRepsOf(i) || 0) * (i.kg || 0), 0) : null))
  add('Training', 'mo_n', 'Mobility: sessions', '', (d) => (touched(d) ? ses(d, 'mobility').length : null))
  add('Training', 'ca_min', 'Cardio: minutes', 'min', (d) => (touched(d) ? items(d, 'cardio').reduce((a, i) => a + (i.min || 0), 0) : null))
  add('Training', 'ca_km', 'Cardio: distance', 'km', (d) => (touched(d) ? items(d, 'cardio').reduce((a, i) => a + (i.km || 0), 0) : null))
  const taken = (e: { status?: string | null }) => !e.status || e.status === 'taken', names: Record<string, string> = {}
  for (const a of Object.values(S.suppLog || {})) for (const e of a) if (taken(e) && !names[e.name]) names[e.name] = e.unit
  Object.keys(names).sort().forEach((n) => add('Supplements and medication', 'su_' + n, n, names[n], (d) => {
    const a = ((S.suppLog || {})[d] || []).filter((e) => e.name === n && taken(e) && e.unit === names[n])
    return a.length ? a.reduce((t, e) => t + e.dose * e.n, 0) : (touched(d) || (S.suppLog || {})[d]) ? 0 : null
  }))
  ;[...new Set([...TAGS, ...(current().customTags || []), ...Object.values(S.days).flatMap((x) => x.tags || [])])].forEach((t) => add('Day tags (1 = yes, 0 = no)', 'tag_' + t, t, '', (d) => (S.days[d] ? ((S.days[d].tags || []).includes(t) ? 1 : 0) : null)))
  ;(current().customDefs || []).forEach((c) => {
    const k = 'custom:' + c.id, nm = c.name + (c.archived ? ' (archived)' : ''), G = 'Custom events'
    add(G, 'cev_n_' + c.id, nm + ': number', '', cnt(k))
    if (c.measure === 'amount') add(G, 'cev_a_' + c.id, nm + ': total', c.unit || '', sum(k, 'a'))
    if (c.measure === 'dots') add(G, 'cev_l_' + c.id, nm + ': mean level (1-3)', '', mean(k, 'l'))
    if (c.duration) add(G, 'cev_d_' + c.id, nm + ': duration', 'min', sum(k, 'd'))
  })
  return V
}

/** Pearson correlation with the least-squares line */
export function corr(x: number[], y: number[]): { r: number; slope: number; icpt: number } {
  const n = x.length, mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2 }
  return { r: sxx && syy ? sxy / Math.sqrt(sxx * syy) : NaN, slope: sxx ? sxy / sxx : NaN, icpt: sxx ? my - sxy / sxx * mx : NaN }
}

/** ranks with ties averaged (for Spearman) */
export function ranks(v: number[]): number[] {
  const o = v.map((x, i) => [x, i] as [number, number]).sort((a, b) => a[0] - b[0]), r: number[] = Array(v.length)
  for (let i = 0; i < o.length;) {
    let j = i
    while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++
    for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2 + 1
    i = j + 1
  }
  return r
}

/** a rounded axis range with about n steps */
export function niceScale(lo: number, hi: number, n: number): { lo: number; hi: number; step: number } {
  if (!(hi > lo)) { lo -= 1; hi += 1 }
  const raw = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), q = raw / mag, step = (q < 1.5 ? 1 : q < 3 ? 2 : q < 7 ? 5 : 10) * mag
  return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step }
}
