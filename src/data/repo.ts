// All writes go through here: local database first, marked "dirty" (the outbox),
// then the sync engine is nudged to upload.
import type { LocalDb } from './localDb'
import { dateOf, type RecordType, type TrackedRecord } from './types'
import { requestSync } from './sync'

/** A new edit must always be newer than the version it replaces,
 *  even if this device's clock runs behind another device's. */
function nextTimestamp(previous?: string): string {
  const now = Date.now()
  const prev = previous ? new Date(previous).getTime() : 0
  return new Date(Math.max(now, prev + 1)).toISOString()
}

function build(existing: TrackedRecord | undefined, id: string, type: RecordType, payload: Record<string, unknown>, schemaVersion: number, ts?: string): TrackedRecord {
  return {
    id,
    type,
    payload,
    schemaVersion,
    clientUpdatedAt: ts ?? nextTimestamp(existing?.clientUpdatedAt),
    serverUpdatedAt: existing?.serverUpdatedAt,
    deleted: false,
    dirty: 1,
    date: dateOf(payload),
  }
}

export async function saveRecord(
  db: LocalDb,
  id: string,
  type: RecordType,
  payload: Record<string, unknown>,
  schemaVersion = 1,
): Promise<void> {
  await db.transaction('rw', db.records, async () => {
    const existing = await db.records.get(id)
    await db.records.put(build(existing, id, type, payload, schemaVersion))
  })
  requestSync()
}

/** Merge fields into a record's payload (creates the record if needed). */
export async function patchRecord(
  db: LocalDb,
  id: string,
  type: RecordType,
  patch: Record<string, unknown>,
  base: Record<string, unknown> = {},
  derive?: (p: Record<string, unknown>) => Record<string, unknown>,
): Promise<void> {
  await db.transaction('rw', db.records, async () => {
    const existing = await db.records.get(id)
    const prev = existing && !existing.deleted ? existing.payload : base
    const merged = { ...prev, ...patch }
    await db.records.put(build(existing, id, type, derive ? derive(merged) : merged, existing?.schemaVersion ?? 1))
  })
  requestSync()
}

/** Many records at once (used by the importer). */
export async function saveMany(
  db: LocalDb,
  items: { id: string; type: RecordType; payload: Record<string, unknown> }[],
  ts?: string,   // fixed edit time; used for background records that must never win against a real edit
): Promise<void> {
  const CHUNK = 500
  for (let i = 0; i < items.length; i += CHUNK) {
    const chunk = items.slice(i, i + CHUNK)
    await db.transaction('rw', db.records, async () => {
      const existing = await db.records.bulkGet(chunk.map((x) => x.id))
      await db.records.bulkPut(chunk.map((x, k) => build(existing[k], x.id, x.type, x.payload, 1, ts)))
    })
  }
  requestSync()
}

/** Deletion = tombstone, so the deletion itself syncs to all devices. */
export async function deleteRecord(db: LocalDb, id: string): Promise<void> {
  await db.transaction('rw', db.records, async () => {
    const existing = await db.records.get(id)
    if (!existing || existing.deleted) return
    await db.records.put({
      ...existing,
      deleted: true,
      clientUpdatedAt: nextTimestamp(existing.clientUpdatedAt),
      dirty: 1,
    })
  })
  requestSync()
}

/** Read-modify-write inside one transaction, so quick successive edits never work on stale data. */
export async function mutateRecord(
  db: LocalDb,
  id: string,
  type: RecordType,
  fn: (p: Record<string, unknown>) => Record<string, unknown>,
): Promise<void> {
  await db.transaction('rw', db.records, async () => {
    const existing = await db.records.get(id)
    if (!existing || existing.deleted) return
    await db.records.put(build(existing, id, type, fn(existing.payload), existing.schemaVersion))
  })
  requestSync()
}

/** Tombstone the given records (importer). */
export async function removeIds(db: LocalDb, ids: string[]): Promise<void> {
  const now = Date.now()
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500)
    await db.transaction('rw', db.records, async () => {
      const recs = await db.records.bulkGet(chunk)
      await db.records.bulkPut(recs.filter((r): r is TrackedRecord => !!r && !r.deleted).map((r) => ({
        ...r, deleted: true, dirty: 1 as const, clientUpdatedAt: new Date(Math.max(now, new Date(r.clientUpdatedAt).getTime() + 1)).toISOString(),
      })))
    })
  }
  requestSync()
}
