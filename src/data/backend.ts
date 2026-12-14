// The ONLY module that talks to Supabase.
// In version 2 (own Hono back end), only this file gets replaced.
import { createClient, type Session } from '@supabase/supabase-js'
import { dateOf, type RecordType, type TrackedRecord } from './types'
import { isSealed, type SealedPayload } from '../crypto/e2ee'
import { WEB_ORIGIN } from '../lib/platform'

// Invitation, password-reset and email-change links arrive with "type=invite", "type=recovery" or "type=email_change" in the address.
// Read it before the Supabase client consumes and clears the address.
export const initialLinkType: string | null = (() => {
  try {
    const m = (window.location.hash + '&' + window.location.search).match(/[#&?]type=(invite|recovery|email_change)/)
    return m ? m[1] : null
  } catch {
    return null
  }
})()

/** What the server says after a link from an email was opened and no sign-in follows from it: for example that the
 *  first of the two confirmations of an email change was received, or that a link has expired. Read at start,
 *  like the link type above. */
export const initialLinkMessage: { text: string; error: boolean } | null = (() => {
  try {
    const h = new URLSearchParams(window.location.hash.replace(/^#/, '')), q = new URLSearchParams(window.location.search)
    const err = h.get('error_description') ?? q.get('error_description')
    const msg = h.get('message') ?? q.get('message')
    if (err) return { text: /invalid or has expired/i.test(err) ? 'This link is no longer valid: it was already used or has expired. Request a new one.' : err, error: true }
    if (!msg) return null
    if (/confirm link sent to the other email/i.test(msg)) return { text: 'First confirmation received. Now open the link in the email sent to your other address. Your address changes only after both links were opened; until then you sign in with the old address.', error: false }
    return { text: msg, error: false }
  } catch {
    return null
  }
})()

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const configError =
  !url || !key
    ? 'Configuration missing: VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY is not set. See .env.example.'
    : null

const supabase = configError
  ? null
  : createClient(url!, key!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })

function client() {
  if (!supabase) throw new Error(configError ?? 'Supabase not configured')
  return supabase
}

// ---------- Authentication ----------
export async function getSession(): Promise<Session | null> {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data.session
}

export function onAuthChange(cb: (session: Session | null, event?: string) => void): () => void {
  if (!supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((event, session) => cb(session, event))
  return () => data.subscription.unsubscribe()
}

/** set a new password for the signed-in user (after an invitation or a reset link) */
export async function updatePassword(password: string): Promise<string | null> {
  const { error } = await client().auth.updateUser({ password })
  if (!error) return null
  return /session missing|session_not_found|jwt expired|invalid jwt/i.test(error.message) ? 'Your sign-in on this device is no longer valid. Reload the app, sign in again and repeat.' : error.message
}

/** send a password-reset link; the link leads back to this app */
export async function requestPasswordReset(email: string, captchaToken?: string): Promise<string | null> {
  const { error } = await client().auth.resetPasswordForEmail(email, { redirectTo: WEB_ORIGIN, captchaToken })
  return error ? authMessage(error.message) : null
}

/** what the sign-in, sign-up and reset requests have in common when they fail */
function authMessage(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('captcha')) return 'The check against automated access failed. Reload the page and try again.'
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) return 'Too many attempts in a short time. Wait a few minutes and try again.'
  if (m.includes('fetch') || m.includes('network')) return 'No connection to the server. Check your internet connection.'
  return message
}

export async function signIn(email: string, password: string, captchaToken?: string): Promise<string | null> {
  const { error } = await client().auth.signInWithPassword({ email, password, options: { captchaToken } })
  if (!error) return null
  const m = error.message.toLowerCase()
  if (m.includes('invalid login')) return 'Email or password is incorrect.'
  if (m.includes('email not confirmed')) return 'This address is not confirmed yet. Open the link in the email you received when you signed up.'
  return authMessage(error.message)
}

/** Create an account. With email confirmation on (the normal case) nothing is signed in yet: the person opens
 *  the link in the confirmation email first. Returns an error text, or null when the request went through. */
export async function signUp(email: string, password: string, captchaToken?: string): Promise<string | null> {
  const { error } = await client().auth.signUp({ email, password, options: { captchaToken, emailRedirectTo: WEB_ORIGIN } })
  if (!error) return null
  const m = error.message.toLowerCase()
  if (m.includes('signups not allowed') || m.includes('signup is disabled') || m.includes('signups are disabled')) return 'Sign-up is not open at the moment.'
  if (m.includes('already registered') || m.includes('already exists')) return 'This address already has an account. Sign in, or use “Forgot password?”.'
  if (m.includes('password')) return error.message
  return authMessage(error.message)
}

export async function signOut(): Promise<void> {
  await client().auth.signOut()
}

/** Forget the sign-in on this device without asking the server (used after the account was deleted). */
export async function signOutLocal(): Promise<void> {
  try { await client().auth.signOut({ scope: 'local' }) } catch { /* nothing to forget */ }
}

const offline = (m: string) => /fetch|network/i.test(m)
/** the sign-in this window holds is gone, for example after an email change was confirmed in another window */
const STALE_SIGN_IN = 'Your sign-in on this device is no longer valid. Reload the app, sign in again and repeat.'

/** Ask for a new sign-in address. Supabase sends a confirmation link; the address changes when it is opened. */
export async function requestEmailChange(email: string): Promise<string | null> {
  const { error } = await client().auth.updateUser({ email }, { emailRedirectTo: WEB_ORIGIN })
  if (!error) return null
  const m = error.message
  if (/session missing|session_not_found|jwt expired|invalid jwt/i.test(m)) return STALE_SIGN_IN
  if (/already.*registered|already.*exists|email_exists/i.test(m)) return 'This address already has an account.'
  if (/rate limit|too many|security purposes/i.test(m)) return 'Too many emails in a short time. Wait a few minutes and try again.'
  if (offline(m)) return 'No connection to the server. Check your internet connection.'
  return m
}

/** Deletes this account and all its records on the server. The database function checks that the typed
 *  address is the account's own, so nothing but a deliberate request can end here. */
export async function deleteAccountOnServer(confirmEmail: string): Promise<void> {
  const { error } = await client().rpc('delete_own_account', { confirm_email: confirmEmail })
  if (!error) return
  const m = error.message
  if (/does not match/i.test(m)) throw new Error('The address does not match this account. Nothing was deleted.')
  if (/function .*delete_own_account|could not find the function/i.test(m)) throw new Error('This server cannot delete accounts yet (the database function delete_own_account is missing). Nothing was deleted.')
  if (offline(m)) throw new Error('No connection to the server. Nothing was deleted.')
  throw new Error(`The account could not be deleted: ${m}`)
}

// ---------- Sync ----------
const PAGE = 1000

/** A row exactly as the server stores it. For encrypted accounts: id = keyed ID, type = 'enc', payload = ciphertext. */
export interface ServerRow {
  id: string
  type: RecordType | 'enc'
  payload: Record<string, unknown> | SealedPayload
  schema_version: number
  client_updated_at: string
  deleted: boolean
}
/** the same row as the server returns it, with its own timestamp */
type RecordRow = ServerRow & { server_updated_at: string }

/** A pulled row in local shape: a readable record, or (type 'enc') a sealed one whose payload is ciphertext. */
export type PulledRow = Omit<TrackedRecord, 'type' | 'payload'> & { type: RecordType | 'enc'; payload: Record<string, unknown> | SealedPayload }

/** A pulled row that is readable, as a local record; null for a sealed row. */
export const asPlain = (r: PulledRow): TrackedRecord | null => (r.type === 'enc' || isSealed(r.payload) ? null : (r as TrackedRecord))

const fromRow = (row: RecordRow): PulledRow => ({
  id: row.id, type: row.type, payload: row.payload, schemaVersion: row.schema_version,
  clientUpdatedAt: new Date(row.client_updated_at).toISOString(), serverUpdatedAt: row.server_updated_at, deleted: row.deleted, dirty: 0,
  date: isSealed(row.payload) ? undefined : dateOf(row.payload),
})

/** Upload rows. The server ignores edits older than what it already has. */
export async function pushRows(rows: ServerRow[]): Promise<void> {
  if (rows.length === 0) return
  const { error } = await client().from('records').upsert(rows, { onConflict: 'id' })
  if (error) {
    // 42501 = row-level security: the request did not arrive as this signed-in user (sign-in expired or lost)
    if (error.code === '42501' || /row-level security/i.test(error.message)) {
      throw new Error('Upload refused: the server no longer recognised your sign-in. Reload the app (sign in again if asked) and repeat. No data was lost.')
    }
    if (/record limit reached/i.test(error.message)) {
      throw new Error('Upload refused: this account has reached its limit of 200,000 records. Your entries stay on this device. Write to info@ubt.mobi.')
    }
    throw new Error(`Upload failed: ${error.message}`)
  }
}

/** Makes sure the sign-in is valid for the next minutes; renews it if it expires soon. Used before long runs. */
export async function ensureFreshSession(): Promise<void> {
  const { data } = await client().auth.getSession()
  const s = data.session
  if (!s) throw new Error('You are signed out. Sign in again and repeat.')
  const left = (s.expires_at ?? 0) * 1000 - Date.now()
  if (left < 10 * 60 * 1000) {
    const r = await client().auth.refreshSession()
    if (r.error || !r.data.session) throw new Error('Your sign-in could not be renewed. Reload the app, sign in again and repeat.')
  }
}

export const plainRow = (r: TrackedRecord): ServerRow => ({
  id: r.id,
  type: r.type,
  payload: r.payload,
  schema_version: r.schemaVersion,
  client_updated_at: r.clientUpdatedAt,
  deleted: r.deleted,
})

/** One record straight from the server, with its timestamps (null if missing or offline). */
export async function fetchRecord(id: string): Promise<PulledRow | null> {
  try {
    const { data, error } = await client().from('records').select('id, type, payload, schema_version, client_updated_at, server_updated_at, deleted').eq('id', id).maybeSingle()
    if (error || !data) return null
    return fromRow(data as RecordRow)
  } catch {
    return null
  }
}

/** Rows of this account on the server: encrypted, and readable (everything except encrypted rows and the key envelope). */
export async function countServerRows(): Promise<{ encrypted: number; readable: number }> {
  const enc = await client().from('records').select('id', { count: 'exact', head: true }).eq('type', 'enc')
  if (enc.error) throw new Error(`Count failed: ${enc.error.message}`)
  const plain = await client().from('records').select('id', { count: 'exact', head: true }).not('type', 'in', '(enc,key_envelope)')
  if (plain.error) throw new Error(`Count failed: ${plain.error.message}`)
  return { encrypted: enc.count ?? 0, readable: plain.count ?? 0 }
}

/** Deletes this account's readable rows on the server. The database function refuses if there are
 *  fewer encrypted rows than readable ones, so it can never remove data that has no encrypted copy. */
export async function purgeReadableRows(): Promise<number> {
  const { data, error } = await client().rpc('purge_plain_records')
  if (error) {
    if (/function .*purge_plain_records|could not find the function/i.test(error.message)) throw new Error('The database function purge_plain_records is missing. Run the SQL from the package notes in Supabase first.')
    throw new Error(`Removing readable rows failed: ${error.message}`)
  }
  return (data as number) ?? 0
}

/** Download everything the server stored at or after `since` (ISO time), oldest first. */
export async function pullRecords(since: string | null): Promise<PulledRow[]> {
  const out: PulledRow[] = []
  for (let from = 0; ; from += PAGE) {
    let q = client()
      .from('records')
      .select('id, type, payload, schema_version, client_updated_at, server_updated_at, deleted')
      .order('server_updated_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (since) q = q.gte('server_updated_at', since)
    const { data, error } = await q
    if (error) throw new Error(`Download failed: ${error.message}`)
    const rows = (data ?? []) as RecordRow[]
    for (const row of rows) out.push(fromRow(row))
    if (rows.length < PAGE) break
  }
  return out
}

/** Read one record straight from the server (null if it does not exist or the device is offline). */
export async function fetchRecordPayload(id: string): Promise<Record<string, unknown> | null> {
  try {
    const { data, error } = await client().from('records').select('payload, deleted').eq('id', id).maybeSingle()
    if (error || !data || data.deleted) return null
    return data.payload as Record<string, unknown>
  } catch {
    return null
  }
}

// ---------- Android app download (private storage bucket) ----------
const APK_BUCKET = 'android', APK_OBJECT = 'ubt-latest.apk', APK_META = 'latest.json'
export interface AndroidRelease { versionCode: number; versionName: string; built: string; commit?: string }

/** Info about the newest APK in the bucket, or null if there is none yet (or offline). */
export async function latestAndroidRelease(): Promise<AndroidRelease | null> {
  try {
    const { data, error } = await client().storage.from(APK_BUCKET).download(APK_META)
    if (error || !data) return null
    return JSON.parse(await data.text()) as AndroidRelease
  } catch {
    return null
  }
}

/** A download link for the newest APK, valid for 10 minutes and only for signed-in users. */
export async function androidDownloadUrl(fileName: string): Promise<string> {
  const { data, error } = await client().storage.from(APK_BUCKET).createSignedUrl(APK_OBJECT, 600, { download: fileName })
  if (error || !data) throw new Error(`No download available: ${error?.message ?? 'unknown error'}`)
  return data.signedUrl
}
