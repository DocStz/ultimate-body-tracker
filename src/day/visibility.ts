// Which sections and fields of the Day and Events tabs are shown. Stored with the profile, synced.
// Hiding never deletes anything: values stay in the data, Analysis, Overview and the CSV export.
import { EVENTS, GIRTHS, VITALS } from './config'
import { useProfile } from '../data/dayStore'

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
