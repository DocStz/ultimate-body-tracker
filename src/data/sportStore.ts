import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import type { LocalDb } from './localDb'
import type { TrackedRecord } from './types'
import { deleteRecord, mutateRecord, patchRecord, saveMany, saveRecord } from './repo'
import { randomId, stableId } from './uuid'
import { EX_SEED, KIND, type Kind, type Session, type SItem } from '../sport/config'

export interface Exercise { id: string; name: string; kind: Kind; use_count: number }
const live = (r: TrackedRecord) => !r.deleted
const toSession = (r: TrackedRecord) => ({ ...(r.payload as unknown as Session), id: r.id })

export function useExercises(): Exercise[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return []
    const all = await db.records.where('type').equals('exercise').toArray()
    return all.filter(live).map((r) => ({ ...(r.payload as unknown as Exercise), id: r.id }))
  }, [db]) ?? []
}
export function useSessionsOn(date: string): Session[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return []
    return (await db.records.where('[type+date]').equals(['workout_session', date]).toArray()).filter(live).map(toSession)
  }, [db, date]) ?? []
}
export function useAllSessions(enabled = true): Session[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db || !enabled) return []
    return (await db.records.where('type').equals('workout_session').toArray()).filter(live).map(toSession)
  }, [db, enabled]) ?? []
}
export function usePrograms(): Session[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return []
    return (await db.records.where('type').equals('session_template').toArray()).filter(live).map(toSession)
  }, [db]) ?? []
}

/** last performance of an exercise before a given day (for "last time") */
export function lastPerf(all: Session[], exId: string, skip: string | null, d: string) {
  const sorted = all.filter((s) => (s.date ?? '') <= d && s.id !== skip).sort((a, b) => ((a.date ?? '') < (b.date ?? '') ? 1 : (a.date ?? '') > (b.date ?? '') ? -1 : b.created - a.created))
  for (const s of sorted) {
    const it = s.items.find((i) => i.exercise_id === exId)
    if (it) return { it, d: s.date! }
  }
  return null
}

async function countKind(db: LocalDb, date: string, kind: Kind) {
  const all = await db.records.where('[type+date]').equals(['workout_session', date]).toArray()
  return all.filter((r) => live(r) && r.payload.kind === kind).length
}

export function useSportWriter() {
  const { db, session } = useAuth()
  const uid = session?.user.id ?? 'none'
  const need = () => { if (!db) throw new Error('Not signed in'); return db }

  /** a logged session switches the matching training chip on; removing the last one switches it off again (only if the app set it) */
  async function syncChip(date: string, kind: Kind) {
    const d = need()
    const name = KIND[kind]
    const n = await countKind(d, date, kind)
    const id = await stableId(`${uid}:metric_value:training_tags:${date}`)
    const ex = await d.records.get(id)
    const p = ex && !ex.deleted ? ex.payload : { metric_key: 'training_tags', date, options: [] }
    const opts = Array.isArray(p.options) ? (p.options as string[]) : []
    const auto = Array.isArray(p.auto) ? (p.auto as string[]) : []
    if (n > 0 && !opts.includes(name)) await saveRecord(d, id, 'metric_value', { ...p, options: [...opts, name], auto: [...auto, name] })
    else if (n === 0 && auto.includes(name)) {
      const next = opts.filter((t) => t !== name)
      if (next.length) await saveRecord(d, id, 'metric_value', { ...p, options: next, auto: auto.filter((t) => t !== name) })
      else await deleteRecord(d, id)
    }
  }

  const w = {
    async addExercise(name: string, kind: Kind): Promise<Exercise> {
      const id = randomId()
      await saveRecord(need(), id, 'exercise', { name, kind, use_count: 0 })
      return { id, name, kind, use_count: 0 }
    },
    async renameExercise(x: Exercise, name: string) { await patchRecord(need(), x.id, 'exercise', { name }) },
    async bumpExercise(x: Exercise) { await patchRecord(need(), x.id, 'exercise', { use_count: (x.use_count || 0) + 1 }) },
    async deleteExercise(id: string) { await deleteRecord(need(), id) },
    async seedExercises() {
      await saveMany(need(), (Object.entries(EX_SEED) as [Kind, string[]][]).flatMap(([kind, names]) =>
        names.map((name) => ({ id: randomId(), type: 'exercise' as const, payload: { name, kind, use_count: 0 } }))))
    },
    async saveSession(s: Session) {
      const { id, ...rest } = s
      await saveRecord(need(), id, 'workout_session', rest as unknown as Record<string, unknown>)
    },
    async createSession(date: string, s: Omit<Session, 'id'>) {
      const id = randomId()
      await saveRecord(need(), id, 'workout_session', { ...s, date } as unknown as Record<string, unknown>)
      await syncChip(date, s.kind)
      return id
    },
    async deleteSession(s: Session) {
      await deleteRecord(need(), s.id)
      if (s.date) await syncChip(s.date, s.kind)
    },
    async moveSession(s: Session, to: string) {
      const from = s.date
      await w.saveSession({ ...s, date: to })
      if (from) await syncChip(from, s.kind)
      await syncChip(to, s.kind)
    },
    async saveProgram(t: Session) {
      const { id, ...rest } = t
      const { date: _d, time: _t, ...clean } = rest as Session
      void _d; void _t
      await saveRecord(need(), id, 'session_template', clean as unknown as Record<string, unknown>)
    },
    async createProgram(t: Omit<Session, 'id'>) {
      const id = randomId()
      await w.saveProgram({ ...t, id })
      return id
    },
    async deleteProgram(id: string) { await deleteRecord(need(), id) },
    /** change fields of a session or programme (or of one of its items) without stale data */
    async patchSession(s: Session, isTpl: boolean, patch: Partial<Session>) {
      await mutateRecord(need(), s.id, isTpl ? 'session_template' : 'workout_session', (p) => ({ ...p, ...patch }))
    },
    async patchItem(s: Session, isTpl: boolean, itemId: string, patch: Partial<SItem>) {
      await mutateRecord(need(), s.id, isTpl ? 'session_template' : 'workout_session', (p) => ({
        ...p, items: ((p.items as SItem[]) || []).map((i) => (i.id === itemId ? { ...i, ...patch } : i)),
      }))
    },
    async setItems(s: Session, isTpl: boolean, fn: (items: SItem[]) => SItem[]) {
      await mutateRecord(need(), s.id, isTpl ? 'session_template' : 'workout_session', (p) => ({ ...p, items: fn((p.items as SItem[]) || []) }))
    },
  }
  return w
}

export const newItem = (kind: Kind, x: { id: string; name: string }, base: Partial<SItem> = {}, keepNote = true): SItem =>
  kind === 'cardio'
    ? { id: randomId(), exercise_id: x.id, name: x.name, duration_min: null, distance_km: null, avg_hr: null, max_hr: null, device_kcal: null, note: keepNote ? base.note || '' : '' }
    : { id: randomId(), exercise_id: x.id, name: x.name, sets: base.sets ?? null, reps: base.reps ?? null, reps_mode: base.reps_mode || 'total', load_kg: base.load_kg ?? null,
      ...(kind === 'strength' ? { rest_sec: base.rest_sec ?? null } : { hold_sec: base.hold_sec ?? null }), note: keepNote ? base.note || '' : '' }
