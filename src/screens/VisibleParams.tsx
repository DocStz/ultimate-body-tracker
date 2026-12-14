import { useState } from 'react'
import { Ruler } from '../components/Ruler'
import { Section } from '../components/ui'
import { useDayWriter, useProfile } from '../data/dayStore'
import { DAY_VIS, EVENT_VIS, INSULIN_KEY, MEAL_BG_KEY, useInsulinShown, useMealBgShown, type VisGroup } from '../day/visibility'
import { customKey, useCustomDefs, useCustomWriter } from '../data/customEvents'

/** Settings → Visible parameters: switch sections and single fields of the Day and Events tabs on or off. */
export function VisibleParams({ onClose }: { onClose: () => void }) {
  const p = useProfile()
  const w = useDayWriter()
  // local copies only after a change: until then, always show what the (asynchronously loaded) profile says
  const [hiddenLocal, setHidden] = useState<string[] | null>(null)
  const hidden = hiddenLocal ?? (Array.isArray(p.hidden) ? p.hidden : [])
  const insOn = useInsulinShown()
  const bgOn = useMealBgShown()
  // opt-in field: on = listed in shown, off = listed in hidden (beats values already logged)
  const setOptIn = (key: string, show: boolean) => {
    const n = hidden.filter((k) => k !== key), shown = (Array.isArray(p.shown) ? p.shown : []).filter((k) => k !== key)
    const h = show ? n : [...n, key]
    setHidden(h)
    w.setProfile({ hidden: h, shown: show ? [...shown, key] : shown })
  }
  const defs = useCustomDefs()
  const cw = useCustomWriter()
  const set = (key: string, show: boolean) => {
    const n = show ? hidden.filter((k) => k !== key) : [...new Set([...hidden, key])]
    setHidden(n)
    w.setProfile({ hidden: n })
  }
  const sw = (key: string, label: string, sub = false, disabled = false) => (
    <label key={key} className={sub ? 'row vis-sub' : 'row'} style={{ cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.45 : 1 }}>
      <span className="row-l">{label}</span>
      <input type="checkbox" className="switch" aria-label={`Show ${label}`} disabled={disabled} checked={!hidden.includes(key)} onChange={(e) => set(key, e.target.checked)} />
    </label>
  )
  const group = (g: VisGroup) => {
    const off = hidden.includes(g.key)
    return (
      <div key={g.key}>
        {sw(g.key, g.label)}
        {g.fields?.map(([k, l]) => sw(k, l, true, off))}
      </div>
    )
  }
  return (
    <>
      <Ruler title="Visible parameters" />
      <div className="toolbar"><button className="btn ghost" onClick={onClose}>← Back to Settings</button></div>
      <div className="note">Switch off what you don't track. Hidden parameters keep their data: it stays in Analysis, Overview and the CSV export, and reappears when you switch it on again. The setting syncs to all your devices.</div>
      <Section title="Day tab">{DAY_VIS.map(group)}</Section>
      <Section title="Food tab">
        <label className="row" style={{ cursor: 'pointer' }}>
          <span className="row-l">Blood glucose before meals<small className="sub">a "BG before" field per meal</small></span>
          <input type="checkbox" className="switch" aria-label="Show Blood glucose before meals" checked={bgOn} onChange={(e) => setOptIn(MEAL_BG_KEY, e.target.checked)} />
        </label>
        <label className="row" style={{ cursor: 'pointer' }}>
          <span className="row-l">Insulin per meal<small className="sub">a field per meal and the Insulin section in Analysis</small></span>
          <input type="checkbox" className="switch" aria-label="Show Insulin per meal" checked={insOn} onChange={(e) => setOptIn(INSULIN_KEY, e.target.checked)} />
        </label>
      </Section>
      <Section title="Events tab">{EVENT_VIS.map(group)}</Section>
      <Section title="Custom events" aside="your own events">
        {defs.filter((d) => !d.archived).length
          ? defs.filter((d) => !d.archived).map((d) => sw(`ev.${customKey(d.id)}`, d.name))
          : <div className="note">No custom events yet. Create one in Events → + Add custom event; it appears here, switched on.</div>}
      </Section>
      {defs.some((d) => d.archived) && (
        <Section title="Archived custom events">
          {defs.filter((d) => d.archived).map((d) => (
            <div key={d.id} className="row">
              <span className="row-l">{d.name}</span>
              <button className="btn ghost" onClick={() => cw.save({ ...d, archived: false })}>Restore</button>
            </div>
          ))}
        </Section>
      )}
    </>
  )
}
