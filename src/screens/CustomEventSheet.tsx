import { useState } from 'react'
import { Chip } from '../components/ui'
import { Sheet, toast, useConfirm } from '../components/Sheet'
import { DOTS, LABEL_PRESETS, useCustomCount, useCustomDefs, useCustomWriter, type CustomDef, type Measure } from '../data/customEvents'
import { reveal } from '../lib/reveal'

/** create or change a custom event */
export function CustomEventSheet({ def, onClose }: { def?: CustomDef; onClose: () => void }) {
  const w = useCustomWriter()
  const all = useCustomDefs()
  const confirm = useConfirm()
  const used = useCustomCount(def?.id)
  const [f, setF] = useState({
    name: def?.name ?? '', measure: (def?.measure ?? 'dots') as Measure, unit: def?.unit ?? '',
    labels: (def?.labels ?? LABEL_PRESETS[0]).slice() as [string, string, string], duration: def?.duration ?? false, text: def?.text ?? true,
  })
  const [err, setErr] = useState('')
  const set = (p: Partial<typeof f>) => { setF({ ...f, ...p }); setErr('') }
  const locked = !!def && used > 0
  const save = async () => {
    const name = f.name.trim()
    if (!name) { setErr('Enter a name.'); return }
    if (all.some((d) => d.id !== def?.id && !d.archived && d.name.toLowerCase() === name.toLowerCase())) { setErr(`“${name}” already exists.`); return }
    if (f.measure === 'amount' && !f.unit.trim()) { setErr('Enter the unit, e.g. pages or glasses.'); return }
    if (f.measure === 'dots' && f.labels.some((l) => !l.trim())) { setErr('Give each of the three dots a label.'); return }
    const id = await w.save({
      id: def?.id, name, measure: f.measure, unit: f.measure === 'amount' ? f.unit.trim() : '',
      labels: f.labels.map((l) => l.trim()) as [string, string, string], duration: f.duration, text: f.text,
      archived: def?.archived ?? false, created: def?.created ?? Date.now(),
    })
    onClose()
    if (!def) { toast(`“${name}” added at the bottom of Events.`); reveal(`ev:custom:${id}`) }
  }
  const archive = () => confirm({
    title: `Archive “${def!.name}”?`, label: 'Archive',
    detail: `It disappears from the Events tab. Its ${used} entr${used === 1 ? 'y stays' : 'ies stay'} in Analysis, Overview and the export. You can restore it under Settings → Visible parameters.`,
    yes: async () => { await w.save({ ...def!, archived: true }); onClose() },
  })
  const del = () => confirm({ title: `Delete “${def!.name}”?`, detail: 'It has no entries, so nothing else is removed.', yes: async () => { await w.remove(def!.id); onClose() } })
  const sw = (label: string, on: boolean, flip: () => void) => (
    <label className="row" style={{ cursor: 'pointer', padding: '10px 0' }}>
      <span className="row-l">{label}</span>
      <input type="checkbox" className="switch" checked={on} aria-label={label} onChange={flip} />
    </label>
  )
  return (
    <Sheet title={def ? 'Change custom event' : 'New custom event'} onClose={onClose}>
      <span className="lab">Name</span>
      <input type="text" value={f.name} maxLength={60} placeholder="e.g. Craving sweets" aria-label="Name" onChange={(e) => set({ name: e.target.value })} />
      <span className="lab">Measure</span>
      <div className="chips" role="group" aria-label="Measure">
        {([['count', 'Count only'], ['amount', 'Amount'], ['dots', 'Dots']] as [Measure, string][]).map(([m, l]) => (
          <Chip key={m} on={f.measure === m} onClick={() => { if (!locked) set({ measure: m }) }}>{l}</Chip>
        ))}
      </div>
      {locked && <div className="note" style={{ padding: '4px 0 0' }}>The measure is fixed because {used} entr{used === 1 ? 'y uses' : 'ies use'} it. Name, unit and labels can still change; old entries keep theirs.</div>}
      {f.measure === 'amount' && (
        <>
          <span className="lab">Unit</span>
          <input type="text" value={f.unit} maxLength={20} placeholder="e.g. pages, glasses, km" aria-label="Unit" onChange={(e) => set({ unit: e.target.value })} />
        </>
      )}
      {f.measure === 'dots' && (
        <>
          <span className="lab">Labels for the three dots</span>
          <div className="ce-labels">
            {DOTS.map((d, i) => (
              <label key={d}><span>{d}</span>
                <input type="text" value={f.labels[i]} maxLength={24} aria-label={`Label for ${i + 1} dot${i ? 's' : ''}`}
                  onChange={(e) => { const l = f.labels.slice() as [string, string, string]; l[i] = e.target.value; set({ labels: l }) }} />
              </label>
            ))}
          </div>
          <div className="chips" style={{ marginTop: 6 }}>
            {LABEL_PRESETS.map((p) => <Chip key={p.join()} on={p.every((x, i) => x === f.labels[i])} onClick={() => set({ labels: p.slice() as [string, string, string] })}>{p.join(' / ')}</Chip>)}
          </div>
          <div className="note" style={{ padding: '4px 0 0' }}>Describe how much, not how it felt: the labels keep the scale stable over months.</div>
        </>
      )}
      <div style={{ marginTop: 6 }}>
        {sw('Track duration', f.duration, () => set({ duration: !f.duration }))}
        {sw('Free text field', f.text, () => set({ text: !f.text }))}
      </div>
      <div className="err-line" style={{ minHeight: 18, marginTop: 0 }} aria-live="polite">{err}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
        <button className="btn" onClick={save}>{def ? 'Save' : 'Create event'}</button>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        {def && (used > 0 ? <button className="btn ghost" onClick={archive}>Archive</button> : <button className="btn ghost" onClick={del}>Delete</button>)}
      </div>
    </Sheet>
  )
}
