import { useState } from 'react'
import { IMPRINT_URL, NOTE, NOTE_VERSION, PRIVACY_URL } from '../legal/notice'
import { useConsentWriter, type Consent as ConsentT } from '../data/consentStore'
import { syncNow } from '../data/sync'
import { signOut } from '../data/backend'
import { Chip } from '../components/ui'
import { DeleteAccount } from './Account'
import { isNativeApp } from '../lib/platform'

const md = (t: string) => t.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : <span key={i}>{p}</span>))
const ext = { target: isNativeApp ? undefined : '_blank', rel: 'noopener noreferrer' } as const

/** The short notice with its two boxes. As a gate (before the account can be used) or read-only (from Settings). */
export function Consent({ given, onClose }: { given?: ConsentT | null; onClose?: () => void }) {
  const [lang, setLang] = useState<'de' | 'en'>(given?.lang === 'en' || (!given && !navigator.language.toLowerCase().startsWith('de')) ? 'en' : 'de')
  const [ok, setOk] = useState(false)
  const [age, setAge] = useState(false)
  const [busy, setBusy] = useState(false)
  const [declined, setDeclined] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const save = useConsentWriter()
  const N = NOTE[lang]
  const readOnly = !!onClose
  if (deleting) return <DeleteAccount onClose={() => setDeleting(false)} />
  return (
    <div className="note-page">
      <div className="login-mark" aria-hidden="true"><span /><span /><span /></div>
      <div className="chips" role="group" aria-label="Language" style={{ marginBottom: 12 }}>
        {(['de', 'en'] as const).map((l) => <Chip key={l} on={lang === l} onClick={() => setLang(l)}>{NOTE[l].lang}</Chip>)}
      </div>
      <h1 className="login-title" style={{ marginBottom: 10 }}>Ultimate Body Tracker: {N.title}</h1>
      <p>{N.intro}</p>
      {N.sections.map(([h, items]) => (
        <section key={h}>
          <h2>{h}</h2>
          {items.length > 1 ? <ul>{items.map((t) => <li key={t}>{md(t)}</li>)}</ul> : <p>{md(items[0])}</p>}
        </section>
      ))}
      <p style={{ marginTop: 14 }}>
        <a href={PRIVACY_URL} {...ext}>{N.privacy}</a>{'  ·  '}<a href={IMPRINT_URL} {...ext}>{N.imprint}</a>
      </p>
      <p className="note-ver">{lang === 'de' ? 'Fassung vom' : 'Version of'} {NOTE_VERSION}</p>
      {readOnly ? (
        <>
          {given && <p className="note-given">{lang === 'de' ? 'Zugestimmt am' : 'Agreed on'} {new Date(given.accepted_at).toLocaleString()}.</p>}
          <button className="btn login-btn" onClick={onClose}>{lang === 'de' ? 'Schließen' : 'Close'}</button>
        </>
      ) : declined ? (
        <>
          <p className="note-given">{N.declined}</p>
          <button className="btn ghost login-btn" onClick={() => signOut()}>{lang === 'de' ? 'Abmelden' : 'Sign out'}</button>
          <button className="btn danger login-btn" style={{ marginTop: 8 }} onClick={() => setDeleting(true)}>{N.deleteAccount}</button>
          <button className="btn ghost login-btn" style={{ marginTop: 8 }} onClick={() => setDeclined(false)}>{lang === 'de' ? 'Zurück' : 'Back'}</button>
        </>
      ) : (
        <>
          <label className="note-check">
            <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
            <span>{N.consent}</span>
          </label>
          <label className="note-check" style={{ marginTop: 0 }}>
            <input type="checkbox" checked={age} onChange={(e) => setAge(e.target.checked)} />
            <span>{N.age}</span>
          </label>
          <button className="btn login-btn" disabled={!ok || !age || busy} onClick={async () => { setBusy(true); await save(lang); syncNow(); setBusy(false) }}>{N.agree}</button>
          <button className="btn ghost login-btn" style={{ marginTop: 8 }} onClick={() => setDeclined(true)}>{N.decline}</button>
        </>
      )}
    </div>
  )
}
