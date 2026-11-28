// Reading and writing everything that belongs to one calendar day.
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import type { TrackedRecord } from './types'
import { deleteRecord, patchRecord, saveRecord } from './repo'
import { randomId, stableId } from './uuid'
import { isSyncedUi, scheduleUiSave } from './uiSync'
import { DEFAULT_PROFILE, skinfoldBf, type Profile } from '../day/calc'

export interface DayData {
  dayLog: Record<string, unknown>
  sleep: Record<string, unknown> | null
  bf: Record<string, Record<string, unknown>>          // by method
  values: Record<string, Record<string, unknown>>      // by metric key
  events: Record<string, TrackedRecord[]>              // by metric key, sorted
}

const EMPTY: DayData = { dayLog: {}, sleep: null, bf: {}, values: {}, events: {} }

const evSort = (a: TrackedRecord, b: TrackedRecord) => {
  const ta = (a.payload.time as string) || '99', tb = (b.payload.time as string) || '99'
  return ta < tb ? -1 : ta > tb ? 1 : Number(a.payload.n || 0) - Number(b.payload.n || 0)
}

export function useDay(date: string): DayData {
  const { db } = useAuth()
  return (
    useLiveQuery(async () => {
      if (!db) return EMPTY
      const recs = (await db.records.where('date').equals(date).toArray()).filter((r) => !r.deleted)
      const out: DayData = { dayLog: {}, sleep: null, bf: {}, values: {}, events: {} }
      for (const r of recs) {
        const p = r.payload
        if (r.type === 'day_log') out.dayLog = p
        else if (r.type === 'sleep_entry') out.sleep = p
        else if (r.type === 'body_fat_entry') out.bf[String(p.method)] = p
        else if (r.type === 'metric_value') out.values[String(p.metric_key)] = p
        else if (r.type === 'metric_event') (out.events[String(p.metric_key)] ||= []).push(r)
      }
      for (const k of Object.keys(out.events)) out.events[k].sort(evSort)
      return out
    }, [db, date]) ?? EMPTY
  )
}

/** Dates that have any entry (for the dots in the week strip and calendar). */
export function useDatesWithData(): Set<string> {
  const { db } = useAuth()
  return (
    useLiveQuery(async () => {
      if (!db) return new Set<string>()
      const s = new Set<string>()
      await db.records.where('date').above('').each((r) => {
        if (!r.deleted && r.date) s.add(r.date)
      })
      return s
    }, [db]) ?? new Set<string>()
  )
}

export function useProfile(): Profile {
  const { db } = useAuth()
  const rec = useLiveQuery(async () => {
    if (!db) return null
    const all = await db.records.where('type').equals('user_profile').toArray()
    return all.find((r) => !r.deleted) ?? null
  }, [db])
  return rec ? { ...DEFAULT_PROFILE, ...(rec.payload as Partial<Profile>) } : DEFAULT_PROFILE
}

export function useCustomTags(): string[] {
  const { db } = useAuth()
  return (
    useLiveQuery(async () => {
      if (!db) return []
      const all = await db.records.where('type').equals('metric_option').toArray()
      return all
        .filter((r) => !r.deleted && r.payload.metric_key === 'day_tags')
        .sort((a, b) => Number(a.payload.sort_order || 0) - Number(b.payload.sort_order || 0))
        .map((r) => String(r.payload.label))
    }, [db]) ?? []
  )
}

