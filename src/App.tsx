import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { AppShell } from './components/AppShell'
import { ConfirmProvider } from './components/Sheet'
import { DateProvider } from './state/DateContext'
import { Login } from './screens/Login'
import { SignUp } from './screens/SignUp'
import { SetPassword } from './screens/SetPassword'
import { Consent } from './screens/Consent'
import { useConsent } from './data/consentStore'
import { useSyncState } from './data/sync'
import { initialLinkMessage, initialLinkType } from './data/backend'
import { toast } from './components/Sheet'
import { Settings } from './screens/Settings'
import { Day } from './screens/Day'
import { Events } from './screens/Events'
import { Food } from './screens/Food'
import { Sport } from './screens/Sport'
import { Supps } from './screens/Supps'
import { Diet } from './screens/Diet'
import { Analysis } from './screens/Analysis'
import { Blood } from './screens/Blood'
import { Overview } from './screens/Overview'
import { Unlock } from './screens/Unlock'
import { loadDeviceKeys, useKeyState } from './crypto/keyStore'
import { useLiveQuery } from 'dexie-react-hooks'

function Gate() {
  const { loading, session, needsPassword, db } = useAuth()
  const consent = useConsent()
  const sync = useSyncState()
  const keys = useKeyState()
  const { pathname } = useLocation()
  const uid = session?.user.id
  useEffect(() => { if (uid) loadDeviceKeys(uid) }, [uid])
  // arrived through the confirmation link of an email change: say what happened
  useEffect(() => { if (uid && initialLinkType === 'email_change') toast('Your email address was changed.') }, [uid])
  // signed in while a link reported something (first of two confirmations, expired link): the sign-in screen is not shown, so say it here
  useEffect(() => { if (uid && initialLinkMessage) toast(initialLinkMessage.text) }, [uid])
  // has this device ever finished a sync? if not, the key envelope may still be on its way from the server
  const everSynced = useLiveQuery(async () => (db ? !!(await db.meta.get('pullCursor')) : false), [db])
  if (loading) return <div className="loading" aria-busy="true">Loading…</div>
  if (!session) return pathname.replace(/\/$/, '') === '/signup' ? <SignUp /> : <Login />
  // on a new device, wait for the first sync before deciding: the agreement may already be on the server
  const settled = sync.lastSyncAt != null || sync.phase === 'offline' || sync.phase === 'error' || (sync.phase === 'locked' && !keys.unlocked)
  if (!keys.ready || keys.envelope === undefined || everSynced === undefined) return <div className="loading" aria-busy="true">Loading…</div>
  if (!keys.envelope && !everSynced && !settled) return <div className="loading" aria-busy="true">Loading…</div>
  if (keys.envelope && !keys.unlocked) return <Unlock />
  if (consent === undefined || (!consent && !settled)) return <div className="loading" aria-busy="true">Loading…</div>
  if (!consent) return <Consent />
  if (needsPassword) return <SetPassword />
  return (
    <DateProvider>
      <ConfirmProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<Day />} />
            <Route path="events" element={<Events />} />
            <Route path="food" element={<Food />} />
            <Route path="sport" element={<Sport />} />
            <Route path="supps" element={<Supps />} />
            <Route path="diet" element={<Diet />} />
            <Route path="analysis" element={<Analysis />} />
            <Route path="blood" element={<Blood />} />
            <Route path="overview" element={<Overview />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </ConfirmProvider>
    </DateProvider>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </BrowserRouter>
  )
}
