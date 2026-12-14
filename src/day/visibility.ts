// Which sections and fields of the Day and Events tabs are shown. Stored with the profile, synced.
// Hiding never deletes anything: values stay in the data, Analysis, Overview and the CSV export.
import { EVENTS, GIRTHS, VITALS } from './config'
import { useProfile } from '../data/dayStore'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'

/** Optional per-meal fields of the Food tab: off unless switched on in Visible parameters, or shown
 *  when values of that kind already exist; switching it off hides it in any case. */
export const INSULIN_KEY = 'food.insulin'
export const MEAL_BG_KEY = 'food.bg'
function useMealFieldShown(key: string, type: string): boolean {
  const p = useProfile()
  const { db } = useAuth()
  const logged = useLiveQuery(async () => (db ? (await db.records.where('type').equals(type).filter((r) => !r.deleted).count()) > 0 : false), [db, type])
  if (Array.isArray(p.hidden) && p.hidden.includes(key)) return false
  return (Array.isArray(p.shown) && p.shown.includes(key)) || !!logged
}
export const useInsulinShown = () => useMealFieldShown(INSULIN_KEY, 'meal_insulin')
export const useMealBgShown = () => useMealFieldShown(MEAL_BG_KEY, 'meal_glucose')

export interface VisGroup { key: string; label: string; fields?: [string, string][] }

export const DAY_VIS: VisGroup[] = [
  { key: 'day.sleep', label: 'Sleep', fields: [['f.sleep_quality', 'Quality'], ['f.resting_hr_night', 'Resting heart rate (night)'], ['f.hrv', 'HRV']] },
  { key: 'day.weight', label: 'Weight' },
  { key: 'day.girths', label: 'Circumferences', fields: GIRTHS.map(([k, l]) => [`f.${k}`, l] as [string, string]) },
  { key: 'day.vitals', label: 'Vitals', fields: VITALS.map(([k, l]) => [`f.${k}`, l] as [string, string]) },
  { key: 'day.bodyfat', label: 'Body fat' },
  { key: 'day.training', label: 'Training', fields: [['f.training_tags', 'Training chips'], ['f.steps', 'Steps']] },
  { key: 'day.activity', label: 'Activity' },
  { key: 'day.tags', label: 'Day tags' },
  { key: 'day.state', label: 'State' },
  { key: 'day.comment', label: 'Comment' },
]
export const EVENT_VIS: VisGroup[] = EVENTS.map((e) => ({ key: `ev.${e.key}`, label: e.name }))

export function useHidden(): Set<string> {
  const p = useProfile()
  return new Set(Array.isArray(p.hidden) ? p.hidden : [])
}
