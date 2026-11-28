// One-time local data migrations, run after a successful sync.
import type { LocalDb } from './localDb'
import { patchRecord } from './repo'
import { DEFAULT_PROFILE } from '../day/calc'
import { EVENTS } from '../day/config'
import { stableId } from './uuid'

/** Event types shown to a new account; all others start hidden and are switched on in Visible parameters. */
const NEW_USER_EVENTS = ['caffeine', 'bowel_movement']

/** Runs once per account: sets the starting visibility. Accounts that already hold data keep everything visible,
 *  so existing users see no change; a new account starts with caffeine and bowel movements only. */
async function initVisibility(db: LocalDb, userId: string) {
  const id = await stableId(`${userId}:user_profile`)
  const prof = await db.records.get(id)
  if (prof && !prof.deleted && Array.isArray(prof.payload.hidden)) return false
  const NOT_DATA = new Set(['user_profile', 'consent', 'ui_state', 'overview_state', 'overview_view', 'key_envelope', 'hc_settings'])
  const hasData = (await db.records.toArray()).some((r) => !r.deleted && !NOT_DATA.has(r.type))
  const hidden = hasData ? [] : EVENTS.filter((e) => !NEW_USER_EVENTS.includes(e.key)).map((e) => `ev.${e.key}`)
  await patchRecord(db, id, 'user_profile', { hidden }, { ...DEFAULT_PROFILE })
  return true
}

export async function runMigrations(db: LocalDb, userId: string): Promise<boolean> {
  return initVisibility(db, userId)
}
