import { addDays, parse, shortDate } from '../lib/dates'
import { fmt } from '../lib/dates'

export const SLOTS: [string, string][] = [['morning', 'Morning'], ['evening', 'Evening']]
export const FORMS = ['pill', 'capsule', 'powder', 'drops', 'liquid']
export const UNITS = ['mg', 'g', 'µg', 'IU', 'ml', 'drops', 'pcs']
export const DAYN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const NUTK: [string, string, string][] = [['k', 'kcal', ''], ['p', 'Protein', 'g'], ['c', 'Carbs', 'g'], ['f', 'Fat', 'g'], ['sa', 'Salt', 'g']]

export type Nut = Partial<Record<'k' | 'p' | 'c' | 'f' | 'sa', number | null>>
export interface Cycle { on: number; off: number; start: string }
export interface Supp {
  id: string
  name: string
  category: 'supplement' | 'medication'
  form: string
  dose: number
  unit: string
  applications: number
  use_count: number
  selected: boolean
  slots: string[]
  days: 'daily' | number[]
  cycle: Cycle | null
  nut: Nut | null
  gpu: number | null
}
export interface Intake {
  id: string
  date: string
  slot: string
  supplement_id: string
  name: string
  category: string
  form: string
  dose: number
  unit: string
  applications: number
  nut?: Nut | null
  plan: boolean
  status: 'taken' | 'skipped' | 'planned'
  taken_at: string | null
}

const n2 = (v: number) => { v = Math.round(v * 1000) / 1000; return fmt(v, v % 1 ? (v * 10 % 1 ? 2 : 1) : 0) }
export const doseTxt = (v: number, u: string) => `${n2(v)} ${u}${u === 'mg' && v >= 1000 ? ` (${n2(v / 1000)} g)` : ''}`
const wdOf = (d: string) => (parse(d).getDay() + 6) % 7 + 1
export const hasNut = (n?: Nut | null) => !!n && (['k', 'p', 'c', 'f', 'sa'] as const).some((k) => (n[k] ?? 0) > 0)
/** nutrients of supplement intakes that were taken (values per unit of dose x dose x applications); n = intakes that carried nutrients */
export function sumSuppNut(rows: { status?: string | null; nut?: Nut | null; dose?: number | null; times?: number | null }[]) {
  const t = { k: 0, p: 0, c: 0, f: 0, sa: 0, n: 0 }
  for (const e of rows) {
    if (e.status && e.status !== 'taken') continue
    if (!hasNut(e.nut)) continue
    const q = (e.dose || 0) * (e.times || 1)
    for (const k of ['k', 'p', 'c', 'f', 'sa'] as const) t[k] += (e.nut![k] || 0) * q
    t.n++
  }
  return t
}
export const gramsPerUnit = (u: string) => (u === 'g' || u === 'ml' ? 1 : u === 'mg' ? 0.001 : u === 'µg' ? 1e-6 : null)

export function cycleInfo(x: { cycle: Cycle | null }, d: string) {
  const c = x.cycle
  if (!c || !(c.on > 0) || !(c.off > 0) || !c.start) return null
  const n = Math.round((parse(d).getTime() - parse(c.start).getTime()) / 864e5), P = (c.on + c.off) * 7
  if (n < 0) return { on: false, before: true, text: `cycle starts ${shortDate(c.start).split(', ')[1]}` }
  const pos = n % P, on = pos < c.on * 7, into = on ? pos : pos - c.on * 7, len = on ? c.on : c.off, next = addDays(d, (on ? c.on * 7 : P) - pos)
  return { on, text: `${on ? 'on phase' : 'off phase'}, week ${Math.floor(into / 7) + 1} of ${len}${on ? ', pauses ' : ', resumes '}${shortDate(next).split(', ')[1]}` }
}
export const cycleText = (x: Supp) => (x.cycle ? `, cycle ${x.cycle.on} on / ${x.cycle.off} off` : '')
export const dayText = (x: Supp) => (!x.days || x.days === 'daily' ? 'daily' : x.days.slice().sort().map((n) => DAYN[n - 1]).join(' '))
export const slotsOf = (x: Supp) => (x.slots && x.slots.length ? x.slots : ['morning'])
export const slotText = (x: Supp) => slotsOf(x).map((k) => SLOTS.find((z) => z[0] === k)![1].toLowerCase()).join(' and ')

/** items due in a slot on a day (paused = those switched off by their cycle) */
export function dueItems(supps: Supp[], taken: Intake[], slot: string, d: string, paused = false) {
  const wd = wdOf(d), have = taken.filter((e) => e.slot === slot).map((e) => e.supplement_id)
  return supps.filter((x) => { const ci = cycleInfo(x, d); return paused ? !!ci && !ci.on : !ci || ci.on })
    .filter((x) => x.selected && slotsOf(x).includes(slot) && (!x.days || x.days === 'daily' || x.days.includes(wd)) && !have.includes(x.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
}
