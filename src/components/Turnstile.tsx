// The bot check (Cloudflare Turnstile) on sign-up, sign-in and password reset.
// It is the one thing the app loads from another server, and only on those three screens.
import { useEffect, useRef, useState } from 'react'
import { WEB_ORIGIN } from '../lib/platform'

/** The public site key. Set VITE_TURNSTILE_SITE_KEY for your own instance; without a key there is no bot check.
 *  The key below belongs to app.ubt.mobi and works only there (and in its Android app). */
export const TURNSTILE_SITE_KEY: string =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || (WEB_ORIGIN === 'https://app.ubt.mobi' ? '0x4AAAAAAGu8VopcsSJRLILP' : '')
export const botCheckOn = !!TURNSTILE_SITE_KEY

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  remove: (id: string) => void
}
declare global { interface Window { turnstile?: TurnstileApi } }

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let loading: Promise<void> | null = null
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script')
      s.src = SRC
      s.async = true
      s.onload = () => resolve()
      s.onerror = () => { loading = null; s.remove(); reject(new Error('bot check script blocked')) }
      document.head.append(s)
    })
  }
  return loading
}

export interface BotCheck {
  /** the widget, to place in the form (renders nothing without a site key) */
  widget: React.ReactNode
  /** the token for the next request: waits a few seconds for the check to finish; undefined without a key or if it could not run */
  token: () => Promise<string | undefined>
  /** a token works once: call this after every request that used it */
  renew: () => void
}

/** One bot check for one form. */
export function useBotCheck(): BotCheck {
  const box = useRef<HTMLDivElement>(null)
  const tok = useRef<string | null>(null)
  const failedRef = useRef(false)
  const [failed, setFailed] = useState(false)
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (!botCheckOn) return
    let id: string | undefined
    let gone = false
    tok.current = null
    failedRef.current = false
    setFailed(false)
    const fail = () => { tok.current = null; failedRef.current = true; setFailed(true) }
    loadScript().then(() => {
      if (gone || !box.current || !window.turnstile) return
      id = window.turnstile.render(box.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: 'auto',
        size: 'flexible',
        callback: (t: string) => { tok.current = t },
        'expired-callback': () => { tok.current = null; setRound((r) => r + 1) },
        'error-callback': fail,
      })
    }).catch(fail)
    return () => {
      gone = true
      if (id && window.turnstile) { try { window.turnstile.remove(id) } catch { /* already gone */ } }
    }
  }, [round])

  async function token(): Promise<string | undefined> {
    if (!botCheckOn) return undefined
    for (let i = 0; i < 50 && !tok.current && !failedRef.current; i++) await new Promise((r) => setTimeout(r, 200))   // up to 10 s
    return tok.current ?? undefined
  }

  const widget = !botCheckOn ? null : (
    <div>
      <div ref={box} key={round} style={{ minHeight: failed ? 0 : 65 }} />
      {failed && <p className="login-note" style={{ margin: 0 }} role="status">The check against automated access could not run. If signing in fails, switch off content blockers for this page and reload.</p>}
    </div>
  )
  return { widget, token, renew: () => setRound((r) => r + 1) }
}
