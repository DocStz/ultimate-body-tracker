// End-to-end encryption: the primitives. Nothing in here touches the database or the network.
//
// Key hierarchy
//   master (32 random bytes, the "data key")
//     ├─ HKDF "ubt-enc-v1" → AES-GCM-256 key   encrypts record contents
//     └─ HKDF "ubt-id-v1"  → HMAC-SHA-256 key  computes record IDs the server cannot link to dates or types
//   passphrase  ─ Argon2id (64 MiB, 3 passes) → key that locks the master   ("pass" slot of the envelope)
//   recovery key (120 random bits)  ─ HKDF   → key that locks the master   ("rec" slot of the envelope)
//
// The envelope (salt, parameters, the two locked copies of the master) is not secret; it syncs as a
// plain record so every device can unlock with the passphrase. Without passphrase or recovery key it is useless.
import { argon2id } from 'hash-wasm'

const te = new TextEncoder()
const td = new TextDecoder()

// ---------- encoding ----------
function b64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
function unb64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n))

// ---------- envelope ----------
interface KdfParams { alg: 'argon2id'; m: number; t: number; p: number; salt: string }
interface Sealed { iv: string; ct: string }
export interface Envelope {
  v: 1
  kdf: KdfParams
  pass: Sealed       // master, locked by the passphrase key
  rec: Sealed        // master, locked by the recovery key
  created: string
  changed?: string   // last passphrase change
  server?: 'encrypted'   // set once the data on the server has been encrypted
  encryptedAt?: string
}

const KDF_DEFAULT = { alg: 'argon2id' as const, m: 65536, t: 3, p: 1 }  // m in KiB = 64 MiB

/** Passphrase → AES key that locks the master. Takes 1–3 s on purpose. */
async function passKey(passphrase: string, kdf: KdfParams): Promise<CryptoKey> {
  const raw = await argon2id({
    password: passphrase.normalize('NFKC'),
    salt: unb64(kdf.salt),
    memorySize: kdf.m, iterations: kdf.t, parallelism: kdf.p,
    hashLength: 32, outputType: 'binary',
  })
  return crypto.subtle.importKey('raw', new Uint8Array(raw), 'AES-GCM', false, ['encrypt', 'decrypt'])
}

/** Recovery key (already high-entropy) → AES key that locks the master. */
async function recKey(recovery: string, salt: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', te.encode(normRecovery(recovery)), 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: unb64(salt), info: te.encode('ubt-recovery-v1') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

async function lock(key: CryptoKey, master: Uint8Array<ArrayBuffer>, aad: string): Promise<Sealed> {
  const iv = rand(12)
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(aad) }, key, master))
  return { iv: b64(iv), ct: b64(ct) }
}
async function unlockSlot(key: CryptoKey, s: Sealed, aad: string): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.iv), additionalData: te.encode(aad) }, key, unb64(s.ct)))
}
const aadOf = (userId: string, slot: 'pass' | 'rec') => `ubt-key-v1:${userId}:${slot}`

// ---------- recovery key: 6 groups of 4 characters, Crockford base32 (no I, L, O, U) = 120 bits ----------
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
function newRecoveryKey(): string {
  const b = rand(15)
  let bits = 0, val = 0, out = ''
  for (const x of b) { val = (val << 8) | x; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5 } }
  return out.match(/.{4}/g)!.join('-')
}
/** tolerant input: lower case, spaces, O→0, I/L→1 */
function normRecovery(s: string): string {
  const c = s.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  return c.match(/.{1,4}/g)?.join('-') ?? ''
}
export const recoveryLooksValid = (s: string) => /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){5}$/.test(normRecovery(s))

// ---------- working keys ----------
export interface WorkingKeys { enc: CryptoKey; idk: CryptoKey }

async function deriveWorking(master: Uint8Array<ArrayBuffer>): Promise<WorkingKeys> {
  const base = await crypto.subtle.importKey('raw', master, 'HKDF', false, ['deriveKey'])
  const salt = new Uint8Array(32)
  const enc = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode('ubt-enc-v1') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  const idk = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode('ubt-id-v1') },
    base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign'])
  return { enc, idk }
}

