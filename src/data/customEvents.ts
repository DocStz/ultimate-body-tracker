// User-defined events: the definition is a synced record; entries are ordinary event records with the key
// "custom:<definition id>". Each entry stores a snapshot (name, unit, level label), so renaming a definition
// never changes the meaning of old entries.
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { deleteRecord, saveRecord } from './repo'
import { randomId } from './uuid'
import type { EventCfg } from '../day/config'

export type Measure = 'count' | 'amount' | 'dots'
export interface CustomDef {
  id: string; name: string; measure: Measure; unit: string; labels: [string, string, string]
  duration: boolean; text: boolean; archived?: boolean; created: number
}
export const DOTS = ['●', '●●', '●●●']
export const LABEL_PRESETS: [string, string, string][] = [['mild', 'moderate', 'strong'], ['small', 'normal', 'large']]
export const customKey = (id: string) => `custom:${id}`

export function useCustomDefs(): CustomDef[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return []
    return (await db.records.where('type').equals('custom_event_def').toArray()).filter((r) => !r.deleted)
      .map((r) => ({ id: r.id, ...(r.payload as unknown as Omit<CustomDef, 'id'>) }))
      .sort((a, b) => (a.created || 0) - (b.created || 0))
  }, [db]) ?? []
}

/** number of entries of one custom event (decides whether the measure may still change) */
export function useCustomCount(id: string | undefined): number {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db || !id) return 0
    const key = customKey(id)
    return (await db.records.where('type').equals('metric_event').toArray()).filter((r) => !r.deleted && r.payload.metric_key === key).length
  }, [db, id]) ?? 0
}

export function useCustomWriter() {
  const { db } = useAuth()
  const need = () => { if (!db) throw new Error('Not signed in'); return db }
  return {
    async save(d: Omit<CustomDef, 'id'> & { id?: string }) {
      const id = d.id ?? randomId()
      const { id: _i, ...payload } = { ...d, id }
      void _i
      await saveRecord(need(), id, 'custom_event_def', payload)
      return id
    },
    async remove(id: string) { await deleteRecord(need(), id) },
  }
}

export function defToCfg(d: CustomDef): EventCfg {
  return {
    key: customKey(d.id), name: d.name, time: true, custom: d,
    ...(d.measure === 'dots' ? { levels: DOTS, hints: d.labels } : {}),
    ...(d.measure === 'amount' ? { amount: { unit: d.unit, step: 'any', label: d.unit || 'amount', required: true } } : {}),
    duration: d.duration, note: d.text,
  }
}
