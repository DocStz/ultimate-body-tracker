// Settings → Account: change the sign-in address, delete the account.
import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { requestEmailChange } from '../data/backend'
import { deleteAccountEverywhere } from '../data/account'
import { downloadBackup } from '../lib/download'
import { today } from '../lib/dates'
import { toast } from '../components/Sheet'

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** A new sign-in address. Nothing changes until the confirmation link is opened. */
export function ChangeEmail({ onClose }: { onClose: () => void }) {
  const { session } = useAuth()
  const current = session?.user.email ?? ''
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next = email.trim()
    if (same(next, current)) { setError('That is your current address.'); return }
    setBusy(true)
    const err = await requestEmailChange(next)
    setBusy(false)
    if (err) { setError(err); return }
    setError(null)
    setSentTo(next)
  }

  return (
    <div className="login">
      <div className="login-mark" aria-hidden="true"><span /><span /><span /></div>
      <h1 className="login-title">Change email</h1>
      {sentTo ? (
        <>
          <p className="login-note" style={{ marginTop: 0 }} role="status">
            Two emails are on their way: one to {sentTo} and one to {current}. Open the link in BOTH. Your address changes only after the second link was opened; until then you sign in with {current}.
          </p>
          <p className="login-note">Only one email? If both addresses reach the same inbox, your mail program may show the two as one conversation. Otherwise check the spam folder, and that the new address is spelled correctly.</p>
          <button type="button" className="btn login-btn" style={{ marginTop: 16 }} onClick={onClose}>Back to Settings</button>
        </>
      ) : (
        <>
          <p className="login-note" style={{ marginTop: 0, marginBottom: 16 }}>Currently {current}. Your data stays as it is; only the address you sign in with changes.</p>
          <form onSubmit={submit} className="login-form">
            <label>New email address<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            {error && <p className="login-err" role="alert">{error}</p>}
            <button type="submit" className="btn login-btn" disabled={busy}>{busy ? 'Sending…' : 'Send confirmation link'}</button>
            <button type="button" className="btn ghost login-btn" onClick={onClose}>Cancel</button>
          </form>
        </>
      )}
    </div>
  )
}

/** Deletes the account and everything in it, on the server and on this device. */
export function DeleteAccount({ onClose }: { onClose: () => void }) {
  const { session, db } = useAuth()
  const current = session?.user.email ?? ''
  const uid = session?.user.id
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const ready = !!uid && !!current && same(typed, current)

  async function exportFirst() {
    if (!db) return
    try {
      const n = await downloadBackup(db, current, `ubt-export-${today()}.json`)
      toast(`Exported ${n} records.`)
    } catch (e) {
      setError(`The export failed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready || !uid) return
    if (!navigator.onLine) { setError('You are offline. Deleting the account needs a connection. Nothing was deleted.'); return }
    setBusy(true)
    setError(null)
    try {
      await deleteAccountEverywhere(uid, typed.trim())   // restarts the app at the sign-in screen
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <div className="login-mark" aria-hidden="true"><span /><span /><span /></div>
      <h1 className="login-title">Delete account</h1>
      <p className="login-note" style={{ marginTop: 0 }}>
        This deletes the account {current} and everything you entered: on the server at once, on this device at once, and from the backups within 90 days. It cannot be undone, and nobody can restore it for you.
      </p>
      <p className="login-note">Other devices where you are signed in keep their local copy until you sign out there or remove the app.</p>
      <div style={{ margin: '16px 0' }}>
        <button type="button" className="btn ghost login-btn" onClick={exportFirst} disabled={busy}>Export my data first</button>
      </div>
      <form onSubmit={submit} className="login-form">
        <label>Type your email address to confirm<input type="email" autoComplete="off" required value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
        {error && <p className="login-err" role="alert">{error}</p>}
        <button type="submit" className="btn danger login-btn" disabled={!ready || busy}>{busy ? 'Deleting…' : 'Delete account and all data'}</button>
        <button type="button" className="btn ghost login-btn" onClick={onClose} disabled={busy}>Cancel</button>
      </form>
    </div>
  )
}
