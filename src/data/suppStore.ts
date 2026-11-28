import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import type { TrackedRecord } from './types'
import { deleteRecord, patchRecord, saveMany, saveRecord } from './repo'
import { randomId, stableId } from './uuid'
import { uiGet, uiSet } from './dayStore'
import { SLOTS, dueItems, hasNut, sumSuppNut, type Intake, type Supp } from '../supps/config'
import { addDays, nowHM, today } from '../lib/dates'

const live = (r: TrackedRecord) => !r.deleted
const toSupp = (r: TrackedRecord): Supp => ({ name: '', category: 'supplement', form: 'capsule', dose: 0, unit: 'mg',
  applications: 1, use_count: 0, selected: false, slots: ['morning'], days: 'daily', cycle: null, nut: null, gpu: null,
  ...(r.payload as unknown as Partial<Supp>), id: r.id,
})

export function useSupps(): Supp[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return []
    return (await db.records.where('type').equals('supplement').toArray()).filter(live).map(toSupp)
  }, [db]) ?? []
}
export function useIntakes(date: string): Intake[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return []
    return (await db.records.where('[type+date]').equals(['supplement_intake', date]).toArray()).filter(live)
      .map((r) => ({ ...(r.payload as unknown as Intake), id: r.id }))
  }, [db, date]) ?? []
}
/** days on which each item was taken */
export function useSuppUsage(): Map<string, number> {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    const m = new Map<string, Set<string>>()
    if (!db) return new Map()
    await db.records.where('type').equals('supplement_intake').each((r) => {
      if (r.deleted || (r.payload.status && r.payload.status !== 'taken')) return
      const id = String(r.payload.supplement_id)
      if (!m.has(id)) m.set(id, new Set())
      m.get(id)!.add(String(r.payload.date))
    })
    return new Map([...m].map(([k, v]) => [k, v.size]))
  }, [db]) ?? new Map()
}

/** nutrients from supplements taken on a day (counted per unit of dose) */
export const suppNut = (intakes: Intake[]) => sumSuppNut(intakes.map((e) => ({ status: e.status, nut: e.nut, dose: e.dose, times: e.applications })))

export function useSuppWriter() {
  const { db, session } = useAuth()
  const uid = session?.user.id ?? 'none'
  const need = () => { if (!db) throw new Error('Not signed in'); return db }
  const planId = (date: string, slot: string, suppId: string) => stableId(`${uid}:supplement_intake:plan:${date}:${slot}:${suppId}`)
  const snap = (x: Supp) => ({ supplement_id: x.id, name: x.name, category: x.category, form: x.form, dose: x.dose, unit: x.unit, applications: x.applications || 1, nut: hasNut(x.nut) ? { ...x.nut } : null })

  const w = {
    async saveSupp(x: Omit<Supp, 'id'> & { id?: string }) {
      const d = need()
      const { id, ...rest } = x
      const rid = id ?? randomId()
      await saveRecord(d, rid, 'supplement', rest as unknown as Record<string, unknown>)
      return rid
    },
    async patchSupp(id: string, patch: Partial<Supp>) { await patchRecord(need(), id, 'supplement', patch) },
    async deleteSupp(id: string) { await deleteRecord(need(), id) },
    /** confirm or skip a planned item */
    async setPlanned(date: string, slot: string, x: Supp, status: 'taken' | 'skipped') {
      const d = need()
      await saveRecord(d, await planId(date, slot, x.id), 'supplement_intake', {
        date, slot, ...snap(x), plan: true, status, taken_at: status === 'taken' && date === today() ? nowHM() : null,
      })
      if (status === 'taken') await patchRecord(d, x.id, 'supplement', { use_count: (x.use_count || 0) + 1 })
    },
    async setStatus(e: Intake, status: Intake['status']) {
      const { id, ...rest } = e
      await saveRecord(need(), id, 'supplement_intake', { ...rest, status, taken_at: status === 'taken' && e.date === today() ? nowHM() : null })
    },
    async saveIntake(e: Intake) { const { id, ...rest } = e; await saveRecord(need(), id, 'supplement_intake', rest as unknown as Record<string, unknown>) },
    async addManual(date: string, slot: string, x: Supp) {
      const id = randomId()
      await saveRecord(need(), id, 'supplement_intake', { date, slot, ...snap(x), plan: false, status: 'taken', taken_at: date === today() ? nowHM() : null })
      return id
    },
    /** planned items of a past day go back to "planned"; everything else is removed */
    async undo(e: Intake) {
      if (e.plan && e.date < today()) await w.setStatus(e, 'planned')
      else await deleteRecord(need(), e.id)
    },
    /** days that have passed keep the plan that applied to them: open items are stored once as "planned",
     *  so later changes to the selection do not rewrite the past. Stored with an old edit time, so a
     *  confirmation from another device always wins. */
    async materialisePlan(supps: Supp[]) {
      const d = need()
      const t = today()
      const until = uiGet<string | null>('planUntil', null)
      if (!until) { uiSet('planUntil', addDays(t, -1)); return }
      let day = addDays(until, 1), n = 0
      const items = []
      while (day < t && n < 400) {
        const have = (await d.records.where('[type+date]').equals(['supplement_intake', day]).toArray()).map((r) => ({ ...(r.payload as unknown as Intake), id: r.id }))
        for (const [slot] of SLOTS) {
          for (const x of dueItems(supps, have, slot, day)) {
            const id = await planId(day, slot, x.id)
            if (await d.records.get(id)) continue
            items.push({ id, type: 'supplement_intake' as const, payload: { date: day, slot, ...snap(x), plan: true, status: 'planned', taken_at: null } })
          }
        }
        uiSet('planUntil', day)
        day = addDays(day, 1); n++
      }
      if (items.length) await saveMany(d, items, new Date(0).toISOString())
    },
  }
  return w
}
