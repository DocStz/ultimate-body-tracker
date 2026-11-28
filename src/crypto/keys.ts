// Key state without React: used by the sync engine and by the screens (through keyStore.ts).
//   Envelope: one plain record of type key_envelope per account; it syncs like any other record.
//   Working keys: in memory while the app runs, and as NON-EXTRACTABLE keys in this browser's storage
//   ("remember this device"). The browser can use them but never hands out their bytes, not even to the app.
//   Lock now / Sign out deletes them from this device; the next start asks for the passphrase.
import Dexie, { type Table } from 'dexie'
import type { LocalDb } from '../data/localDb'
import { stableId } from '../data/uuid'
import type { Envelope, WorkingKeys } from './e2ee'

class KeyDb extends Dexie {
  keys!: Table<{ userId: string; enc: CryptoKey; idk: CryptoKey; at: string }, string>
  constructor() {
    super('ubt-keys')
    this.version(1).stores({ keys: 'userId' })
  }
}
const kdb = new KeyDb()

let active: { userId: string; keys: WorkingKeys } | null = null
let loadedFor: string | null = null
let loading: Promise<void> | null = null
let version = 0
const listeners = new Set<() => void>()
const emit = () => { version++; listeners.forEach((l) => l()) }

export const subscribeKeys = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const keyVersion = () => version
export const keysLoadedFor = () => loadedFor

/** Working keys of the signed-in user, or null when locked. */
export const currentKeys = (userId: string): WorkingKeys | null => (active?.userId === userId ? active.keys : null)

/** Load remembered keys for this user (once per user per app start). */
export function loadDeviceKeys(userId: string): Promise<void> {
  if (loadedFor === userId) return Promise.resolve()
  if (loading) return loading
  loading = (async () => {
    try {
      const row = await kdb.keys.get(userId)
      active = row ? { userId, keys: { enc: row.enc, idk: row.idk } } : null
    } catch (e) {
      console.warn('[keys] browser storage not available', e)
      active = null
    }
    loadedFor = userId
    loading = null
    emit()
  })()
  return loading
}

export async function rememberKeys(userId: string, keys: WorkingKeys) {
  active = { userId, keys }
  loadedFor = userId
  try { await kdb.keys.put({ userId, ...keys, at: new Date().toISOString() }) } catch (e) { console.warn('[keys] could not remember this device', e) }
  emit()
}

export async function lockDevice(userId: string): Promise<void> {
  if (active?.userId === userId) active = null
  try { await kdb.keys.delete(userId) } catch { /* nothing stored */ }
  emit()
}

// ---------- envelope and server mode ----------
export const envelopeId = (userId: string) => stableId(`${userId}:key_envelope`)

export async function readEnvelope(db: LocalDb, userId: string): Promise<Envelope | null> {
  const r = await db.records.get(await envelopeId(userId))
  return r && !r.deleted ? (r.payload as unknown as Envelope) : null
}

/** True once this account's data on the server is encrypted. Sticky: set by the migration,
 *  by the envelope flag, or as soon as this device sees one encrypted row. */
export async function serverEncrypted(db: LocalDb, env: Envelope | null): Promise<boolean> {
  if (env?.server === 'encrypted') return true
  return (await db.meta.get('e2ee'))?.value === 'on'
}

export async function markServerEncrypted(db: LocalDb): Promise<void> {
  await db.meta.put({ key: 'e2ee', value: 'on' })
}
