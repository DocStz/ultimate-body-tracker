import Dexie, { type Table } from 'dexie'
import { dateOf, type TrackedRecord } from './types'

// One local database PER USER. Logging in as another user never shows
// or uploads the previous user's local data.
export class LocalDb extends Dexie {
  records!: Table<TrackedRecord, string>
  meta!: Table<{ key: string; value: string }, string>

  constructor(userId: string) {
    super(`ubt-${userId}`)
    // records are indexed by calendar date for the day screens; the upgrade fills the date for a database created before that index existed
    this.version(2)
      .stores({
        records: 'id, type, dirty, clientUpdatedAt, date, [type+date]',
        meta: 'key',
      })
      .upgrade((tx) =>
        tx.table('records').toCollection().modify((r: TrackedRecord) => {
          r.date = dateOf(r.payload)
        }),
      )
  }
}

let current: LocalDb | null = null

export function openLocalDb(userId: string): LocalDb {
  if (current && current.name === `ubt-${userId}`) return current
  current?.close()
  current = new LocalDb(userId)
  return current
}

export function closeLocalDb() {
  current?.close()
  current = null
}

/** Removes a user's local database from this device (after the account was deleted). */
export async function deleteLocalDb(userId: string): Promise<void> {
  if (current && current.name === `ubt-${userId}`) closeLocalDb()
  await Dexie.delete(`ubt-${userId}`)
}