/** First setup: new master, envelope with both slots, the recovery key to show once, and the working keys. */
export async function createEnvelope(userId: string, passphrase: string) {
  const master = rand(32)
  const kdf: KdfParams = { ...KDF_DEFAULT, salt: b64(rand(16)) }
  const recovery = newRecoveryKey()
  const env: Envelope = {
    v: 1, kdf,
    pass: await lock(await passKey(passphrase, kdf), master, aadOf(userId, 'pass')),
    rec: await lock(await recKey(recovery, kdf.salt), master, aadOf(userId, 'rec')),
    created: new Date().toISOString(),
  }
  const keys = await deriveWorking(master)
  master.fill(0)
  return { env, recovery, keys }
}

/** Wrong passphrase or recovery key → throws WrongSecret. */
export class WrongSecret extends Error {}

async function openMaster(userId: string, env: Envelope, secret: { passphrase?: string; recovery?: string }) {
  try {
    if (secret.recovery != null) return await unlockSlot(await recKey(secret.recovery, env.kdf.salt), env.rec, aadOf(userId, 'rec'))
    return await unlockSlot(await passKey(secret.passphrase ?? '', env.kdf), env.pass, aadOf(userId, 'pass'))
  } catch {
    throw new WrongSecret(secret.recovery != null ? 'This recovery key does not fit.' : 'Wrong passphrase.')
  }
}

export async function unlockEnvelope(userId: string, env: Envelope, secret: { passphrase?: string; recovery?: string }): Promise<WorkingKeys> {
  const master = await openMaster(userId, env, secret)
  const keys = await deriveWorking(master)
  master.fill(0)
  return keys
}

/** New passphrase; the master, the recovery key and all data stay the same. Needs the old passphrase or the recovery key. */
export async function rekeyEnvelope(userId: string, env: Envelope, secret: { passphrase?: string; recovery?: string }, newPassphrase: string): Promise<Envelope> {
  const master = await openMaster(userId, env, secret)
  const kdf: KdfParams = { ...KDF_DEFAULT, salt: env.kdf.salt }   // same salt: the recovery slot stays valid
  const pass = await lock(await passKey(newPassphrase, kdf), master, aadOf(userId, 'pass'))
  master.fill(0)
  return { ...env, kdf, pass, changed: new Date().toISOString() }
}

// ---------- records ----------
/** Server-side record ID: HMAC of the local ID, shaped as a UUID (version 8). Same input → same ID on every device. */
export async function keyedId(idk: CryptoKey, localId: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', idk, te.encode(`rid:${localId}`))).slice(0, 16)
  h[6] = (h[6] & 0x0f) | 0x80
  h[8] = (h[8] & 0x3f) | 0x80
  const x = Array.from(h, (v) => v.toString(16).padStart(2, '0')).join('')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`
}

export interface SealedPayload { v: 1; iv: string; ct: string }
interface PlainBody { i: string; t: string; s: number; p: Record<string, unknown> }

/** Encrypts the local ID, type, schema version and payload. The server row ID is bound in (AAD),
 *  so a ciphertext copied into another row fails to decrypt. */
export async function sealBody(enc: CryptoKey, rowId: string, body: PlainBody): Promise<SealedPayload> {
  const iv = rand(12)
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(`ubt-rec-v1:${rowId}`) }, enc, te.encode(JSON.stringify(body))))
  return { v: 1, iv: b64(iv), ct: b64(ct) }
}

export async function openBody(enc: CryptoKey, rowId: string, s: SealedPayload): Promise<PlainBody> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.iv), additionalData: te.encode(`ubt-rec-v1:${rowId}`) }, enc, unb64(s.ct))
  return JSON.parse(td.decode(pt))
}

export const isSealed = (p: unknown): p is SealedPayload =>
  !!p && typeof p === 'object' && (p as SealedPayload).v === 1 && typeof (p as SealedPayload).iv === 'string' && typeof (p as SealedPayload).ct === 'string'

/** Passphrase rule: at least 5 words or at least 20 characters. */
export function passphraseProblem(p: string): string | null {
  const words = p.trim().split(/\s+/).filter(Boolean).length
  if (words >= 5 || p.length >= 20) return null
  return 'Use at least 5 words or 20 characters.'
}
