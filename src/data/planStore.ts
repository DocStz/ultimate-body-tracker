// Diet sprints and bloodwork.
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { deleteRecord, saveRecord } from './repo'
import { randomId } from './uuid'
import { sprintFromRecord, sprintToRecord, type Sprint } from '../engine'

type Any = Record<string, any>

/** diet sprints in the engine's state shape (the engine computes with these) */
export function useSprints(): Any[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return []
    return (await db.records.where('type').equals('diet_sprint').toArray()).filter((r) => !r.deleted).map((r) => sprintFromRecord(r.id, r.payload as Any))
  }, [db]) ?? []
}

export function usePlanWriter() {
  const { db } = useAuth()
  const need = () => { if (!db) throw new Error('Not signed in'); return db }
  return {
    async saveSprint(s: Sprint) { await saveRecord(need(), s.id, 'diet_sprint', sprintToRecord(s)) },
    async createSprint(s: Sprint) { const id = randomId(); await saveRecord(need(), id, 'diet_sprint', sprintToRecord(s)); return id },
    async deleteSprint(id: string) { await deleteRecord(need(), id) },
    async saveBlood(b: Any) {
      const { id, collapsed: _c, ...rest } = b
      void _c
      await saveRecord(need(), id, 'bloodwork', { ...rest, items: (b.items || []).map((i: Any) => ({ id: i.id, marker: i.marker, unit: i.unit ?? '', value: i.value ?? null, ref_low: i.lo ?? null, ref_high: i.hi ?? null })) })
    },
    async deleteBlood(id: string) { await deleteRecord(need(), id) },
    async saveBloodTpl(t: Any) {
      await saveRecord(need(), t.id, 'blood_template', { name: t.name, created: t.created, is_preset: !!t.preset,
        items: (t.items || []).map((i: Any) => ({ id: i.id, marker: i.marker, unit: i.unit ?? '', ref_low: i.lo ?? null, ref_high: i.hi ?? null })) })
    },
    async deleteBloodTpl(id: string) { await deleteRecord(need(), id) },
    async saveBloodMarker(m: Any) { await saveRecord(need(), m.id ?? randomId(), 'blood_marker', { name: m.name, unit: m.unit ?? '', ref_low: m.lo ?? null, ref_high: m.hi ?? null }) },
  }
}
