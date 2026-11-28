// Fold states and sort orders are kept in localStorage for instant use and synced across devices
// through one record per account. Other per-device preferences (last open view, filters) stay local.
import type { LocalDb } from './localDb'
import { saveRecord } from './repo'
import { stableId } from './uuid'

const PREFIX = 'ubt.ui.'
const SYNCED = new Set([
  // fold states
  'sessClosed', 'progClosed', 'allOpen', 'sprintClosed', 'bloodClosed', 'tplClosed', 'girths',
  // sort orders of lists
  'sessSort', 'progSort', 'tplSort', 'bloodSort', 'sprintSort',
  // order of the event blocks
  'eventOrder',
])
export const isSyncedUi = (key: string) => SYNCED.has(key) || key.startsWith('fold.')

let ctx: { db: LocalDb; uid: string } | null = null
let timer: number | undefined
let pending = false

export function setUiSyncTarget(db: LocalDb | null, uid: string | null) {
  ctx = db && uid ? { db, uid } : null
}
const recId = (uid: string) => stableId(`${uid}:ui_state`)

/** take over the fold states stored for the account (called after every pull) */
export async function applyUiState() {
  if (!ctx || pending) return            // a local change is about to be saved: don't overwrite it
  const r = await ctx.db.records.get(await recId(ctx.uid))
  if (!r || r.deleted) return
  const v = (r.payload.values ?? {}) as Record<string, unknown>
  for (const [k, val] of Object.entries(v)) {
    try { localStorage.setItem(PREFIX + k, JSON.stringify(val)) } catch { /* storage unavailable */ }
  }
}

/** called by uiSet for synced keys: save shortly after the last change */
export function scheduleUiSave() {
  if (!ctx) return
  pending = true
  window.clearTimeout(timer)
  timer = window.setTimeout(saveNow, 1200)
}

async function saveNow() {
  const c = ctx
  if (!c) { pending = false; return }
  try {
    const id = await recId(c.uid)
    const prev = await c.db.records.get(id)
    const values: Record<string, unknown> = { ...((prev && !prev.deleted ? prev.payload.values : {}) as Record<string, unknown>) }
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith(PREFIX)) continue
      const k = key.slice(PREFIX.length)
      if (!isSyncedUi(k)) continue
      try { values[k] = JSON.parse(localStorage.getItem(key) as string) } catch { /* ignore */ }
    }
    await saveRecord(c.db, id, 'ui_state', { values })
  } finally {
    pending = false
  }
}
