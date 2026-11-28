import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Ruler } from '../components/Ruler'
import { Section } from '../components/ui'
import { toast } from '../components/Sheet'
import { syncNow } from '../data/sync'
import { passphraseProblem, recoveryLooksValid, WrongSecret, type Envelope, type WorkingKeys } from '../crypto/e2ee'
import { changePassphrase, commitSetup, currentKeys, lockDevice, prepareSetup, useKeyState } from '../crypto/keyStore'
import { runCheck, type CheckResult } from '../crypto/check'
import { encryptServer, removeLeftovers, type Progress } from '../crypto/migrate'
import { countServerRows } from '../data/backend'
import { today } from '../lib/dates'
import { downloadBackup } from '../lib/download'
import { useLiveQuery } from 'dexie-react-hooks'

type Prepared = { env: Envelope; recovery: string; keys: WorkingKeys }

function printKey(email: string, key: string) {
  const f = document.createElement('iframe')
  f.style.position = 'fixed'; f.style.width = '0'; f.style.height = '0'; f.style.border = '0'
  document.body.append(f)
  const d = f.contentDocument!
  d.open()
  d.write(`<!doctype html><title>Recovery key</title><body style="font:14px Arial,sans-serif;padding:40px">
    <h2 style="margin:0 0 8px">Ultimate Body Tracker: recovery key</h2>
    <p>Account: ${email.replace(/&/g, '&amp;').replace(/</g, '&lt;')}<br>Created: ${new Date().toLocaleString()}</p>
    <p style="font:600 22px Consolas,monospace;letter-spacing:2px;border:1px solid #999;padding:14px;display:inline-block">${key}</p>
    <p>This key unlocks your data if the passphrase is lost. Keep it with your important documents.<br>
    Anyone holding this paper and your account password can read your data.</p></body>`)
  d.close()
  f.contentWindow!.focus()
  f.contentWindow!.print()
  setTimeout(() => f.remove(), 60000)
}

