// The sync engine: push local changes, then pull remote changes.
// Conflict rule: last write wins, judged by clientUpdatedAt.
import { useSyncExternalStore } from 'react'
import type { LocalDb } from './localDb'
import { asPlain, fetchRecord, plainRow, pullRecords, pushRows, type ServerRow } from './backend'
import { dateOf, isRecordType, type TrackedRecord } from './types'
import { currentKeys, envelopeId, loadDeviceKeys, markServerEncrypted, readEnvelope, serverEncrypted } from '../crypto/keys'
import { isSealed, keyedId, openBody, sealBody, type WorkingKeys } from '../crypto/e2ee'
import { runMigrations } from './migrations'
import { applyUiState, setUiSyncTarget } from './uiSync'

type SyncPhase = 'idle' | 'syncing' | 'offline' | 'error' | 'locked'

interface SyncState {
  phase: SyncPhase
  lastSyncAt: string | null
  error: string | null
  /** rows received since the app started that this device could not decrypt (shown in Settings) */
  undecryptable: number
}

const BATCH = 500                 // rows per upload (each batch gets its own server timestamp)
const OVERLAP_MS = 2 * 60 * 1000  // re-read the last 2 minutes, so no concurrent write is ever missed
const INTERVAL_MS = 3 * 60 * 1000 // background sync every 3 minutes

