import { useRef, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { signOutAndLock } from '../crypto/session'
import { useKeyState } from '../crypto/keyStore'
import { Encryption } from './Encryption'
import { AndroidDownload } from './AndroidDownload'
import { HealthConnectScreen } from './HealthConnect'
import { syncNow, useSyncState } from '../data/sync'
import { applyBackup, planBackup, type BackupPlan } from '../data/backupImport'
import { Ruler } from '../components/Ruler'
import { SetPassword } from './SetPassword'
import { ChangeEmail, DeleteAccount } from './Account'
import { VisibleParams } from './VisibleParams'
import { Consent } from './Consent'
import { useConsent } from '../data/consentStore'
import { Section } from '../components/ui'
import * as E from '../engine'
import { toast } from '../components/Sheet'
import { today } from '../lib/dates'
import { downloadBackup, downloadBlob } from '../lib/download'
import { BUILD_TIME, isNativeApp } from '../lib/platform'
import { IMPRINT_URL, PRIVACY_URL } from '../legal/notice'

const ISSUES_URL = 'https://github.com/DocStz/ultimate-body-tracker/issues/new/choose'
const SUPPORT_MAIL = 'info@ubt.mobi'
const linkBtn = { display: 'inline-flex', alignItems: 'center', textDecoration: 'none' } as const


export function Settings() {
  const { session, db } = useAuth()
  const sync = useSyncState()
  const [plan, setPlan] = useState<BackupPlan | null>(null)
  const [fileName, setFileName] = useState('')
  const [busy, setBusy] = useState(false)
  const [restore, setRestore] = useState(false)
  const [ierr, setIerr] = useState<string | null>(null)
  const [pwOpen, setPwOpen] = useState(false)
  const [mailOpen, setMailOpen] = useState(false)
  const [delOpen, setDelOpen] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [visOpen, setVisOpen] = useState(false)
  const [encOpen, setEncOpen] = useState(false)
  const [hcOpen, setHcOpen] = useState(false)
  const keyState = useKeyState()
  const consent = useConsent()
  const [err, setErr] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)


  async function exportJson() {
    if (!db) return
    try {
      const n = await downloadBackup(db, session?.user.email, `ubt-export-${today()}.json`)
      toast(`Exported ${n} records.`)
    } catch (e) {
      console.error('[export json]', e)
      setErr(`JSON export failed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  async function exportCsv() {
    if (!db) return
    try {
      E.setEngineState(E.fromRecords(await db.records.toArray()))
      const zip = E.makeZip(E.exportTables())
      downloadBlob(new Blob([zip as BlobPart], { type: 'application/zip' }), `ubt-export-${today()}.zip`)
      toast('CSV export saved.')
    } catch (e) {
      console.error('[export csv]', e)
      setErr(`CSV export failed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  async function pickBackup(f: File | undefined) {
    setIerr(null); setPlan(null); setRestore(false)
    if (!f || !db) return
    try {
      setBusy(true)
      setFileName(f.name)
      setPlan(await planBackup(await f.text(), db))
    } catch (e) {
      setIerr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function runBackup() {
    if (!db || !plan) return
    setBusy(true)
    try {
      // a restore may overwrite later corrections: first save the current state as a file
      if (restore && plan.differ.length) {
        await downloadBackup(db, session?.user.email, `ubt-before-restore-${today()}.json`)
      }
      const n = await applyBackup(db, plan, restore)
      toast(n ? `Imported ${n} record${n === 1 ? '' : 's'}. Uploading now.` : 'Nothing to import.')
      setPlan(null)
      syncNow()
    } catch (e) {
      setIerr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (pwOpen) return <SetPassword onCancel={() => setPwOpen(false)} />
  if (mailOpen) return <ChangeEmail onClose={() => { setMailOpen(false); window.scrollTo(0, 0) }} />
  if (delOpen) return <DeleteAccount onClose={() => { setDelOpen(false); window.scrollTo(0, 0) }} />
  if (visOpen) return <VisibleParams onClose={() => { setVisOpen(false); window.scrollTo(0, 0) }} />
  if (hcOpen) return <HealthConnectScreen onClose={() => { setHcOpen(false); window.scrollTo(0, 0) }} />
  if (encOpen) return <Encryption onClose={() => { setEncOpen(false); window.scrollTo(0, 0) }} />
  if (noteOpen) return <Consent given={consent} onClose={() => setNoteOpen(false)} />
  return (
    <>
      <Ruler title="Settings" />
      <Section title="Account">
        <div className="kv"><span>Signed in as</span><b>{session?.user.email}</b></div>
        <div className="block" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button className="btn ghost" onClick={() => setPwOpen(true)}>Change password</button>
          <button className="btn ghost" onClick={() => { setMailOpen(true); window.scrollTo(0, 0) }}>Change email</button>
          <button className="btn ghost" onClick={() => setNoteOpen(true)}>Privacy and consent{consent ? ' (agreed)' : ''}</button>
          <button className="btn ghost" onClick={() => signOutAndLock(session?.user.id)}>Sign out</button>
        </div>
        <button className="row" style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => { setDelOpen(true); window.scrollTo(0, 0) }}>
          <span className="row-l">Delete account<small className="sub">removes the account and all its data for good</small></span>
          <span aria-hidden="true" style={{ color: 'var(--muted)', fontSize: 20 }}>›</span>
        </button>
      </Section>

      <Section title="Tracking areas">
        <button className="row" style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => { setVisOpen(true); window.scrollTo(0, 0) }}>
          <span className="row-l">Visible parameters</span>
          <span aria-hidden="true" style={{ color: 'var(--muted)', fontSize: 20 }}>›</span>
        </button>
        <button className="row" style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => { setHcOpen(true); window.scrollTo(0, 0) }}>
          <span className="row-l">Health Connect<small className="sub">{isNativeApp ? 'import steps, heart rate, HRV, calories' : 'Android app only'}</small></span>
          <span aria-hidden="true" style={{ color: 'var(--muted)', fontSize: 20 }}>›</span>
        </button>
      </Section>

      <Section title="Encryption">
        <button className="row" style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => { setEncOpen(true); window.scrollTo(0, 0) }}>
          <span className="row-l">End-to-end encryption<small className="sub">{keyState.envelope ? (keyState.unlocked ? 'Set up, this device unlocked' : 'Set up, this device locked') : 'Not set up'}</small></span>
          <span aria-hidden="true" style={{ color: 'var(--muted)', fontSize: 20 }}>›</span>
        </button>
      </Section>

      <div className="note">Sex, date of birth and height are under Diet → Profile.</div>

      <Section title="Sync">
        <div className="note">{sync.lastSyncAt ? `Last successful sync: ${new Date(sync.lastSyncAt).toLocaleString()}` : 'No successful sync in this session yet.'}</div>
        {sync.error && <div className="note err" role="alert">{sync.error}</div>}
        {sync.undecryptable > 0 && <div className="note err" role="alert">{sync.undecryptable} received {sync.undecryptable === 1 ? 'row' : 'rows'} could not be decrypted on this device and {sync.undecryptable === 1 ? 'was' : 'were'} skipped. If this persists, run the check under Encryption.</div>}
        <div className="block"><button className="btn ghost" onClick={() => syncNow()}>Sync now</button></div>
      </Section>

      <AndroidDownload />

      <Section title="About">
        <div className="kv"><span>Running as</span><b>{isNativeApp ? 'Android app' : 'Web app'}</b></div>
        <div className="kv"><span>Version built</span><b>{BUILD_TIME ? new Date(BUILD_TIME).toLocaleString() : 'unknown'}</b></div>
        <div className="note">UBT is a tracking and visualisation tool. It is not a medical device and gives no medical advice.</div>
        <div className="block" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <a className="btn ghost" style={linkBtn} href={PRIVACY_URL} target={isNativeApp ? undefined : '_blank'} rel="noopener noreferrer">Privacy notice</a>
          <a className="btn ghost" style={linkBtn} href={IMPRINT_URL} target={isNativeApp ? undefined : '_blank'} rel="noopener noreferrer">Impressum</a>
        </div>
      </Section>

      <Section title="Report a problem">
        <div className="note">Something wrong, missing or unclear? Report it on GitHub (free account needed), or by email. Please describe what you did, what you expected and what happened. A screenshot helps; cover any values you do not want to share. Never send passwords or your recovery key.</div>
        <div className="block" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <a className="btn ghost" style={linkBtn} href={ISSUES_URL} target={isNativeApp ? undefined : '_blank'} rel="noopener noreferrer">Report on GitHub</a>
          <a className="btn ghost" style={linkBtn} href={mailtoReport()}>Email {SUPPORT_MAIL}</a>
        </div>
      </Section>

      <Section title="Export">
        <div className="note">Download all data stored on this device as a JSON file. Keep a copy outside the app once a month.</div>
        <div className="block" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button className="btn ghost" onClick={exportJson}>Export JSON</button>
          <button className="btn ghost" onClick={exportCsv}>CSV files for Excel, R, Python</button>
        </div>
        {err && <div className="note err" role="alert">{err}</div>}
      </Section>

      <Section title="Import JSON backup">
        <div className="note">Choose a file made with Export JSON. You see what it contains before anything is written.</div>
        <div className="block">
          <input ref={fileRef} type="file" accept=".json,application/json" aria-label="JSON backup file" onChange={(e) => pickBackup(e.target.files?.[0])} />
        </div>
        {busy && <div className="note">Working…</div>}
        {ierr && <div className="note err" role="alert">{ierr}</div>}
        {plan && (() => {
          const other = plan.user && session?.user.email && plan.user.toLowerCase() !== session.user.email.toLowerCase()
          const n = restore ? plan.fresh.length + plan.differ.length : plan.fresh.length
          return (
            <div className="block">
              <div className="kv"><span>File</span><b>{fileName}</b></div>
              <div className="kv"><span>Exported</span><b>{plan.exportedAt ? new Date(plan.exportedAt).toLocaleString() : 'unknown'}</b></div>
              <div className="kv"><span>Account</span><b>{other ? plan.user : 'yours'}</b></div>
              <div className="kv"><span>Records</span><b>{plan.total.toLocaleString()}</b></div>
              {other && <div className="note err" style={{ padding: '6px 0' }} role="alert">This backup belongs to another account ({plan.user}). Importing it adds that person's data to yours.</div>}
              <div className="bk-sum">
                <div className="kv"><span>New, not in the app</span><b>{plan.fresh.length.toLocaleString()}</b></div>
                <div className="kv"><span>Different from the app</span><b>{plan.differ.length.toLocaleString()}</b></div>
                <div className="kv"><span>Identical</span><b>{plan.same.toLocaleString()}</b></div>
                {plan.skipped > 0 && <div className="kv"><span>Not readable, skipped</span><b>{plan.skipped}</b></div>}
              </div>
              <span className="lab">Mode</span>
              <label className="mk-apply"><input type="radio" name="bkmode" checked={!restore} onChange={() => setRestore(false)} />
                <span>Fill in what's missing<small>adds the {plan.fresh.length.toLocaleString()} new records, changes nothing else</small></span></label>
              <label className="mk-apply"><input type="radio" name="bkmode" checked={restore} onChange={() => setRestore(true)} />
                <span>Restore the file's state<small>also resets the {plan.differ.length.toLocaleString()} differing records to the file's version; your current state is downloaded first as ubt-before-restore-….json</small></span></label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                <button className="btn" disabled={busy || n === 0} onClick={runBackup}>{n ? `Import ${n.toLocaleString()} record${n === 1 ? '' : 's'}` : 'Nothing to import'}</button>
                <button className="btn ghost" onClick={() => setPlan(null)}>Cancel</button>
              </div>
            </div>
          )
        })()}
      </Section>
    </>
  )
}

/** a pre-filled email with the facts a bug report needs; nothing personal beyond what the user adds */
function mailtoReport(): string {
  const built = BUILD_TIME ? new Date(BUILD_TIME).toISOString() : 'unknown'
  const body = [
    'What I did:',
    '',
    'What I expected:',
    '',
    'What happened instead:',
    '',
    '---',
    `Running as: ${isNativeApp ? 'Android app' : 'Web app'}`,
    `Version built: ${built}`,
    `Browser: ${navigator.userAgent}`,
  ].join('\n')
  return `mailto:${SUPPORT_MAIL}?subject=${encodeURIComponent('UBT problem report')}&body=${encodeURIComponent(body)}`
}
