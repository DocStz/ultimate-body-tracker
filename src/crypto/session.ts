import { signOut } from '../data/backend'
import { lockDevice } from './keys'

/** Sign out also forgets this device's key, so the next person on this browser cannot unlock. */
export async function signOutAndLock(userId: string | undefined): Promise<void> {
  if (userId) await lockDevice(userId)
  await signOut()
}