let state: SyncState = { phase: 'idle', lastSyncAt: null, error: null, undecryptable: 0 }
const listeners = new Set<() => void>()
function set(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

let db: LocalDb | null = null
let userId: string | null = null
let migrated = false
let running = false
let again = false
let debounce: number | undefined
let timer: number | undefined

const time = (iso: string) => new Date(iso).getTime()

// ---------- encryption at the boundary ----------
// The local database always holds readable records with their own IDs. Only what crosses the network
// is encrypted: the row ID becomes a keyed hash of the local ID, the type becomes 'enc', the payload ciphertext.
// The key envelope is the one record that always travels readable (it is useless without passphrase or recovery key).

type Mode = { enc: false } | { enc: true; keys: WorkingKeys }
class Locked extends Error {}

const rowIds = new Map<string, string>()   // local ID → keyed row ID (cache)
async function rowIdOf(keys: WorkingKeys, localId: string) {
  let id = rowIds.get(localId)
  if (!id) { id = await keyedId(keys.idk, localId); rowIds.set(localId, id) }
  return id
}

export async function sealRecord(keys: WorkingKeys, r: TrackedRecord): Promise<ServerRow> {
  if (r.type === 'key_envelope') return plainRow(r)
  const id = await rowIdOf(keys, r.id)
  return {
    id, type: 'enc',
    payload: await sealBody(keys.enc, id, { i: r.id, t: r.type, s: r.schemaVersion, p: r.payload }),
    schema_version: 1, client_updated_at: r.clientUpdatedAt, deleted: r.deleted,
  }
}

/** Decides per sync run: readable or encrypted traffic, or stop because this device is locked. */
async function prepare(d: LocalDb, uid: string): Promise<Mode> {
  // this device's remembered keys must be looked up before deciding whether the account is locked
  await loadDeviceKeys(uid)
  const keys = currentKeys(uid)
  // Always take the newest envelope from the server first: it carries the "server is encrypted" flag,
  // so a device never uploads readable data after another device has encrypted the account.
  let env = await readEnvelope(d, uid)
  const fetched = await fetchRecord(await envelopeId(uid))
  const remote = fetched && asPlain(fetched)   // the envelope is always stored readable
  if (remote) {
    const local = await d.records.get(remote.id)
    if (!local || (local.dirty === 0 && time(remote.clientUpdatedAt) > time(local.clientUpdatedAt))) {
      await d.records.put(remote)
      env = remote.deleted ? null : (remote.payload as unknown as typeof env)
    }
  }
  const enc = await serverEncrypted(d, env)
  if (enc) await markServerEncrypted(d)
  if (enc && !keys) throw new Locked()
  return enc && keys ? { enc: true, keys } : { enc: false }
}

async function push(d: LocalDb, mode: Mode) {
  const dirty = await d.records.where('dirty').equals(1).toArray()
  for (let i = 0; i < dirty.length; i += BATCH) {
    const batch = dirty.slice(i, i + BATCH)
    const rows = mode.enc ? await Promise.all(batch.map((r) => sealRecord(mode.keys, r))) : batch.map(plainRow)
    await pushRows(rows)
    // Clear the dirty flag only if the record was not edited again meanwhile.
    await d.transaction('rw', d.records, async () => {
      for (const sent of batch) {
        const now = await d.records.get(sent.id)
        if (now && now.clientUpdatedAt === sent.clientUpdatedAt) await d.records.update(sent.id, { dirty: 0 })
      }
    })
  }
}


async function pull(d: LocalDb, uid: string, mode: Mode) {
  const cursor = (await d.meta.get('pullCursor'))?.value ?? null
  const since = cursor ? new Date(time(cursor) - OVERLAP_MS).toISOString() : null
  const remote = await pullRecords(since)
  if (remote.length === 0) return
  // decrypt first: no crypto may run inside a database transaction
  const keys = currentKeys(uid)
  const incoming: { rec: TrackedRecord; reencrypt: boolean }[] = []
  let sawEnc = false
  for (const r of remote) {
    if (r.type === 'enc') {
      sawEnc = true
      if (!keys) { await markServerEncrypted(d); throw new Locked() }
      if (!isSealed(r.payload)) { set({ undecryptable: state.undecryptable + 1 }); continue }
      try {
        const b = await openBody(keys.enc, r.id, r.payload)
        // a decrypted body must name a known record type; a tombstone of a retired type is simply dropped,
        // anything else is treated like a row that could not be read
        if (!isRecordType(b.t) && r.deleted) continue
        if (!isRecordType(b.t) || typeof b.i !== 'string' || !b.p || typeof b.p !== 'object') throw new Error(`unexpected body (type ${String(b.t)})`)
        rowIds.set(b.i, r.id)
        incoming.push({ rec: { id: b.i, type: b.t, payload: b.p, schemaVersion: b.s, clientUpdatedAt: r.clientUpdatedAt, serverUpdatedAt: r.serverUpdatedAt, deleted: r.deleted, dirty: 0, date: dateOf(b.p) }, reencrypt: false })
      } catch (e) {
        set({ undecryptable: state.undecryptable + 1 })
        console.error('[sync] could not decrypt row', r.id, e)
      }
    } else {
      // readable row: the envelope, or data from a device that still runs an old version
      const plain = asPlain(r)
      if (!plain) { set({ undecryptable: state.undecryptable + 1 }); continue }
      incoming.push({ rec: plain, reencrypt: mode.enc && plain.type !== 'key_envelope' })
    }
  }
  if (sawEnc) await markServerEncrypted(d)
  await d.transaction('rw', d.records, d.meta, async () => {
    for (const { rec, reencrypt } of incoming) {
      const local = await d.records.get(rec.id)
      // A newer local version (including an edit still waiting for upload) is never overwritten.
      if (local && time(local.clientUpdatedAt) > time(rec.clientUpdatedAt)) continue
      if (reencrypt && local && local.clientUpdatedAt === rec.clientUpdatedAt) continue
      await d.records.put(reencrypt ? { ...rec, dirty: 1 } : rec)
    }
    const newest = remote[remote.length - 1].serverUpdatedAt!
    if (!cursor || time(newest) > time(cursor)) await d.meta.put({ key: 'pullCursor', value: newest })
  })
}

export async function syncNow(): Promise<void> {
  const d = db
  if (!d) return
  if (!navigator.onLine) { set({ phase: 'offline' }); return }
  if (running) { again = true; return }
  running = true
  set({ phase: 'syncing', error: null })
  try {
    do {
      again = false
      const mode = await prepare(d, userId!)
      await push(d, mode)
      await pull(d, userId!, mode)
      await applyUiState()
      if (!migrated && userId) {
        migrated = true
        if (await runMigrations(d, userId)) again = true
      }
    } while (again)
    if (d === db) set({ phase: 'idle', lastSyncAt: new Date().toISOString() })
  } catch (e) {
    if (e instanceof Locked) { if (d === db) set({ phase: 'locked', error: null }); return }
    console.error('[sync]', e)
    set({ phase: navigator.onLine ? 'error' : 'offline', error: e instanceof Error ? e.message : String(e) })
  } finally {
    running = false
  }
}

/** Runs a sync and waits until it (and any queued follow-up run) has finished. */
export async function syncAndWait(): Promise<void> {
  await syncNow()
  while (running) await new Promise((ok) => setTimeout(ok, 200))
  if (state.phase === 'error') throw new Error(state.error ?? 'Sync failed')
  if (state.phase === 'offline') throw new Error('Offline. Connect to the internet and try again.')
}

/** Called after every local write: sync shortly after the user stops typing. */
export function requestSync() {
  window.clearTimeout(debounce)
  debounce = window.setTimeout(syncNow, 1500)
}

const onOnline = () => syncNow()
const onOffline = () => set({ phase: 'offline' })
const onVisible = () => { if (document.visibilityState === 'visible') syncNow() }

export function startSync(localDb: LocalDb, uid: string) {
  stopSync()
  db = localDb
  userId = uid
  setUiSyncTarget(localDb, uid)
  migrated = false
  set({ phase: navigator.onLine ? 'idle' : 'offline', error: null, lastSyncAt: null })
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  document.addEventListener('visibilitychange', onVisible)
  timer = window.setInterval(syncNow, INTERVAL_MS)
  syncNow()
}

export function stopSync() {
  db = null
  setUiSyncTarget(null, null)
  window.clearInterval(timer)
  window.clearTimeout(debounce)
  window.removeEventListener('online', onOnline)
  window.removeEventListener('offline', onOffline)
  document.removeEventListener('visibilitychange', onVisible)
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l) },
    () => state,
  )
}
