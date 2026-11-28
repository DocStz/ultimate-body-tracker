import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { updatePassword } from '../data/backend'
import { toast } from '../components/Sheet'

/** shown after an invitation or password-reset link: the account exists, it only needs a password */
export function SetPassword({ onCancel }: { onCancel?: () => void }) {
  const { session, passwordSet } = useAuth()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (pw.length < 10) { setError('Use at least 10 characters.'); return }
    if (pw !== pw2) { setError('The two passwords differ.'); return }
    setBusy(true)
    const err = await updatePassword(pw)
    setBusy(false)
    if (err) { setError(err); return }
    toast('Password saved.')
    passwordSet()
    onCancel?.()
  }
  return (
    <div className="login">
      <div className="login-mark" aria-hidden="true"><span /><span /><span /></div>
      <h1 className="login-title">Set your password</h1>
      <p className="login-note" style={{ marginTop: 0, marginBottom: 16 }}>For {session?.user.email}. You will use it to sign in on every device.</p>
      <form onSubmit={submit} className="login-form">
        <label>New password<input type="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <label>Repeat the password<input type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
        {error && <p className="login-err" role="alert">{error}</p>}
        <button type="submit" className="btn login-btn" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
        {onCancel && <button type="button" className="btn ghost login-btn" onClick={onCancel}>Cancel</button>}
      </form>
    </div>
  )
}