/** All write operations for day data, bound to the signed-in user. */
export function useDayWriter() {
  const { db, session } = useAuth()
  const uid = session?.user.id ?? 'none'
  const need = () => {
    if (!db) throw new Error('Not signed in')
    return db
  }

  return {
    async setDayLog(date: string, patch: Record<string, unknown>) {
      const d = need()
      await patchRecord(d, await stableId(`${uid}:day_log:${date}`), 'day_log', patch, { date })
    },
    /** value null (and no options) removes the metric value */
    async setMetric(date: string, key: string, patch: { value_number?: number | null; value_text?: string | null; options?: string[] }) {
      const d = need()
      const id = await stableId(`${uid}:metric_value:${key}:${date}`)
      const existing = await d.records.get(id)
      const next: Record<string, unknown> = { ...(existing && !existing.deleted ? existing.payload : {}), metric_key: key, date, ...patch }
      // a value typed by hand is manual from now on; the Health Connect import never overwrites it
      if ('value_number' in patch && next.source === 'health_connect' && patch.value_number !== next.imported_value) next.source = 'manual'
      const empty = (next.value_number == null) && !next.value_text && !(Array.isArray(next.options) && next.options.length)
      if (empty) await deleteRecord(d, id)
      else await saveRecord(d, id, 'metric_value', next)
    },
    async setSleep(date: string, patch: Record<string, unknown>) {
      const d = need()
      await patchRecord(d, await stableId(`${uid}:sleep_entry:${date}`), 'sleep_entry', patch, { date })
    },
    async setBodyFat(date: string, method: string, patch: Record<string, unknown>) {
      const d = need()
      await patchRecord(d, await stableId(`${uid}:body_fat_entry:${date}:${method}`), 'body_fat_entry', patch, { date, method })
    },
    /** one skinfold changed: merge with the stored folds and recompute body fat (jp3_siri_v2, sites by sex) */
    async setSkinfold(date: string, field: string, v: number | null, profile: Profile) {
      const d = need()
      await patchRecord(d, await stableId(`${uid}:body_fat_entry:${date}:skinfold_3site_self`), 'body_fat_entry', { [field]: v },
        { date, method: 'skinfold_3site_self' },
        (p) => ({ ...p, formula_id: 'jp3_siri_v2', sex: profile.sex, bf_percent: skinfoldBf(profile, p, date) }))
    },
    /** add or remove one option of a multiple-choice metric (day tags, training tags) */
    async toggleOption(date: string, key: string, label: string, force?: boolean) {
      const d = need()
      const id = await stableId(`${uid}:metric_value:${key}:${date}`)
      const existing = await d.records.get(id)
      const cur = existing && !existing.deleted && Array.isArray(existing.payload.options) ? (existing.payload.options as string[]) : []
      const has = cur.includes(label)
      const want = force ?? !has
      if (want === has) return
      const next = want ? [...cur, label] : cur.filter((z) => z !== label)
      if (next.length) await saveRecord(d, id, 'metric_value', { metric_key: key, date, options: next })
      else await deleteRecord(d, id)
    },
    async addEvent(date: string, key: string, fields: Record<string, unknown>) {
      const d = need()
      await saveRecord(d, randomId(), 'metric_event', { metric_key: key, date, n: Date.now(), ...fields })
    },
    async updateEvent(rec: TrackedRecord, patch: Record<string, unknown>) {
      const d = need()
      await saveRecord(d, rec.id, 'metric_event', { ...rec.payload, ...patch })
    },
    async deleteEvent(rec: TrackedRecord) {
      await deleteRecord(need(), rec.id)
    },
    async addCustomTag(label: string, sortOrder: number) {
      const d = need()
      await saveRecord(d, await stableId(`${uid}:metric_option:day_tags:${label.toLowerCase()}`), 'metric_option', {
        metric_key: 'day_tags', role: 'choice', label, sort_order: sortOrder,
      })
    },
    async removeCustomTag(label: string) {
      await deleteRecord(need(), await stableId(`${uid}:metric_option:day_tags:${label.toLowerCase()}`))
    },
    async setProfile(patch: Partial<Profile>) {
      const d = need()
      await patchRecord(d, await stableId(`${uid}:user_profile`), 'user_profile', patch, { ...DEFAULT_PROFILE })
    },
  }
}

// ---------- per-device UI memory (not synced) ----------
export function uiGet<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(`ubt.ui.${key}`)
    return v == null ? fallback : (JSON.parse(v) as T)
  } catch {
    return fallback
  }
}
export function uiSet(key: string, value: unknown) {
  try {
    localStorage.setItem(`ubt.ui.${key}`, JSON.stringify(value))
  } catch {
    /* storage unavailable */
  }
  if (isSyncedUi(key)) scheduleUiSave()
}
