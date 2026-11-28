// "Run check": encrypts and decrypts every local record in memory and compares the result with the original.
// Nothing is written, nothing is sent. Proves that the server-side encryption migration can encrypt the real data without loss.
import type { LocalDb } from '../data/localDb'
import { keyedId, openBody, sealBody, type WorkingKeys } from './e2ee'

const canon = (v: unknown): string => JSON.stringify(v, (_k, x) =>
  x && typeof x === 'object' && !Array.isArray(x)
    ? Object.keys(x).sort().reduce((o: Record<string, unknown>, k) => { o[k] = (x as Record<string, unknown>)[k]; return o }, {})
    : x)

export interface CheckResult {
  total: number
  identical: number
  failed: { id: string; type: string; reason: string }[]
  idCollisions: number
  byType: Record<string, number>
  plainBytes: number
  sealedBytes: number
  ms: number
}

export async function runCheck(db: LocalDb, keys: WorkingKeys, onProgress?: (done: number, total: number) => void): Promise<CheckResult> {
  const t0 = performance.now()
  const all = (await db.records.toArray()).filter((r) => r.type !== 'key_envelope')
  const res: CheckResult = { total: all.length, identical: 0, failed: [], idCollisions: 0, byType: {}, plainBytes: 0, sealedBytes: 0, ms: 0 }
  const seen = new Set<string>()
  for (let i = 0; i < all.length; i++) {
    const r = all[i]
    res.byType[r.type] = (res.byType[r.type] ?? 0) + 1
    try {
      const rowId = await keyedId(keys.idk, r.id)
      if (rowId !== await keyedId(keys.idk, r.id)) throw new Error('record ID not stable')
      if (seen.has(rowId)) res.idCollisions++
      seen.add(rowId)
      const body = { i: r.id, t: r.type, s: r.schemaVersion, p: r.payload }
      const sealed = await sealBody(keys.enc, rowId, body)
      const back = await openBody(keys.enc, rowId, sealed)
      res.plainBytes += JSON.stringify(r.payload).length
      res.sealedBytes += JSON.stringify(sealed).length
      if (canon(back) === canon(body)) res.identical++
      else res.failed.push({ id: r.id, type: r.type, reason: 'content differs after decryption' })
      // tamper test on the first record: a ciphertext moved to another row must be rejected
      if (i === 0) {
        let rejected = false
        try { await openBody(keys.enc, rowId.replace(/^./, (c) => (c === '0' ? '1' : '0')), sealed) } catch { rejected = true }
        if (!rejected) res.failed.push({ id: r.id, type: r.type, reason: 'tamper test: moved ciphertext was accepted' })
      }
    } catch (e) {
      res.failed.push({ id: r.id, type: r.type, reason: e instanceof Error ? e.message : String(e) })
    }
    if (onProgress && (i % 250 === 0 || i === all.length - 1)) {
      onProgress(i + 1, all.length)
      await new Promise((ok) => setTimeout(ok, 0))   // keep the screen responsive
    }
  }
  res.ms = Math.round(performance.now() - t0)
  return res
}
