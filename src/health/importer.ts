// Health Connect import: read → condense per day → compare with the app → preview → write.
// Rule: empty fields are filled; values that came from Health Connect and were never edited are updated;
// everything entered or changed by hand stays untouched. Every imported value carries its origin.
import type { LocalDb } from '../data/localDb'
import { saveMany } from '../data/repo'
import { stableId } from '../data/uuid'
import { addDays } from '../lib/dates'
import { HealthConnect, type HcSample } from './hc'
import { SOURCES, type MapRow } from './mapping'

export type Status = 'fill' | 'update' | 'same' | 'manual'
interface PlanItem { source: string; target: string; date: string; value: number; raw: number | null; status: Status; current: number | null }
export interface Plan { items: PlanItem[]; from: string; to: string; apps: string[] }

// Deliberately UTC: wall() below shifts each sample by its own zone offset so that the Date's UTC fields hold the
// local wall-clock time; reading them with UTC getters avoids a second zone conversion. Not interchangeable with lib/dates.iso.
const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`

/** wall-clock time of a sample as a Date whose UTC fields are the local time */
function wall(s: HcSample): Date {
  const offsetMin = s.offset != null ? s.offset / 60 : -new Date(s.t).getTimezoneOffset()
  return new Date(s.t + offsetMin * 60000)
}

function dayOf(s: HcSample, row: MapRow): string {
  const w = wall(s)
  if (row.dayRule === 'wake') {
    // night values belong to the morning the night ended: from 18:00 on, a value counts for the next day
    return w.getUTCHours() >= 18 ? addDays(ymd(w), 1) : ymd(w)
  }
  if (row.dayRule === 'custom') {
    const [h, m] = row.dayStart.split(':').map(Number)
    return ymd(new Date(w.getTime() - ((h || 0) * 60 + (m || 0)) * 60000))
  }
  return ymd(w)
}

function condense(vals: { t: number; v: number }[], agg: MapRow['agg']): number {
  const s = vals.slice().sort((a, b) => a.t - b.t)
  switch (agg) {
    case 'first': return s[0].v
    case 'min': return Math.min(...s.map((x) => x.v))
    case 'max': return Math.max(...s.map((x) => x.v))
    case 'avg': return s.reduce((a, x) => a + x.v, 0) / s.length
    case 'sum': return s.reduce((a, x) => a + x.v, 0)
    default: return s[s.length - 1].v
  }
}

const round = (source: string, v: number) => (source === 'hrv' ? Math.round(v * 10) / 10 : Math.round(v))

/** Reads one mapping row from Health Connect: date → value and number of raw records (null for daily totals). */
async function collect(row: MapRow, from: string, to: string, apps: Set<string>): Promise<Map<string, { value: number; raw: number | null }>> {
  const out = new Map<string, { value: number; raw: number | null }>()
  const origins = row.app && row.app !== 'all' ? [row.app] : undefined
  const src = SOURCES.find((s) => s.key === row.source)!
  if (src.aggregated) {
    const at = row.dayRule === 'custom' ? row.dayStart : '00:00'
    const res = await HealthConnect.aggregateDaily({ type: row.source as 'steps' | 'total_kcal', start: `${from}T${at}`, end: `${addDays(to, 1)}T${at}`, origins })
    res.apps.forEach((a) => apps.add(a))
    for (const d of res.days) {
      const date = d.start.slice(0, 10)
      if (date >= from && date <= to && d.value > 0) out.set(date, { value: round(row.source, d.value), raw: null })
    }
    return out
  }
  const startMs = Date.parse(`${addDays(from, -1)}T00:00:00Z`), endMs = Date.parse(`${addDays(to, 2)}T00:00:00Z`)
  const res = await HealthConnect.readSamples({ type: row.source as 'resting_hr' | 'hrv', startMs, endMs, origins })
  const by = new Map<string, { t: number; v: number }[]>()
  for (const s of res.samples) {
    apps.add(s.app)
    const date = dayOf(s, row)
    if (date < from || date > to) continue
    if (!by.has(date)) by.set(date, [])
    by.get(date)!.push({ t: s.t, v: s.value })
  }
  for (const [date, vals] of by) out.set(date, { value: round(row.source, condense(vals, row.agg)), raw: vals.length })
  return out
}

export async function planImport(db: LocalDb, uid: string, rows: MapRow[], from: string, to: string): Promise<Plan> {
  const items: PlanItem[] = []
  const apps = new Set<string>()
  for (const row of rows) {
    if (row.target === 'off') continue
    const data = await collect(row, from, to, apps)
    const ids = await Promise.all([...data.keys()].map((d) => stableId(`${uid}:metric_value:${row.target}:${d}`)))
    const existing = await db.records.bulkGet(ids)
    ;[...data.entries()].forEach(([date, { value, raw }], i) => {
      const e = existing[i]
      const p = e && !e.deleted ? e.payload : null
      const cur = p && typeof p.value_number === 'number' ? (p.value_number as number) : null
      let status: Status
      if (cur == null) status = 'fill'
      else if (p!.source === 'health_connect') status = cur === value ? 'same' : 'update'
      else status = 'manual'
      items.push({ source: row.source, target: row.target, date, value, raw, status, current: cur })
    })
  }
  items.sort((a, b) => (a.target === b.target ? (a.date < b.date ? 1 : -1) : a.target < b.target ? -1 : 1))
  return { items, from, to, apps: [...apps].sort() }
}

/** Writes the "fill" and "update" items. Returns the number written. */
export async function applyImport(db: LocalDb, uid: string, plan: Plan): Promise<number> {
  const now = new Date().toISOString()
  const todo = plan.items.filter((i) => i.status === 'fill' || i.status === 'update')
  const ids = await Promise.all(todo.map((i) => stableId(`${uid}:metric_value:${i.target}:${i.date}`)))
  const existing = await db.records.bulkGet(ids)
  await saveMany(db, todo.map((i, k) => {
    const prev = existing[k] && !existing[k]!.deleted ? existing[k]!.payload : {}
    return {
      id: ids[k], type: 'metric_value' as const,
      payload: { ...prev, metric_key: i.target, date: i.date, value_number: i.value, source: 'health_connect', hc_source: i.source, imported_value: i.value, imported_at: now, hc_raw: i.raw },
    }
  }))
  return todo.length
}
