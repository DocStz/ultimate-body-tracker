// Every piece of tracked data is one record. Each record type corresponds to one
// kind of tracked data; the payload keeps the stored column names.
export const RECORD_TYPES = [
  'user_profile',
  'day_log',          // weight, activity factor, comment (one per date)
  'sleep_entry',      // one per night, booked on the day of waking
  'body_fat_entry',   // one per date and method
  'metric_value',     // daily metric values (one per metric and date)
  'metric_event',     // events (any number per day)
  'metric_option',    // user-defined options, e.g. own day tags
  'food', 'dish', 'food_template', 'food_log', 'meal_insulin',
  'exercise', 'session_template', 'workout_session',
  'supplement', 'supplement_schedule', 'supplement_intake',
  'diet_sprint', 'bloodwork', 'blood_template',
  'consent',          // agreement to the tester note (document, version, time)
  'meal_glucose',     // blood glucose before a meal (mmol/L)
  'overview_state',   // last view of the Overview table (columns, sort, filters)
  'overview_view',    // saved Overview views ("templates")
  'blood_marker',     // a marker in the catalogue (name, unit, reference range)
  'custom_event_def', // a user-defined event (name, measure, unit, dot labels, duration, free text)
  'ui_state',         // fold states and sort orders, synced across devices
  'hc_settings',      // Health Connect mapping (source → field, per day, day rule, app) and import range
  'key_envelope',     // encryption: the data key, locked by passphrase and by recovery key (never readable without one of them)
] as const

export type RecordType = (typeof RECORD_TYPES)[number]
export const isRecordType = (t: unknown): t is RecordType => typeof t === 'string' && (RECORD_TYPES as readonly string[]).includes(t)

export interface TrackedRecord {
  id: string                 // UUID, created on the device
  type: RecordType
  payload: Record<string, unknown>
  schemaVersion: number
  clientUpdatedAt: string    // ISO time of the last edit on a device; decides conflicts
  serverUpdatedAt?: string   // ISO time the server stored it; sync bookmark
  deleted: boolean           // tombstone
  dirty: 0 | 1               // 1 = changed locally, not yet pushed (the outbox)
  date?: string              // local index only: copy of payload.date
}

export const dateOf = (payload: Record<string, unknown>) =>
  typeof payload.date === 'string' ? payload.date : undefined
