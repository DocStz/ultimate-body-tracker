// Deleting an account: first on the server, then every trace on this device.
import { deleteAccountOnServer, ensureFreshSession, signOutLocal } from './backend'
import { deleteLocalDb } from './localDb'
import { stopSync } from './sync'
import { lockDevice } from '../crypto/keys'

/** set by the reload after a deletion, so the sign-in screen can confirm it once */
const DELETED_FLAG = 'ubt.accountDeleted'

/** Deletes the account for good. Throws (and changes nothing) if the server refuses; once the server has
 *  deleted it, the device is cleaned up whatever else fails, and the app restarts at the sign-in screen. */
export async function deleteAccountEverywhere(userId: string, confirmEmail: string): Promise<void> {
  await ensureFreshSession()
  await deleteAccountOnServer(confirmEmail)
  // from here on the account no longer exists: nothing below may stop the clean-up
  stopSync()
  try { await lockDevice(userId) } catch { /* no key on this device */ }
  await signOutLocal()
  try { await deleteLocalDb(userId) } catch (e) { console.error('[delete account] local database', e) }
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('ubt.')) keys.push(k) }
    keys.forEach((k) => localStorage.removeItem(k))
    sessionStorage.setItem(DELETED_FLAG, '1')
  } catch { /* storage unavailable */ }
  window.location.replace('/')
}

/** true once, right after an account was deleted on this device */
export function takeDeletedFlag(): boolean {
  try {
    if (sessionStorage.getItem(DELETED_FLAG) !== '1') return false
    sessionStorage.removeItem(DELETED_FLAG)
    return true
  } catch {
    return false
  }
}
