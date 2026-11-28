// Which Health Connect source goes into which app field, condensed how, on which day, from which app.
// Stored as one synced record per account (type hc_settings), so the mapping is the same on every device.
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { saveRecord } from '../data/repo'
import { stableId } from '../data/uuid'
import type { HcSource } from './hc'

export type Agg = 'sum' | 'last' | 'first' | 'avg' | 'min' | 'max'
export type DayRule = 'calendar' | 'wake' | 'custom'

export interface MapRow {
  source: HcSource
  target: string        // metric key, or 'off'
  agg: Agg
  dayRule: DayRule
  dayStart: string      // 'HH:MM', used by the custom rule
  app: string           // 'all' or a package name
}

interface HcSettings { rows: MapRow[]; from: string | null; lastImport?: string; apps?: string[] }

export const SOURCES: { key: HcSource; label: string; unit: string; aggregated: boolean }[] = [
  { key: 'steps', label: 'Steps', unit: 'steps', aggregated: true },
  { key: 'resting_hr', label: 'Resting heart rate', unit: 'bpm', aggregated: false },
  { key: 'hrv', label: 'HRV (RMSSD)', unit: 'ms', aggregated: false },
  { key: 'total_kcal', label: 'Total calories burned', unit: 'kcal', aggregated: true },
]

/** app fields a source may go into: same unit only */
export const TARGETS: { key: string; label: string; unit: string }[] = [
  { key: 'steps', label: 'Steps', unit: 'steps' },
  { key: 'resting_hr_average', label: 'Resting heart rate average (Vitals)', unit: 'bpm' },
  { key: 'resting_hr_night', label: 'Resting heart rate (night) (Sleep)', unit: 'bpm' },
  { key: 'hrv', label: 'HRV (night) (Sleep)', unit: 'ms' },
  { key: 'hrv_average', label: 'HRV average (Vitals)', unit: 'ms' },
  { key: 'kcal_device', label: 'Calories burned (device)', unit: 'kcal' },
]

export const AGG_LABEL: Record<Agg, string> = { sum: 'Sum', last: 'Last', first: 'First', avg: 'Average', min: 'Lowest', max: 'Highest' }
export const RULE_LABEL: Record<DayRule, string> = { calendar: 'Calendar day', wake: 'Wake-up day', custom: 'Custom day start' }

const DEFAULT_ROWS: MapRow[] = [
  { source: 'steps', target: 'steps', agg: 'sum', dayRule: 'calendar', dayStart: '04:00', app: 'all' },
  { source: 'resting_hr', target: 'resting_hr_average', agg: 'last', dayRule: 'calendar', dayStart: '04:00', app: 'all' },
  { source: 'hrv', target: 'hrv', agg: 'last', dayRule: 'wake', dayStart: '04:00', app: 'all' },
  { source: 'total_kcal', target: 'kcal_device', agg: 'sum', dayRule: 'calendar', dayStart: '04:00', app: 'all' },
]

const settingsId = (uid: string) => stableId(`${uid}:hc_settings`)

export function useHcSettings(): HcSettings | undefined {
  const { db, session } = useAuth()
  const uid = session?.user.id
  return useLiveQuery(async () => {
    if (!db || !uid) return undefined
    const r = await db.records.get(await settingsId(uid))
    const saved = r && !r.deleted ? (r.payload as unknown as HcSettings) : null
    // complete the defaults with what was saved, so new sources appear automatically
    const rows = DEFAULT_ROWS.map((d) => ({ ...d, ...(saved?.rows?.find((x) => x.source === d.source) ?? {}) }))
    return { rows, from: saved?.from ?? null, lastImport: saved?.lastImport, apps: saved?.apps ?? [] }
  }, [db, uid])
}

export function useHcSettingsWriter() {
  const { db, session } = useAuth()
  return async (s: HcSettings) => {
    if (!db || !session) return
    await saveRecord(db, await settingsId(session.user.id), 'hc_settings', s as unknown as Record<string, unknown>)
  }
}
