// Server-side encryption migration: replace the readable data on the server with encrypted data.
// Order matters; every step can be repeated safely if the run is interrupted:
//   1. sync, so nothing is waiting and this device holds the newest state
//   2. mark the account as encrypted (envelope flag): from now on every device uploads only ciphertext
//   3. upload an encrypted copy of every record (new row IDs, same edit times)
//   4. sync twice: newer readable edits from other devices are picked up and re-uploaded encrypted
//   5. check on the server that at least as many encrypted rows exist as records were sent
//   6. delete the readable rows (database function; it refuses if encrypted rows are fewer than readable ones)
import type { LocalDb } from '../data/localDb'
import { countServerRows, ensureFreshSession, purgeReadableRows, pushRows } from '../data/backend'
import { saveRecord } from '../data/repo'
import { sealRecord, syncAndWait } from '../data/sync'
import type { WorkingKeys } from './e2ee'
import { envelopeId, markServerEncrypted, readEnvelope } from './keys'

type Stage = 'sync' | 'upload' | 'verify' | 'cleanup' | 'done'
export interface Progress { stage: Stage; done: number; total: number }

const BATCH = 300

async function settle(db: LocalDb) {
  await syncAndWait()
  const waiting = await db.records.where('dirty').equals(1).count()
  if (waiting) throw new Error(`${waiting} change${waiting === 1 ? ' is' : 's are'} still waiting for upload. Tap Sync now, wait for "synced", then try again.`)
}

export async function encryptServer(db: LocalDb, uid: string, keys: WorkingKeys, onProgress: (p: Progress) => void): Promise<{ encrypted: number; removed: number }> {
  if (!navigator.onLine) throw new Error('Offline. Connect to the internet and try again.')
  await ensureFreshSession()   // a long run must not start on a sign-in that expires halfway
  onProgress({ stage: 'sync', done: 0, total: 0 })
  await settle(db)

  const env = await readEnvelope(db, uid)
  if (!env) throw new Error('Encryption is not set up for this account.')
  await markServerEncrypted(db)
  if (env.server !== 'encrypted') {
    await saveRecord(db, await envelopeId(uid), 'key_envelope', { ...env, server: 'encrypted', encryptedAt: new Date().toISOString() } as unknown as Record<string, unknown>)
  }

  const all = (await db.records.toArray()).filter((r) => r.type !== 'key_envelope')
  for (let i = 0; i < all.length; i += BATCH) {
    const batch = all.slice(i, i + BATCH)
    await pushRows(await Promise.all(batch.map((r) => sealRecord(keys, r))))
    onProgress({ stage: 'upload', done: Math.min(i + BATCH, all.length), total: all.length })
  }

  onProgress({ stage: 'verify', done: 0, total: 0 })
  await settle(db)
  await settle(db)
  const n = await db.records.where('type').notEqual('key_envelope').count()
  const c = await countServerRows()
  if (c.encrypted < n) throw new Error(`Only ${c.encrypted} of ${n} encrypted records arrived on the server. Nothing was deleted. Run it again.`)

  onProgress({ stage: 'cleanup', done: 0, total: 0 })
  const removed = await purgeReadableRows()
  onProgress({ stage: 'done', done: n, total: n })
  return { encrypted: n, removed }
}

/** Readable rows that appeared later (e.g. from a device with an old app version): re-encrypt and remove. */
export async function removeLeftovers(db: LocalDb): Promise<number> {
  await settle(db)
  await settle(db)
  return purgeReadableRows()
}
