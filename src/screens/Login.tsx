import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { configError, initialLinkMessage, requestPasswordReset, signIn } from '../data/backend'
import { takeDeletedFlag } from '../data/account'
import { useBotCheck } from '../components/Turnstile'
import { LegalLinks } from './SignUp'

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(configError)
  const [busy, setBusy] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [sent, setSent] = useState(false)
  const [deleted] = useState(takeDeletedFlag)
  const bot = useBotCheck()

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const token = await bot.token()
    if (forgot) {
      const err = await requestPasswordReset(email.trim(), token)
      if (err) setError(err); else { setSent(true); setError(null) }
    } else setError(await signIn(email.trim(), password, token))
    bot.renew()   // a token works once
    setBusy(false)
  }

  return (
    <div className="login">
      <div className="login-mark" aria-hidden="true">
        <span /><span /><span />
      </div>
      <h1 className="login-title">Ultimate Body Tracker</h1>
      {initialLinkMessage && <p className={initialLinkMessage.error ? 'login-err' : 'login-note'} style={{ marginTop: 0, marginBottom: 16 }} role="status">{initialLinkMessage.text}</p>}
      {deleted && <p className="login-note" style={{ marginTop: 0, marginBottom: 16 }} role="status">Your account and all its data were deleted.</p>}
      <form onSubmit={submit} className="login-form">
        <label>
          Email
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {!forgot && (
          <label>
            Password
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {bot.widget}
        {error && <p className="login-err" role="alert">{error}</p>}
        {sent && <p className="login-note" style={{ margin: 0 }} role="status">If this address has an account, a link to set a new password is on its way. Check your inbox and spam folder.</p>}
        <button type="submit" className="btn login-btn" disabled={busy || !!configError}>
          {busy ? (forgot ? 'Sending…' : 'Signing in…') : forgot ? 'Send reset link' : 'Sign in'}
        </button>
        <button type="button" className="btn ghost login-btn" onClick={() => { setForgot(!forgot); setSent(false); setError(null) }}>
          {forgot ? 'Back to sign in' : 'Forgot password?'}
        </button>
      </form>
      <p className="login-note">New here? <Link to="/signup">Create a free account</Link></p>
      <LegalLinks />
    </div>
  )
}
