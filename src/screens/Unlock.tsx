import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { signOutAndLock } from '../crypto/session'
import { unlockDevice } from '../crypto/keyStore'
import { WrongSecret, recoveryLooksValid } from '../crypto/e2ee'
import { syncNow } from '../data/sync'

/** Shown instead of the app when encryption is set up for the account but this device holds no key. */
export function Unlock() {
  const { db, session } = useAuth()
  const [useRec, setUseRec] = useState(false)
  const [secret, setSecret] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!db || !session) return
    if (useRec && !recoveryLooksValid(secret)) { setError('A recovery key has 6 groups of 4 characters.'); return }
    setBusy(true); setError(null)
    try {
      await unlockDevice(db, session.user.id, useRec ? { recovery: secret } : { passphrase: secret })
      if (useRec) sessionStorage.setItem('ubt.recoveryUsed', '1')
      syncNow()
    } catch (err) {
      setError(err instanceof WrongSecret ? err.message : `Unlock failed: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <div className="login-mark" aria-hidden="true"><span /><span /><span /></div>
      <h1 className="login-title">Unlock your data</h1>
      <p className="login-note" style={{ marginTop: 0, marginBottom: 16 }}>
        {session?.user.email}. This device asks once; afterwards it stays unlocked until you lock it or sign out.
      </p>
      <form onSubmit={submit} className="login-form">
        {useRec ? (
          <label>Recovery key
            <input type="text" className="mono-in" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" required value={secret} onChange={(e) => setSecret(e.target.value)} />
          </label>
        ) : (
          <label>Passphrase
            <input type="password" autoComplete="current-password" required value={secret} onChange={(e) => setSecret(e.target.value)} />
          </label>
        )}
        {error && <p className="login-err" role="alert">{error}</p>}
        <button type="submit" className="btn login-btn" disabled={busy}>{busy ? 'Unlocking… (a few seconds)' : 'Unlock'}</button>
        <button type="button" className="btn ghost login-btn" onClick={() => { setUseRec(!useRec); setSecret(''); setError(null) }}>
          {useRec ? 'Use passphrase' : 'Use recovery key'}
        </button>
        <button type="button" className="btn ghost login-btn" onClick={() => session && signOutAndLock(session.user.id)}>Sign out</button>
      </form>
    </div>
  )
}
