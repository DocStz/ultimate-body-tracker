// Invented example data for the Analysis and Diet Review screens: 75 days with a planted expenditure 7 % above the formula.
import { addDays, today } from '../lib/dates'
import { bmr } from './energy'
import { emptyState, type Day, type EngineState } from './types'

/** daily glucose averages of an invented 80-day period, for the HbA1c estimate demo */
export const EHB_EXAMPLE: [string, number][] = [["2026-06-01",6.4],["2026-06-02",6.3],["2026-06-03",6.6],["2026-06-04",6.2],["2026-06-05",6.5],["2026-06-06",6.4],["2026-06-07",6.2],["2026-06-08",6.5],["2026-06-09",6.2],["2026-06-10",6.4],["2026-06-11",6.2],["2026-06-12",6.2],["2026-06-13",6.4],["2026-06-14",6.6],["2026-06-15",6.2],["2026-06-16",6.3],["2026-06-17",6.5],["2026-06-18",6.7],["2026-06-19",6.5],["2026-06-20",6.4],["2026-06-21",6.7],["2026-06-22",6.1],["2026-06-23",6.6],["2026-06-24",6.3],["2026-06-25",6.2],["2026-06-26",6.2],["2026-06-27",6.3],["2026-06-28",6.6],["2026-06-29",6.2],["2026-06-30",6.4],["2026-07-01",6.5],["2026-07-02",6.3],["2026-07-03",6.4],["2026-07-04",6.1],["2026-07-05",6.1],["2026-07-06",6.2],["2026-07-07",6.5],["2026-07-08",6.3],["2026-07-09",6.2],["2026-07-10",6.4],["2026-07-11",6.3],["2026-07-12",6.2],["2026-07-13",6.5],["2026-07-14",6.4],["2026-07-15",6.2],["2026-07-16",6.4],["2026-07-17",6.3],["2026-07-18",6.5],["2026-07-19",6.4],["2026-07-20",6.2],["2026-07-21",6.6],["2026-07-22",6.1],["2026-07-23",6.2],["2026-07-24",6.4],["2026-07-25",6.1],["2026-07-26",6.3],["2026-07-27",6.0],["2026-07-28",6.4],["2026-07-29",6.4],["2026-07-30",6.3],["2026-07-31",6.5],["2026-08-01",6.1],["2026-08-02",6.4],["2026-08-03",6.3],["2026-08-04",6.3],["2026-08-05",6.2],["2026-08-06",6.4],["2026-08-07",6.5],["2026-08-08",6.2],["2026-08-09",6.3],["2026-08-10",6.0],["2026-08-11",6.3],["2026-08-12",6.3],["2026-08-13",6.5],["2026-08-14",6.4],["2026-08-15",6.1],["2026-08-16",6.1],["2026-08-17",6.3],["2026-08-18",5.9],["2026-08-19",6.2]];

