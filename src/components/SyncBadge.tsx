import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { syncNow, useSyncState } from '../data/sync'

export function SyncBadge() {
  const { db } = useAuth()
  const { phase, lastSyncAt } = useSyncState()
  const pending = useLiveQuery(() => (db ? db.records.where('dirty').equals(1).count() : 0), [db]) ?? 0

  let text: string
  let cls = 'sync'
  if (phase === 'offline') { text = pending ? `offline, ${pending} waiting` : 'offline'; cls += ' sync-off' }
  else if (phase === 'error') { text = 'sync failed'; cls += ' sync-err' }
  else if (phase === 'syncing') text = 'syncing…'
  else if (pending) text = `${pending} waiting`
  else if (lastSyncAt) text = `synced ${new Date(lastSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
  else text = 'not synced yet'

  return <button type="button" className={cls} onClick={() => syncNow()} title="Sync now">{text}</button>
}
