// Key actions and React hooks for the screens. The state itself lives in keys.ts.
import { useLiveQuery } from 'dexie-react-hooks'
import { useSyncExternalStore } from 'react'
import { useAuth } from '../auth/AuthProvider'
import type { LocalDb } from '../data/localDb'
import { saveRecord } from '../data/repo'
import { fetchRecordPayload } from '../data/backend'
import { createEnvelope, rekeyEnvelope, unlockEnvelope, type Envelope, type WorkingKeys } from './e2ee'
import { currentKeys, envelopeId, keysLoadedFor, keyVersion, readEnvelope, rememberKeys, subscribeKeys } from './keys'

export { currentKeys, loadDeviceKeys, lockDevice } from './keys'

/** re-render on lock/unlock */
function useKeyVersion(): number {
  return useSyncExternalStore(subscribeKeys, keyVersion)
}

/** undefined while loading; null = encryption not set up for this account */
function useEnvelope(): Envelope | null | undefined {
  const { db, session } = useAuth()
  const uid = session?.user.id
  return useLiveQuery(async () => (db && uid ? readEnvelope(db, uid) : null), [db, uid])
}

interface KeyState {
  envelope: Envelope | null | undefined
  ready: boolean       // remembered keys of this device have been looked up
  unlocked: boolean
}

export function useKeyState(): KeyState {
  const { session } = useAuth()
  useKeyVersion()
  const envelope = useEnvelope()
  const uid = session?.user.id
  return { envelope, ready: !!uid && keysLoadedFor() === uid, unlocked: !!uid && !!currentKeys(uid) }
}

/** First setup, step 1: create the keys in memory. Nothing is saved until commitSetup,
 *  so abandoning the setup before the recovery key is confirmed leaves no trace. */
export async function prepareSetup(db: LocalDb, userId: string, passphrase: string) {
  const taken = 'Encryption is already set up for this account (on another device). Reload the app and unlock with that passphrase.'
  if (await readEnvelope(db, userId)) throw new Error(taken)
  if (!navigator.onLine) throw new Error('Set up encryption while online, so the app can check that no other device has done it already.')
  if (await fetchRecordPayload(await envelopeId(userId))) throw new Error(taken)
  return createEnvelope(userId, passphrase)
}

/** First setup, step 2 (after the recovery key was confirmed): save the envelope and unlock this device. */
export async function commitSetup(db: LocalDb, userId: string, prepared: { env: Envelope; keys: WorkingKeys }): Promise<void> {
  if (await readEnvelope(db, userId)) throw new Error('Encryption was set up on another device meanwhile. Reload the app and unlock with that passphrase.')
  await saveRecord(db, await envelopeId(userId), 'key_envelope', prepared.env as unknown as Record<string, unknown>)
  await rememberKeys(userId, prepared.keys)
}

export async function unlockDevice(db: LocalDb, userId: string, secret: { passphrase?: string; recovery?: string }): Promise<void> {
  const env = await readEnvelope(db, userId)
  if (!env) throw new Error('No encryption set up for this account.')
  await rememberKeys(userId, await unlockEnvelope(userId, env, secret))
}

export async function changePassphrase(db: LocalDb, userId: string, secret: { passphrase?: string; recovery?: string }, next: string): Promise<void> {
  const env = await readEnvelope(db, userId)
  if (!env) throw new Error('No encryption set up for this account.')
  const updated = await rekeyEnvelope(userId, env, secret, next)
  await saveRecord(db, await envelopeId(userId), 'key_envelope', updated as unknown as Record<string, unknown>)
  await rememberKeys(userId, await unlockEnvelope(userId, updated, { passphrase: next }))
}
