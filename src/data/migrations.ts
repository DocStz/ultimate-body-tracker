// One-time local data migrations, run after a successful sync.
import type { LocalDb } from './localDb'
import { patchRecord, saveMany } from './repo'
import { DEFAULT_PROFILE } from '../day/calc'
import { EVENTS } from '../day/config'
import { stableId } from './uuid'
import { BEV_ORDER, SEED, seedPayload } from '../food/config'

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

/** Every account has the caffeine drinks in its food list from the start, so the Caffeine event always offers its selection.
 *  Checked at each app start, after a sync: a drink is added only if the account never held a food of that name. Deleted
 *  foods count, so a drink the user removed stays removed. Stable IDs keep two devices from creating the same drink twice,
 *  and the edit time 0 means a seeded drink never wins against a real edit. */
async function seedDrinks(db: LocalDb, userId: string) {
  const foods = await db.records.where('type').equals('food').toArray()
  const names = new Set(foods.map((r) => String(r.payload?.name ?? '').trim().toLowerCase()))
  const add: { id: string; type: 'food'; payload: Record<string, unknown> }[] = []
  for (const row of SEED.filter((r) => BEV_ORDER.includes(r[0]))) {
    if (names.has(row[0].toLowerCase())) continue
    const id = await stableId(`${userId}:seed_food:${row[0]}`)
    if (await db.records.get(id)) continue
    add.push({ id, type: 'food', payload: seedPayload(row) })
  }
  if (!add.length) return false
  await saveMany(db, add, new Date(0).toISOString())
  return true
}

export async function runMigrations(db: LocalDb, userId: string): Promise<boolean> {
  // order matters: the visibility default looks at whether the account holds data, so it runs before anything is seeded
  const vis = await initVisibility(db, userId)
  const drinks = await seedDrinks(db, userId)
  return vis || drinks
}
