import type { LocalDb } from '../data/localDb'

/** Hands a file to the browser; the object URL stays alive long enough for larger files. */
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.style.display = 'none'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

/** The JSON backup file (also read back by Settings → Import JSON backup). Returns the record count. */
export async function downloadBackup(db: LocalDb, user: string | undefined, name: string): Promise<number> {
  const records = await db.records.toArray()
  const file = { app: 'ultimate-body-tracker', exportedAt: new Date().toISOString(), user, count: records.length, records }
  downloadBlob(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }), name)
  return records.length
}
