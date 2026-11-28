import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Ruler } from '../components/Ruler'
import { Section } from '../components/ui'
import { toast } from '../components/Sheet'
import { syncNow } from '../data/sync'
import { addDays, today } from '../lib/dates'
import { isNativeApp } from '../lib/platform'
import { HealthConnect, type HcSource } from '../health/hc'
import { AGG_LABEL, RULE_LABEL, SOURCES, TARGETS, useHcSettings, useHcSettingsWriter, type Agg, type DayRule, type MapRow } from '../health/mapping'
import { applyImport, planImport, type Plan, type Status } from '../health/importer'

const ST_LABEL: Record<Status, string> = { fill: 'fill empty', update: 'update import', same: 'unchanged', manual: 'manual, kept' }
const appName = (p: string) => p.replace(/^com\.google\.android\.apps\./, 'Google ').replace(/^com\./, '')

/** Settings → Health Connect (Android app only) */
export function HealthConnectScreen({ onClose }: { onClose: () => void }) {
  const { db, session } = useAuth()
  const settings = useHcSettings()
  const save = useHcSettingsWriter()
  const [avail, setAvail] = useState<string | null>(null)
  const [granted, setGranted] = useState<{ types: HcSource[]; history: boolean } | null>(null)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (!isNativeApp) return
    HealthConnect.availability().then((a) => {
      setAvail(a.status)
      if (a.status === 'available') HealthConnect.granted().then(setGranted, () => setGranted(null))
    }, () => setAvail('unavailable'))
  }, [])

  const back = <div className="block"><button className="btn ghost" onClick={onClose}>‹ Back to Settings</button></div>
  if (!isNativeApp) return (<><Ruler title="Health Connect" /><Section title="Health Connect"><div className="note">The import from Health Connect works only in the Android app. Download it under Settings → Android app.</div></Section>{back}</>)
  if (!settings) return <div className="loading" aria-busy="true">Loading…</div>

  const rows = settings.rows
  const from = settings.from ?? addDays(today(), -365)
  const setRow = (i: number, patch: Partial<MapRow>) => { setPlan(null); save({ ...settings, rows: rows.map((r, k) => (k === i ? { ...r, ...patch } : r)) }) }
  const dupTargets = rows.filter((r) => r.target !== 'off').map((r) => r.target).filter((t, i, a) => a.indexOf(t) !== i)

  async function connect() {
    setErr(null)
    try { setGranted(await HealthConnect.requestAccess()) } catch (e) { setErr(e instanceof Error ? e.message : String(e)) }
  }

  async function preview() {
    if (!db || !session) return
    setBusy('Reading Health Connect…'); setErr(null); setPlan(null)
    try {
      const p = await planImport(db, session.user.id, rows, from, today())
      setPlan(p)
      if (p.apps.length) save({ ...settings!, apps: [...new Set([...(settings!.apps ?? []), ...p.apps])].sort() })
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(null) }
  }

  async function run() {
    if (!db || !session || !plan) return
    setBusy('Importing…'); setErr(null)
    try {
      const n = await applyImport(db, session.user.id, plan)
      await save({ ...settings!, lastImport: new Date().toISOString() })
      toast(`Imported ${n} value${n === 1 ? '' : 's'}. Uploading now.`)
      setPlan(null)
      syncNow()
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(null) }
  }

  const missing = granted ? SOURCES.filter((s) => !granted.types.includes(s.key)) : SOURCES
  const usedTargets = [...new Set(rows.map((r) => r.target))]
  const writeN = plan ? plan.items.filter((i) => i.status === 'fill' || i.status === 'update').length : 0

  return (
    <>
      <Ruler title="Health Connect" />
      <Section title="Connection">
        <div className="kv"><span>Health Connect</span><b>{avail == null ? 'checking…' : avail === 'available' ? 'available' : avail === 'update_required' ? 'needs an update' : 'not available'}</b></div>
        {granted && <div className="kv"><span>Allowed</span><b>{granted.types.length ? granted.types.map((t) => SOURCES.find((s) => s.key === t)?.label).join(', ') : 'nothing yet'}</b></div>}
        {granted && <div className="kv"><span>Past data (older than 30 days)</span><b>{granted.history ? 'allowed' : 'not allowed'}</b></div>}
        {settings.lastImport && <div className="kv"><span>Last import</span><b>{new Date(settings.lastImport).toLocaleString()}</b></div>}
        {avail === 'available' && (
          <div className="block" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(missing.length > 0 || !granted?.history) && <button className="btn" onClick={connect}>Connect</button>}
            <button className="btn ghost" onClick={() => HealthConnect.openSettings().catch(() => toast('Open Health Connect from the Android settings.'))}>Open Health Connect</button>
          </div>
        )}
        {avail === 'update_required' && <div className="note">Update Health Connect (system update or Play Store), then reopen this page.</div>}
      </Section>

      <Section title="Mapping" aside="synced to all your devices">
        {rows.map((r, i) => {
          const src = SOURCES.find((s) => s.key === r.source)!
          const targets = TARGETS.filter((t) => t.unit === src.unit)
          const aggs: Agg[] = src.aggregated ? ['sum'] : ['last', 'first', 'avg', 'min', 'max']
          const rules: DayRule[] = src.aggregated ? ['calendar', 'custom'] : ['calendar', 'wake', 'custom']
          const apps = settings.apps ?? []
          return (
            <div key={r.source} className="hc-row">
              <div className="hc-src"><b>{src.label}</b><small>{src.aggregated ? 'daily total; Health Connect removes duplicates' : 'single values'}</small></div>
              <label>Goes to<select value={r.target} onChange={(e) => setRow(i, { target: e.target.value })}>
                {targets.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                <option value="off">Don't import</option>
              </select></label>
              {r.target !== 'off' && (
                <>
                  <label>Per day<select value={r.agg} onChange={(e) => setRow(i, { agg: e.target.value as Agg })} disabled={aggs.length === 1}>
                    {aggs.map((a) => <option key={a} value={a}>{AGG_LABEL[a]}</option>)}
                  </select></label>
                  <label>Day rule<select value={r.dayRule} onChange={(e) => setRow(i, { dayRule: e.target.value as DayRule })}>
                    {rules.map((d) => <option key={d} value={d}>{RULE_LABEL[d]}</option>)}
                  </select></label>
                  {r.dayRule === 'custom' && <label>Day starts at<input type="time" value={r.dayStart} onChange={(e) => setRow(i, { dayStart: e.target.value || '04:00' })} /></label>}
                  <label>From app<select value={r.app} onChange={(e) => setRow(i, { app: e.target.value })}>
                    <option value="all">All apps</option>
                    {[...new Set([...apps, ...(r.app !== 'all' ? [r.app] : [])])].map((a) => <option key={a} value={a}>{appName(a)}</option>)}
                  </select></label>
                </>
              )}
            </div>
          )
        })}
        <div className="note">
          Wake-up day: a value from 18:00 on counts for the next morning. Custom day start: the day runs from that time to the same time next day.
          Apps appear under From app after the first preview.
        </div>
        {dupTargets.length > 0 && <div className="note err">Two sources go into the same field ({dupTargets.join(', ')}). The later one would overwrite the earlier one; set one to Don't import.</div>}
      </Section>

      <Section title="Import">
        <label className="row">
          <span className="row-l">From<small className="sub">first day to read; older than 30 days needs "past data" allowed</small></span>
          <span className="row-r"><input type="date" value={from} max={today()} onChange={(e) => { setPlan(null); save({ ...settings, from: e.target.value || null }) }} /></span>
        </label>
        <div className="block" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" disabled={!!busy || avail !== 'available' || !granted?.types.length || dupTargets.length > 0} onClick={preview}>Import from Health Connect</button>
        </div>
        {busy && <div className="note" role="status">{busy}</div>}
        {err && <div className="note err" role="alert">{err}</div>}
        {plan && (
          <div className="block">
            <p style={{ margin: '0 0 8px' }}>Preview {plan.from} to {plan.to}. Nothing is written yet.</p>
            {usedTargets.filter((t) => t !== 'off').map((t) => {
              const its = plan.items.filter((x) => x.target === t)
              const c = (s: Status) => its.filter((x) => x.status === s).length
              const label = TARGETS.find((x) => x.key === t)?.label ?? t
              return (
                <div key={t} className="bk-sum">
                  <div className="kv"><span><b>{label}</b></span><b>{its.length} days</b></div>
                  <div className="kv"><span>Fill empty</span><b>{c('fill')}</b></div>
                  <div className="kv"><span>Update earlier import</span><b>{c('update')}</b></div>
                  <div className="kv"><span>Unchanged</span><b>{c('same')}</b></div>
                  <div className="kv"><span>Manual, kept</span><b>{c('manual')}</b></div>
                  {its.length > 0 && <button className="btn ghost" style={{ minHeight: 32, marginTop: 4 }} onClick={() => setOpen(open === t ? null : t)}>{open === t ? 'Hide days' : 'Show days'}</button>}
                  {open === t && (
                    <table className="hc-days"><thead><tr><th>Date</th><th>Health Connect</th><th>Records</th><th>In the app</th><th>Action</th></tr></thead>
                      <tbody>{its.map((x) => (
                        <tr key={x.date} className={`st-${x.status}`}><td>{x.date}</td><td>{x.value.toLocaleString()}</td><td>{x.raw ?? 'total'}</td><td>{x.current?.toLocaleString() ?? '–'}</td><td>{ST_LABEL[x.status]}</td></tr>
                      ))}</tbody>
                    </table>
                  )}
                </div>
              )
            })}
            {plan.apps.length > 0 && <div className="note" style={{ padding: '4px 0' }}>Data from: {plan.apps.map(appName).join(', ')}</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              <button className="btn" disabled={!!busy || writeN === 0} onClick={run}>{writeN ? `Import ${writeN.toLocaleString()} value${writeN === 1 ? '' : 's'}` : 'Nothing to import'}</button>
              <button className="btn ghost" onClick={() => setPlan(null)}>Cancel</button>
            </div>
          </div>
        )}
        <div className="note">Safe to repeat. Today's values are partial and are updated by the next import, as long as you have not changed them by hand.</div>
      </Section>
      {back}
    </>
  )
}