/** deterministic pseudo-random example state (same seed, same data every time) */
export function exampleData(): EngineState {
  let a = 20260920
  const rnd = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  const g = () => (rnd() + rnd() + rnd() - 1.5) * 1.15
  const cl = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
  const r1 = (v: number) => Math.round(v * 10) / 10
  const hh = (m: number) => String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0') + ':' + String(((m % 1440) + 1440) % 1440 % 60).padStart(2, '0')
  const S = emptyState()
  let w = 90
  for (let i = 74; i >= 0; i--) {
    const d = addDays(today(), -i), train = i % 2 === 0, bad = rnd() < 0.25, sick = i > 30 && i < 34, n = 1 + Math.floor(rnd() * 4)
    const caf = [...Array(n)].map((_, j) => ({ n: j, t: String(7 + j * 3).padStart(2, '0') + (rnd() < 0.5 ? ':00' : ':30'), l: 1 + Math.floor(rnd() * 3), o: null, d: null }))
    const cs = caf.reduce((t, e) => t + e.l, 0)
    const steps = Math.round(sick ? 2500 : 5000 + rnd() * 9000), carbs = Math.round(40 + rnd() * 160), prot = Math.round(150 + g() * 20)
    const kcal = Math.round(2300 + g() * 300 + (train ? 150 : 0)), fat = Math.max(20, Math.round((kcal - 4 * carbs - 4 * prot) / 9)), pal = sick ? 1.2 : train ? 1.725 : 1.55
    w += (kcal - bmr(w) * pal * 1.07) / 7700
    const act = cl(Math.round(0.5 + (steps - 9000) / 4000 - (bad ? 1.5 : 0) - (sick ? 2 : 0) + g() * 0.8), -3, 3)
    const bedM = Math.round(23 * 60 + g() * 35 + (bad ? 70 : 0) + cs * 4), slM = Math.round(Math.max(240, 450 + g() * 30 - (bad ? 95 : 0)))
    const day: Day = {
      sleep: { bed: hh(bedM), wake: hh(bedM + slM), bedDate: null, wakeDate: null, q: cl(Math.round(3.6 - (bad ? 1.6 : 0) - cs * 0.08 + g() * 0.6), 1, 5) },
      weight: r1(w + g() * 0.4), bf: { method: 'scale', manual: r1(17 + (w - 90) * 0.75 + g() * 0.5) }, pal,
      tags: sick ? ['Sick'] : train ? ['Work'] : ['Rest'], sport: [],
      values: { steps, activation: act, valence: cl(Math.round(0.5 + act * 0.4 + g()), -3, 3), rhr: Math.round(50 + 0.9 * cs + (bad ? 3 : 0) + (sick ? 6 : 0) + g() * 1.5),
        hrv: Math.round(62 - 1.4 * cs - (bad ? 9 : 0) - (sick ? 14 : 0) + g() * 4), bp_sys: Math.round(122 + cs * 0.6 + g() * 4), bp_dia: Math.round(78 + g() * 3),
        waist: r1(88 + (w - 90) * 0.9 + g() * 0.4), chest: r1(104 + (w - 90) * 0.4 + g() * 0.4), thigh: r1(60 + (w - 90) * 0.35 + g() * 0.3), biceps: r1(37 + g() * 0.25), calf: r1(39 + g() * 0.2),
        neck: r1(39.5 + (w - 90) * 0.1 + g() * 0.2), bg: r1(5.4 + carbs / 400 + g() * 0.25), insulin: Math.round(18 + carbs / 12 + g() * 2) },
      events: {
        caffeine: caf,
        bowel: [...Array(1 + (rnd() < 0.4 ? 1 : 0))].map((_, j) => ({ n: j, t: null, l: 1 + Math.floor(rnd() * 3), o: null, d: null })),
        ketones: [{ n: 0, t: '07:30', l: null, o: null, d: null, a: r1(Math.max(0.1, 2.2 - carbs / 70 + g() * 0.3)) }],
        cold: rnd() < 0.5 ? [{ n: 0, t: null, l: null, o: 'Shower', d: 2 + Math.floor(rnd() * 3) }] : [],
        thermal: rnd() < 0.6 ? [{ n: 0, t: '15:00', l: cl(Math.round((carbs < 80 ? -1.2 : 0.2) + g() * 1.2), -3, 3), o: null, d: null, pr: rnd() < 0.5 ? 0 : 1 }] : [],
      },
    }
    S.days[d] = day
    const fb = Math.round(25 + g() * 6), sa = r1(5 + g() * 1.2), sh: [string, number][] = [['breakfast', 0.25], ['lunch', 0.35], ['dinner', 0.4]]
    S.log[d] = sh.map(([m, q]) => ({ meal: m, g: 100, k: kcal * q, p: prot * q, c: carbs * q, f: fat * q, caf: m === 'breakfast' ? cs * 55 : 0, fb: fb * q, sa: sa * q }))
    day.insulin = Object.fromEntries(sh.map(([m, q]) => [m, Math.max(0, Math.round((0.1 * carbs * q + 0.035 * prot * q + (m === 'breakfast' ? 1 : 0) + g() * 0.8) * 2) / 2)]))
    if (train && !sick) S.sessions[d] = [{ kind: 'strength', dur: 60, rpe: 6 + Math.floor(rnd() * 3), items: [{ sets: 5, reps: 5, kg: 100 + Math.round((74 - i) / 5) * 2.5 }] }]
    else if (i % 4 === 1 && !sick) S.sessions[d] = [{ kind: 'cardio', dur: 45, rpe: 5, items: [{ min: 45, km: 7.5 + g() }] }]
    delete day.values.bg
    if (rnd() < 0.85) S.suppLog[d] = [{ name: 'Magnesium bisglycinate', unit: 'mg', dose: 133, n: 2, status: 'taken' }]
  }
  for (const [d, v] of EHB_EXAMPLE) (S.days[d] = S.days[d] || { values: {}, events: {}, tags: [], sport: [] }).values = Object.assign(S.days[d].values || {}, { bg: v })
  return S
}
