// Import of a JSON backup made with Settings → Export JSON.
import type { LocalDb } from './localDb'
import { removeIds, saveMany } from './repo'
import { RECORD_TYPES, type RecordType, type TrackedRecord } from './types'

export interface BackupPlan {
  exportedAt: string | null
  user: string | null
  total: number
  fresh: TrackedRecord[]       // not in the app (deleted records in the file are not counted)
  differ: TrackedRecord[]      // in the app, but different
  same: number
  skipped: number              // unknown record types
}

const norm = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o: Record<string, unknown>, k) => { o[k] = (x as Record<string, unknown>)[k]; return o }, {}) : x))

export async function planBackup(text: string, db: LocalDb): Promise<BackupPlan> {
  let file: { app?: string; exportedAt?: string; user?: string; records?: TrackedRecord[] }
  try { file = JSON.parse(text) } catch { throw new Error('This file is not valid JSON.') }
  if (file.app !== 'ultimate-body-tracker' || !Array.isArray(file.records)) throw new Error('This is not a backup made with Export JSON in this app.')
  const known = new Set<string>(RECORD_TYPES)
  const plan: BackupPlan = { exportedAt: file.exportedAt ?? null, user: file.user ?? null, total: file.records.length, fresh: [], differ: [], same: 0, skipped: 0 }
  const local = new Map((await db.records.toArray()).map((r) => [r.id, r]))
  for (const r of file.records) {
    if (!r || typeof r.id !== 'string' || !known.has(r.type)) { plan.skipped++; continue }
    if (r.type === 'key_envelope') { plan.same++; continue }   // keys are never restored from a file
    const l = local.get(r.id)
    if (!l) { if (r.deleted) plan.same++; else plan.fresh.push(r); continue }
    if (!!l.deleted === !!r.deleted && l.type === r.type && norm(l.payload) === norm(r.payload)) plan.same++
    else plan.differ.push(r)
  }
  return plan
}

/** writes the records as new changes, so they win on the server and reach every device */
export async function applyBackup(db: LocalDb, plan: BackupPlan, restore: boolean): Promise<number> {
  const rows = restore ? [...plan.fresh, ...plan.differ] : plan.fresh
  const live = rows.filter((r) => !r.deleted), dead = rows.filter((r) => r.deleted)
  for (let i = 0; i < live.length; i += 500) {
    await saveMany(db, live.slice(i, i + 500).map((r) => ({ id: r.id, type: r.type as RecordType, payload: r.payload })))
  }
  if (dead.length) await removeIds(db, dead.map((r) => r.id))
  return rows.length
}
