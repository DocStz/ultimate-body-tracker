// Random IDs for new records, and deterministic IDs for records that must
// exist only once per user (e.g. one day_log record per date), so that two
// offline devices never create duplicates of the same day.

export function randomId(): string {
  return crypto.randomUUID()
}

const NAMESPACE = '6f1c2b8e-3a4d-5e6f-8a9b-0c1d2e3f4a5b'

function uuidToBytes(uuid: string): Uint8Array {
  const hex = uuid.replace(/-/g, '')
  const out = new Uint8Array(16)
  for (let i = 0; i < 16; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

function bytesToUuid(b: Uint8Array): string {
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`
}

// UUID version 5 (SHA-1, name-based)
export async function stableId(name: string): Promise<string> {
  const ns = uuidToBytes(NAMESPACE)
  const nameBytes = new TextEncoder().encode(name)
  const data = new Uint8Array(ns.length + nameBytes.length)
  data.set(ns)
  data.set(nameBytes, ns.length)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', data))
  const b = hash.slice(0, 16)
  b[6] = (b[6] & 0x0f) | 0x50
  b[8] = (b[8] & 0x3f) | 0x80
  return bytesToUuid(b)
}