/** Settings → Encryption */
export function Encryption({ onClose }: { onClose: () => void }) {
  const { db, session } = useAuth()
  const ks = useKeyState()
  const uid = session?.user.id ?? ''
  const email = session?.user.email ?? ''

  // setup wizard
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0)
  const [p1, setP1] = useState(''); const [p2, setP2] = useState('')
  const [prep, setPrep] = useState<Prepared | null>(null)
  const [confirm, setConfirm] = useState('')
  // change passphrase
  const [chg, setChg] = useState(false)
  const [oldSecret, setOldSecret] = useState(''); const [oldIsRec, setOldIsRec] = useState(false)
  // check
  const [prog, setProg] = useState<[number, number] | null>(null)
  const [result, setResult] = useState<CheckResult | null>(null)

  // server-side encryption
  const [server, setServer] = useState<{ encrypted: number; readable: number } | null>(null)
  const [ask, setAsk] = useState(false)
  const [mig, setMig] = useState<Progress | null>(null)
  const localCount = useLiveQuery(async () => (db ? db.records.where('type').notEqual('key_envelope').count() : 0), [db]) ?? 0
  const refreshServer = () => { if (navigator.onLine) countServerRows().then(setServer, () => setServer(null)) }
  useEffect(refreshServer, [ks.envelope?.server])

  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const recoveryUsed = sessionStorage.getItem('ubt.recoveryUsed') === '1'

  async function startSetup(e: FormEvent) {
    e.preventDefault()
    if (!db) return
    const prob = passphraseProblem(p1)
    if (prob) { setErr(prob); return }
    if (p1 !== p2) { setErr('The two entries differ.'); return }
    setBusy(true); setErr(null)
    try {
      await syncNow()
      setPrep(await prepareSetup(db, uid, p1))
      setStep(2)
    } catch (x) { setErr(x instanceof Error ? x.message : String(x)) } finally { setBusy(false) }
  }

  async function finishSetup(e: FormEvent) {
    e.preventDefault()
    if (!db || !prep) return
    const last = prep.recovery.split('-')[5]
    if (confirm.trim().toUpperCase() !== last) { setErr('That is not the last group. Look at the key above again.'); return }
    setBusy(true); setErr(null)
    try {
      await commitSetup(db, uid, prep)
      setPrep(null); setP1(''); setP2(''); setConfirm(''); setStep(0)
      toast('Encryption is set up. This device is unlocked.')
      syncNow()
    } catch (x) { setErr(x instanceof Error ? x.message : String(x)) } finally { setBusy(false) }
  }

  async function doChange(e: FormEvent) {
    e.preventDefault()
    if (!db) return
    if (oldIsRec && !recoveryLooksValid(oldSecret)) { setErr('A recovery key has 6 groups of 4 characters.'); return }
    const prob = passphraseProblem(p1)
    if (prob) { setErr(prob); return }
    if (p1 !== p2) { setErr('The two new entries differ.'); return }
    setBusy(true); setErr(null)
    try {
      await changePassphrase(db, uid, oldIsRec ? { recovery: oldSecret } : { passphrase: oldSecret }, p1)
      sessionStorage.removeItem('ubt.recoveryUsed')
      setChg(false); setOldSecret(''); setP1(''); setP2('')
      toast('New passphrase saved. Other devices stay unlocked; the next unlock anywhere uses the new one.')
      syncNow()
    } catch (x) { setErr(x instanceof WrongSecret ? (oldIsRec ? 'This recovery key does not fit.' : 'The current passphrase is wrong.') : x instanceof Error ? x.message : String(x)) } finally { setBusy(false) }
  }

  async function check() {
    const keys = currentKeys(uid)
    if (!db || !keys) return
    setResult(null); setErr(null); setProg([0, 0])
    try { setResult(await runCheck(db, keys, (a, b) => setProg([a, b]))) } catch (x) { setErr(x instanceof Error ? x.message : String(x)) } finally { setProg(null) }
  }

  async function safetyExport() {
    if (!db) return
    await downloadBackup(db, email, `ubt-before-encryption-${today()}.json`)
  }

  async function migrate() {
    const keys = currentKeys(uid)
    if (!db || !keys) return
    setAsk(false); setErr(null); setResult(null)
    try {
      // the same check as "Run check" first: no upload unless every record survives the round trip
      setMig({ stage: 'sync', done: 0, total: 0 })
      const chk = await runCheck(db, keys)
      if (chk.failed.length || chk.idCollisions) { setResult(chk); throw new Error('The check found differences. Nothing was changed on the server.') }
      await safetyExport()
      const r = await encryptServer(db, uid, keys, setMig)
      toast(`Done: ${r.encrypted.toLocaleString()} records encrypted, ${r.removed.toLocaleString()} readable rows removed from the server.`)
      refreshServer()
    } catch (x) { setErr(x instanceof Error ? x.message : String(x)); refreshServer() } finally { setMig(null) }
  }

  async function leftovers() {
    if (!db) return
    setBusy(true); setErr(null)
    try { const n = await removeLeftovers(db); toast(`${n} readable row${n === 1 ? '' : 's'} removed.`); refreshServer() }
    catch (x) { setErr(x instanceof Error ? x.message : String(x)) } finally { setBusy(false) }
  }

  const errLine = err && <div className="note err" role="alert">{err}</div>
  const back = <div className="block"><button className="btn ghost" onClick={onClose}>‹ Back to Settings</button></div>

  // ---------- not set up: wizard ----------
  if (ks.envelope === null) {
    return (
      <>
        <Ruler title="Encryption" />
        {step === 0 && (
          <Section title="End-to-end encryption">
            <div className="note">
              Your data will be readable only on your unlocked devices. A random data key encrypts every record; your passphrase locks that key,
              and a recovery key, shown once, can unlock it too.
            </div>
            <div className="note err" role="note"><b>There is no reset.</b> If you lose both the passphrase and the recovery key, your encrypted data is gone for good. Nobody can recover it: not you, not the operator, not support.</div>
            <div className="note">This step only creates the keys. Your data on the server stays as it is until you encrypt it under "Data on the server" below.</div>
            <div className="block"><button className="btn" onClick={() => { setStep(1); setErr(null) }}>Set up encryption</button></div>
          </Section>
        )}
        {step === 1 && (
          <Section title="Step 1 of 3: passphrase">
            <form onSubmit={startSetup} className="block login-form">
              <div className="note" style={{ padding: 0 }}>At least 5 random words, e.g. from a password manager. You type it once per device. Store it where you will still find it in a year.</div>
              <label>Passphrase<input type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} /></label>
              <label>Repeat the passphrase<input type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} /></label>
              {errLine}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="submit" className="btn" disabled={busy}>{busy ? 'Deriving the key… (a few seconds)' : 'Continue'}</button>
                <button type="button" className="btn ghost" onClick={() => { setStep(0); setP1(''); setP2(''); setErr(null) }}>Cancel</button>
              </div>
            </form>
          </Section>
        )}
        {step === 2 && prep && (
          <Section title="Step 2 of 3: recovery key">
            <div className="note">Shown only now. It unlocks your data if the passphrase is lost. Store it in your password manager and print it.</div>
            <div className="block"><div className="reckey" aria-label="Recovery key">{prep.recovery}</div></div>
            <div className="block" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn ghost" onClick={() => navigator.clipboard.writeText(prep.recovery).then(() => toast('Recovery key copied.'), () => toast('Copy failed: select the key and copy it by hand.'))}>Copy</button>
              <button className="btn ghost" onClick={() => printKey(email, prep.recovery)}>Print</button>
              <button className="btn" onClick={() => { setStep(3); setErr(null) }}>I have stored it</button>
            </div>
          </Section>
        )}
        {step === 3 && prep && (
          <Section title="Step 3 of 3: confirm">
            <form onSubmit={finishSetup} className="block login-form">
              <label>Type the last group of the recovery key (the 4 characters after the fifth dash)
                <input type="text" className="mono-in" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={4} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </label>
              {errLine}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="submit" className="btn" disabled={busy}>{busy ? 'Saving…' : 'Finish'}</button>
                <button type="button" className="btn ghost" onClick={() => { setStep(2); setErr(null) }}>Show the key again</button>
              </div>
            </form>
          </Section>
        )}
        {step === 0 && back}
      </>
    )
  }

  if (ks.envelope === undefined) return <div className="loading" aria-busy="true">Loading…</div>

  // ---------- set up ----------
  const env = ks.envelope
  // not encrypted yet, or an interrupted run (fewer encrypted rows on the server than records here)
  const needsMigration = env.server !== 'encrypted' || (server != null && server.encrypted < localCount)
  return (
    <>
      <Ruler title="Encryption" />
      <Section title="Status">
        <div className="kv"><span>Set up</span><b>{new Date(env.created).toLocaleString()}</b></div>
        {env.changed && <div className="kv"><span>Passphrase changed</span><b>{new Date(env.changed).toLocaleString()}</b></div>}
        <div className="kv"><span>This device</span><b>{ks.unlocked ? 'unlocked' : 'locked'}</b></div>
        <div className="kv"><span>Data on the server</span><b>{env.server === 'encrypted' ? `encrypted since ${new Date(env.encryptedAt ?? env.created).toLocaleDateString()}` : 'not yet encrypted'}</b></div>
        {server && <div className="kv"><span>Rows on the server</span><b>{server.encrypted.toLocaleString()} encrypted, {server.readable.toLocaleString()} readable</b></div>}
        <div className="kv"><span>Key derivation</span><b>Argon2id, {Math.round(env.kdf.m / 1024)} MiB, {env.kdf.t} passes</b></div>
        {recoveryUsed && <div className="note err">You unlocked with the recovery key. If the passphrase is lost, set a new one below.</div>}
      </Section>

      <Section title="Check">
        <div className="note">Encrypts and decrypts every record on this device in memory and compares the result. Nothing is saved or sent.</div>
        <div className="block"><button className="btn" disabled={!!prog || !ks.unlocked} onClick={check}>Run check</button></div>
        {prog && <div className="note">Checking… {prog[0].toLocaleString()} of {prog[1].toLocaleString()}</div>}
        {result && (
          <div className="block">
            {result.failed.length === 0 && result.idCollisions === 0 ? (
              <p className="chk-ok"><b>All {result.total.toLocaleString()} records identical after encryption and decryption.</b></p>
            ) : (
              <p className="chk-bad" role="alert"><b>{result.failed.length} record{result.failed.length === 1 ? '' : 's'} differ{result.failed.length === 1 ? 's' : ''}{result.idCollisions ? `, ${result.idCollisions} ID collisions` : ''}.</b> Stop here and send this message.</p>
            )}
            <div className="bk-sum">
              <div className="kv"><span>Identical</span><b>{result.identical.toLocaleString()} of {result.total.toLocaleString()}</b></div>
              <div className="kv"><span>Size on the server</span><b>×{(result.sealedBytes / Math.max(1, result.plainBytes)).toFixed(2)}</b></div>
              <div className="kv"><span>Time</span><b>{(result.ms / 1000).toFixed(1)} s</b></div>
            </div>
            {result.failed.slice(0, 20).map((f) => <div key={f.id} className="note" style={{ padding: '2px 0' }}>{f.type} {f.id}: {f.reason}</div>)}
            <details><summary className="note" style={{ padding: '4px 0', cursor: 'pointer' }}>Records by type</summary>
              {Object.entries(result.byType).sort((a, b) => b[1] - a[1]).map(([t, n]) => <div key={t} className="kv"><span>{t}</span><b>{n.toLocaleString()}</b></div>)}
            </details>
          </div>
        )}
      </Section>

      <Section title="Data on the server">
        {needsMigration ? (
          <>
            <div className="note">
              Replaces the readable copy on the server with an encrypted one. First the check runs, then a safety export
              (ubt-before-encryption-{today()}.json) is downloaded, then {localCount.toLocaleString()} records are uploaded encrypted and the readable rows are deleted.
              Let every other device sync before you start, and keep this page open until it says done.
            </div>
            {!ask && !mig && <div className="block"><button className="btn" disabled={!ks.unlocked || !navigator.onLine} onClick={() => { setAsk(true); setErr(null) }}>Encrypt my data on the server</button></div>}
            {ask && (
              <div className="block">
                <div className="bk-sum">
                  <div className="kv"><span>Records to encrypt</span><b>{localCount.toLocaleString()}</b></div>
                  <div className="kv"><span>Safety export</span><b>ubt-before-encryption-{today()}.json</b></div>
                  <div className="kv"><span>Readable rows now on the server</span><b>{server ? server.readable.toLocaleString() : 'unknown'}</b></div>
                </div>
                <div className="note" style={{ padding: '0 0 10px' }}>After this, the server holds only ciphertext. Restoring a server backup will need your passphrase or recovery key.</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn" onClick={migrate}>Encrypt</button>
                  <button className="btn ghost" onClick={() => setAsk(false)}>Cancel</button>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="note">Every device now uploads only encrypted data. If readable rows reappear (a device with an old app version), remove them here.</div>
            <div className="block" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn ghost" onClick={refreshServer}>Count rows again</button>
              <button className="btn ghost" disabled={busy || !ks.unlocked || !server || server.readable === 0} onClick={leftovers}>Remove readable leftovers</button>
            </div>
          </>
        )}
        {mig && (
          <div className="block" role="status">
            <div className="mig-bar"><span style={{ width: `${mig.stage === 'upload' && mig.total ? Math.round((mig.done / mig.total) * 100) : mig.stage === 'done' ? 100 : mig.stage === 'sync' ? 3 : 96}%` }} /></div>
            <div className="note" style={{ padding: '6px 0 0' }}>
              {mig.stage === 'sync' && 'Checking and syncing…'}
              {mig.stage === 'upload' && `Uploading encrypted: ${mig.done.toLocaleString()} of ${mig.total.toLocaleString()}`}
              {mig.stage === 'verify' && 'Verifying on the server…'}
              {mig.stage === 'cleanup' && 'Removing the readable rows…'}
              {mig.stage === 'done' && 'Done.'}
            </div>
          </div>
        )}
        {(ask || mig || needsMigration) && errLine}
      </Section>

      <Section title="This device">
        <div className="note">Lock now forgets the key on this device; the app then asks for the passphrase. Signing out does the same.</div>
        <div className="block"><button className="btn ghost" onClick={() => lockDevice(uid)}>Lock now</button></div>
      </Section>

      <Section title="Passphrase">
        {!chg ? (
          <div className="block"><button className="btn ghost" onClick={() => { setChg(true); setErr(null) }}>Change passphrase</button></div>
        ) : (
          <form onSubmit={doChange} className="block login-form">
            <div className="note" style={{ padding: 0 }}>Your data key and recovery key stay the same; only the lock changes.</div>
            {oldIsRec ? (
              <label>Recovery key<input type="text" className="mono-in" autoComplete="off" spellCheck={false} value={oldSecret} onChange={(e) => setOldSecret(e.target.value)} /></label>
            ) : (
              <label>Current passphrase<input type="password" autoComplete="current-password" value={oldSecret} onChange={(e) => setOldSecret(e.target.value)} /></label>
            )}
            <button type="button" className="btn ghost" style={{ justifySelf: 'start' }} onClick={() => { setOldIsRec(!oldIsRec); setOldSecret('') }}>{oldIsRec ? 'Use current passphrase' : 'Use recovery key instead'}</button>
            <label>New passphrase<input type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} /></label>
            <label>Repeat the new passphrase<input type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} /></label>
            {errLine}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="submit" className="btn" disabled={busy}>{busy ? 'Working… (a few seconds)' : 'Save new passphrase'}</button>
              <button type="button" className="btn ghost" onClick={() => { setChg(false); setOldSecret(''); setP1(''); setP2(''); setErr(null) }}>Cancel</button>
            </div>
          </form>
        )}
      </Section>
      {!chg && !needsMigration && errLine}
      {back}
    </>
  )
}
