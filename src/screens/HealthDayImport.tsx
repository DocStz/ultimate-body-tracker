import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { toast } from '../components/Sheet'
import { isNativeApp } from '../lib/platform'
import { useHcSettings } from '../health/mapping'
import { applyImport, planImport } from '../health/importer'
import { today } from '../lib/dates'

/** Day tab: import Health Connect data for this one day, with the mapping and day rules from Settings.
 *  Same rule as the full import: fills empty fields, updates earlier imports, never touches manual values. */
export function HealthDayImport({ date }: { date: string }) {
  const { db, session } = useAuth()
  const settings = useHcSettings()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  if (!isNativeApp || !settings) return null

  async function run() {
    if (!db || !session || !settings) return
    setBusy(true); setMsg(null)
    try {
      const plan = await planImport(db, session.user.id, settings.rows, date, date)
      const n = await applyImport(db, session.user.id, plan)
      const kept = plan.items.filter((i) => i.status === 'manual').length
      const same = plan.items.filter((i) => i.status === 'same').length
      const parts = [`${n} imported`, same ? `${same} unchanged` : '', kept ? `${kept} manual kept` : ''].filter(Boolean)
      setMsg(plan.items.length ? parts.join(', ') + (date === today() ? ' (today: so far)' : '') : 'Health Connect has no data for this day.')
      if (n) toast(`Imported ${n} value${n === 1 ? '' : 's'} for this day.`)
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e)
      setMsg(/permission/i.test(m) ? 'Not allowed yet: Settings → Tracking areas → Health Connect → Connect.' : m)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="block hc-day">
      <button className="btn ghost" disabled={busy} onClick={run}>{busy ? 'Reading Health Connect…' : 'Import health data'}</button>
      {msg && <span className="hc-day-msg" role="status">{msg}</span>}
    </div>
  )
}
