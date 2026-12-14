// Creating an account: address, password, bot check. The consent to processing health data is asked for
// after the address is confirmed, on the first sign-in (screens/Consent.tsx).
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { configError, signUp } from '../data/backend'
import { useBotCheck } from '../components/Turnstile'
import { IMPRINT_URL, PRIVACY_URL } from '../legal/notice'
import { isNativeApp } from '../lib/platform'

/** Impressum and privacy notice, under the sign-in and the sign-up form */
export function LegalLinks() {
  const ext = { target: isNativeApp ? undefined : '_blank', rel: 'noopener noreferrer' } as const
  return (
    <p className="login-note" style={{ marginTop: 12 }}>
      <a href={PRIVACY_URL} {...ext}>Privacy notice</a>{'  ·  '}<a href={IMPRINT_URL} {...ext}>Impressum</a>
    </p>
  )
}

export function SignUp() {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState<string | null>(configError)
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const bot = useBotCheck()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (pw.length < 10) { setError('Use at least 10 characters for the password.'); return }
    if (pw !== pw2) { setError('The two passwords differ.'); return }
    setBusy(true)
    const err = await signUp(email.trim(), pw, await bot.token())
    bot.renew()   // a token works once
    setBusy(false)
    if (err) { setError(err); return }
    setError(null)
    setSentTo(email.trim())
  }

  return (
    <div className="login">
      <div className="login-mark" aria-hidden="true"><span /><span /><span /></div>
      <h1 className="login-title">Create your account</h1>
      {sentTo ? (
        <>
          <p className="login-note" style={{ marginTop: 0 }} role="status">
            Almost done. A confirmation link is on its way to {sentTo}. Open it, then sign in with your address and password.
          </p>
          <p className="login-note">Nothing arrives within a few minutes? Check the spam folder. If this address already has an account, no new email is sent: sign in, or use “Forgot password?”.</p>
          <Link className="btn login-btn" style={{ marginTop: 16, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }} to="/">Go to sign in</Link>
        </>
      ) : (
        <>
          <p className="login-note" style={{ marginTop: 0, marginBottom: 16 }}>Free to use. You need an email address and a password; nothing else is asked.</p>
          <form onSubmit={submit} className="login-form">
            <label>Email<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label>Password (at least 10 characters)<input type="password" autoComplete="new-password" required minLength={10} value={pw} onChange={(e) => setPw(e.target.value)} /></label>
            <label>Repeat the password<input type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
            {bot.widget}
            {error && <p className="login-err" role="alert">{error}</p>}
            <button type="submit" className="btn login-btn" disabled={busy || !!configError}>{busy ? 'Creating…' : 'Create account'}</button>
          </form>
          <p className="login-note">Before you enter any data, the app shows what is stored and asks for your consent.</p>
          <p className="login-note" style={{ marginTop: 12 }}>Already have an account? <Link to="/">Sign in</Link></p>
        </>
      )}
      <LegalLinks />
    </div>
  )
}
