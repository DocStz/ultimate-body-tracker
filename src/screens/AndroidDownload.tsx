import { useEffect, useState } from 'react'
import { App as NativeApp } from '@capacitor/app'
import { Section } from '../components/ui'
import { androidDownloadUrl, latestAndroidRelease, type AndroidRelease } from '../data/backend'
import { isNativeApp } from '../lib/platform'

/** Settings section: download the Android app (web) or update it (inside the app). */
export function AndroidDownload() {
  const [latest, setLatest] = useState<AndroidRelease | null | undefined>(undefined)
  const [installed, setInstalled] = useState<{ version: string; build: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    latestAndroidRelease().then(setLatest)
    if (isNativeApp) NativeApp.getInfo().then((i) => setInstalled({ version: i.version, build: i.build })).catch(() => setInstalled(null))
  }, [])

  const newer = !!latest && !!installed && latest.versionCode > Number(installed.build)

  async function download() {
    if (!latest) return
    setBusy(true); setErr(null)
    try {
      const url = await androidDownloadUrl(`ubt-${latest.versionName}.apk`)
      // in the Android app this opens the system browser, which downloads the file; then tap it to install
      window.location.href = url
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="Android app">
      {installed && <div className="kv"><span>Installed</span><b>{installed.version} (build {installed.build})</b></div>}
      {latest === undefined && <div className="note">Checking for the latest version…</div>}
      {latest === null && <div className="note">No Android version available yet (or offline).</div>}
      {latest && (
        <>
          <div className="kv"><span>Latest</span><b>{latest.versionName} (build {latest.versionCode}), {new Date(latest.built).toLocaleDateString()}</b></div>
          {isNativeApp && !newer && <div className="note">This app is up to date.</div>}
          <div className="note">
            {isNativeApp
              ? 'The download opens in the browser. Then tap the file and choose Update; your data stays.'
              : 'For Android phones. Open this page on the phone, download, then tap the file to install. Android asks once to allow installs from the browser or Files.'}
          </div>
          <div className="block">
            <button className="btn" disabled={busy || (isNativeApp && !newer)} onClick={download}>
              {busy ? 'Preparing…' : isNativeApp ? (newer ? `Update to ${latest.versionName}` : 'Up to date') : 'Download Android app'}
            </button>
          </div>
        </>
      )}
      {err && <div className="note err" role="alert">{err}</div>}
    </Section>
  )
}
