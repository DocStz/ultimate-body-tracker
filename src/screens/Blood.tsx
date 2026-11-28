import { reveal } from '../lib/reveal'
import { useRef, useState } from 'react'
import { Ruler } from '../components/Ruler'
import { Chip, FoldAllBtn, NumInput, SortBar, TextCommit, useUi, type Sort } from '../components/ui'
import { Sheet, toast, useConfirm } from '../components/Sheet'
import { useDragSort } from '../components/useDrag'
import { usePlanWriter } from '../data/planStore'
import { useEngineState } from '../engine'
import { randomId } from '../data/uuid'
import { fmt, longDate, shortDate, today } from '../lib/dates'

type Any = Record<string, any>
const refTxt = (i: Any) => (i.lo != null && i.hi != null ? `${fmt(i.lo, i.lo % 1 ? 1 : 0)}–${fmt(i.hi, i.hi % 1 ? 1 : 0)}` : i.lo != null ? `≥ ${fmt(i.lo, i.lo % 1 ? 1 : 0)}` : i.hi != null ? `≤ ${fmt(i.hi, i.hi % 1 ? 1 : 0)}` : '')
const outOfRef = (i: Any) => i.value != null && ((i.lo != null && i.value < i.lo) || (i.hi != null && i.value > i.hi))
const bkey = (n: string) => (n || '').trim().toLowerCase()


export function Blood() {
  const S = useEngineState()
  const w = usePlanWriter()
  const [view, setView] = useUi<'list' | 'tpl' | 'markers'>('bloodView', 'list')
  const [closed, setClosed] = useUi<Record<string, boolean>>('bloodClosed', {})
  const [sort, setSort] = useUi<Sort>('bloodSort', { by: 'date', dir: 'desc' })
  const [newSheet, setNewSheet] = useState(false)
  if (!S) return <><Ruler title="Blood" /><div className="note">Loading…</div></>
  const list: Any[] = S.blood, tpls: Any[] = S.bloodTpls
  const sw = <div className="toolbar"><div className="chips"><Chip on={view === 'list'} onClick={() => setView('list')}>Results</Chip><Chip on={view === 'tpl'} onClick={() => setView('tpl')}>Templates</Chip><Chip on={view === 'markers'} onClick={() => setView('markers')}>Markers</Chip></div></div>
  const pad = (n: number) => String(n || 0).padStart(15, '0')
  const m = sort.dir === 'asc' ? 1 : -1
  const sorted = (a: Any[], key: (x: Any) => string, title: (x: Any) => string) => a.slice().sort((x, y) => m * (sort.by === 'name' ? title(x).localeCompare(title(y), 'en', { sensitivity: 'base' }) || (key(x) < key(y) ? -1 : 1) : key(x) < key(y) ? -1 : 1))
  const sortBar = <SortBar sort={sort} setSort={setSort} />
  const fold = (a: Any[]) => <FoldAllBtn ids={a.map((x) => x.id)} closed={closed} setClosed={setClosed} />
  const newBlood = async (t: Any | null) => {
    const b = { id: randomId(), created: Date.now(), date: today(), time: null, title: t ? t.name : '', lab: '', note: '',
      items: t ? t.items.map((i: Any) => ({ id: randomId(), marker: i.marker, unit: i.unit, lo: i.lo, hi: i.hi, value: null })) : [] }
    await w.saveBlood(b)
    setView('list'); setNewSheet(false); reveal(b.id)
  }
  const catalogue = () => {
    const mm = new Map<string, Any>()
    const add = (name: string, unit: string, lo: number | null, hi: number | null) => {
      const k = bkey(name); if (!k) return
      const c = mm.get(k) || { name: name.trim(), unit: unit || '', lo: null, hi: null, n: 0 }
      if (unit && !c.unit) c.unit = unit
      if (lo != null) c.lo = lo
      if (hi != null) c.hi = hi
      c.n++; mm.set(k, c)
    }
    for (const t of tpls) for (const i of t.items) add(i.marker, i.unit, i.lo, i.hi)
    for (const b of list) for (const i of b.items) add(i.marker, i.unit, i.lo, i.hi)
    // the stored catalogue (markers created or edited in the Markers view) has the last word
    for (const c of S.bloodMarkers || []) {
      const k = bkey(c.name); if (!k) continue
      const cur = mm.get(k) || { n: 0 }
      mm.set(k, { ...cur, name: c.name, unit: c.unit, lo: c.lo, hi: c.hi, rid: c.id })
    }
    return [...mm.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'en'))
  }
  if (view === 'markers') return <><Ruler title="Blood markers" />{sw}<MarkerList S={S} catalogue={catalogue} /></>
  if (view === 'tpl') {
    const rows = sorted(tpls, (t) => pad(t.created), (t) => t.name)
    return (
      <>
        <Ruler title="Blood templates" />{sw}
        <div className="note">A template is a list of markers with units and reference ranges. “Use” starts a new bloodwork from it. Enter the reference ranges your laboratory prints on its reports. Values outside the reference range you entered are marked red.</div>
        {rows.length > 1 && sortBar}
        {rows.map((t) => <div key={t.id} data-rid={t.id}><Block b={t} tpl closed={!!closed[t.id]} toggle={() => setClosed({ ...closed, [t.id]: !closed[t.id] })} catalogue={catalogue} onUse={() => newBlood(t)} onSaveTpl={() => {}} /></div>)}
        <div className="toolbar">
          <button className="btn" onClick={async () => { const id = randomId(); await w.saveBloodTpl({ id, created: Date.now(), name: 'New template', items: [] }); reveal(id) }}>+ New template</button>
          {fold(tpls)}
        </div>
      </>
    )
  }
  const rows = sorted(list, (b) => `${b.date}|${pad(b.created)}`, (b) => b.title || 'Bloodwork')
  return (
    <>
      <Ruler title="Blood" />{sw}
      {rows.length > 1 && sortBar}
      {rows.length ? rows.map((b) => <div key={b.id} data-rid={b.id}><Block b={b} closed={!!closed[b.id]} toggle={() => setClosed({ ...closed, [b.id]: !closed[b.id] })} catalogue={catalogue}
        onSaveTpl={async () => { await w.saveBloodTpl({ id: randomId(), created: Date.now(), name: b.title || `Bloodwork ${shortDate(b.date)}`, items: b.items.map((i: Any) => ({ id: randomId(), marker: i.marker, unit: i.unit, lo: i.lo, hi: i.hi })) }); setView('tpl'); toast('Saved as a template.') }} /></div>)
        : <div className="note">No bloodwork yet. Tap + to enter results, from a template or empty.</div>}
      <div className="toolbar"><button className="btn" onClick={() => setNewSheet(true)}>+ New bloodwork</button>{fold(list)}</div>
      {newSheet && (
        <Sheet title="New bloodwork" onClose={() => setNewSheet(false)}>
          <button className="res" onClick={() => newBlood(null)}><span>Empty sheet</span></button>
          {tpls.map((t) => <button key={t.id} className="res" onClick={() => newBlood(t)}><span>{t.name}</span><small>{t.items.length} markers</small></button>)}
          <div style={{ marginTop: 12 }}><button className="btn ghost" onClick={() => setNewSheet(false)}>Close</button></div>
        </Sheet>
      )}
    </>
  )
}

function Block({ b, tpl, closed, toggle, catalogue, onUse, onSaveTpl }: { b: Any; tpl?: boolean; closed: boolean; toggle: () => void; catalogue: () => Any[]; onUse?: () => void; onSaveTpl: () => void }) {
  const w = usePlanWriter()
  const confirm = useConfirm()
  const [pick, setPick] = useState(false)
  const [marker, setMarker] = useState<{ item?: Any; f: Any } | null>(null)
  const scope = useRef<HTMLDivElement>(null)
  const save = (patch: Any) => (tpl ? w.saveBloodTpl({ ...b, ...patch }) : w.saveBlood({ ...b, ...patch }))
  const drag = useDragSort(scope, (id, t) => {
    const it = b.items.find((x: Any) => x.id === id)
    if (!it) return
    const rest = b.items.filter((x: Any) => x.id !== id)
    const i = t.beforeId ? rest.findIndex((x: Any) => x.id === t.beforeId) : rest.length
    rest.splice(i < 0 ? rest.length : i, 0, it)
    save({ items: rest })
  }, '.brow[data-id]')
  const filled = b.items.filter((i: Any) => i.value != null).length, flag = b.items.filter(outOfRef).length
  const head = (
    <div className="sess-h">
      <button className="xbtn tog" aria-label={closed ? 'Expand' : 'Minimise'} aria-expanded={!closed} onClick={toggle}>{closed ? '▸' : '▾'}</button>
      {closed ? (
        <button className="sess-t" onClick={toggle}>
          <b>{tpl ? b.name : b.title || 'Bloodwork'}</b>
          <small>{tpl ? `${b.items.length} marker${b.items.length === 1 ? '' : 's'}${b.preset ? '   preset' : ''}` : `${longDate(b.date)}   ${filled} of ${b.items.length} values${flag ? `   ${flag} outside reference` : ''}`}</small>
        </button>
      ) : tpl ? <TextCommit label="Template name" value={b.name} onCommit={(v) => save({ name: v.trim() || b.name })} />
        : <TextCommit label="Title" placeholder="Title, e.g. Hausarzt Check-up" value={b.title || ''} onCommit={(v) => save({ title: v.trim() })} />}
      {tpl && <button className="btn use" onClick={onUse}>Use</button>}
      {!closed && <button className="xbtn" aria-label={tpl ? 'Delete template' : 'Delete bloodwork'} onClick={() => confirm({
        title: tpl ? 'Delete this template?' : 'Delete this bloodwork?', detail: tpl ? b.name : `${b.title || 'Bloodwork'}, ${shortDate(b.date)}`,
        yes: () => (tpl ? w.deleteBloodTpl(b.id) : w.deleteBlood(b.id)),
      })}>×</button>}
    </div>
  )
  const box = (kids: React.ReactNode) => <div className="sprint" style={{ marginTop: 8, borderLeftColor: 'var(--red)' }}><div className="sheet" ref={scope}>{head}{kids}</div></div>
  if (closed) return box(null)
  return (
    <>
      {box(
        <>
          {!tpl && (
            <div className="it-f" style={{ padding: '0 6px 10px 16px' }}>
              <input type="date" value={b.date} max={today()} aria-label="Date" onChange={(e) => e.target.value && save({ date: e.target.value })} />
              <input type="time" value={b.time || ''} aria-label="Time" onChange={(e) => save({ time: e.target.value || null })} />
              <span style={{ flex: 1, minWidth: 120 }}><TextCommit label="Lab" placeholder="lab or doctor" value={b.lab || ''} onCommit={(v) => save({ lab: v.trim() })} /></span>
            </div>
          )}
          {b.items.length ? b.items.map((i: Any) => (
            <div key={i.id} className={['brow', !tpl && outOfRef(i) && 'oor', drag.dragId === i.id && 'drag', drag.target?.beforeId === i.id && drag.dragId && 'drop-before'].filter(Boolean).join(' ')} data-id={i.id}>
              <button className="grip" aria-label={`Move ${i.marker}`} onPointerDown={(ev) => drag.start(ev, i.id)}>≡</button>
              <button className="bname" aria-label={`Edit ${i.marker}`} onClick={() => setMarker({ item: i, f: { ...i } })}><b>{i.marker}</b><small>{i.unit || ''}{refTxt(i) ? `   ref ${refTxt(i)}` : ''}</small></button>
              {tpl ? <span /> : (
                <span className="row-r"><NumInput step="any" label={`${i.marker} value`} value={i.value ?? null} onCommit={(v) => save({ items: b.items.map((z: Any) => (z.id === i.id ? { ...z, value: v } : z)) })} /><span className="unit">{i.unit || ''}</span></span>
              )}
              <button className="xbtn edit" aria-label={`Edit ${i.marker}`} title="Edit marker" onClick={() => setMarker({ item: i, f: { ...i } })}>✎</button>
              <button className="xbtn" aria-label={`Remove ${i.marker}`} onClick={() => confirm({
                title: `Remove “${i.marker}” from this ${tpl ? 'template' : 'sheet'}?`, detail: !tpl && i.value != null ? `Value ${i.value} ${i.unit || ''}` : '', label: 'Remove',
                yes: () => save({ items: b.items.filter((z: Any) => z.id !== i.id) }),
              })}>×</button>
            </div>
          )) : <div className="empty">No markers yet.</div>}
          {drag.dragId && drag.target && drag.target.beforeId == null && <div className="drop-line" />}
          <div className="block" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, borderTop: '1px solid var(--line)' }}>
            <button className="btn ghost" onClick={() => setPick(true)}>+ Add marker</button>
            {!tpl && b.items.length > 0 && <button className="btn ghost" onClick={onSaveTpl}>Save as template</button>}
          </div>
          {!tpl && <div className="block" style={{ paddingTop: 0 }}><TextCommit label="Note" placeholder="note, e.g. fasted, after training" value={b.note || ''} onCommit={(v) => save({ note: v })} /></div>}
        </>,
      )}
      {pick && <MarkerPick b={b} tpl={tpl} catalogue={catalogue} onClose={() => setPick(false)} onPick={(it) => { save({ items: [...b.items, it] }); setPick(false); reveal(it.id) }} onNew={(name) => { setPick(false); setMarker({ f: { marker: name, unit: '', lo: null, hi: null, value: null } }) }} />}
      {marker && <MarkerEdit b={b} tpl={tpl} item={marker.item} f0={marker.f} onClose={() => setMarker(null)} onSave={(items) => { save({ items }); setMarker(null); if (!marker.item) reveal(items[items.length - 1]?.id) }} />}
    </>
  )
}

function MarkerPick({ b, tpl, catalogue, onClose, onPick, onNew }: { b: Any; tpl?: boolean; catalogue: () => Any[]; onClose: () => void; onPick: (it: Any) => void; onNew: (name: string) => void }) {
  const [q, setQ] = useState('')
  const have = new Set(b.items.map((i: Any) => bkey(i.marker)))
  const all = catalogue(), ql = bkey(q)
  const cat = all.filter((m) => !have.has(bkey(m.name)) && (!ql || bkey(m.name).includes(ql)))
  return (
    <Sheet title="Add marker" onClose={onClose}>
      <input type="search" placeholder="Search or type a new marker" value={q} aria-label="Search markers" onChange={(e) => setQ(e.target.value)} />
      {cat.slice(0, 40).map((m) => (
        <button key={m.name} className="res" onClick={() => onPick({ id: randomId(), marker: m.name, unit: m.unit, lo: m.lo, hi: m.hi, ...(tpl ? {} : { value: null }) })}>
          <span>{m.name}</span><small>{m.unit}{refTxt(m) ? `   ${refTxt(m)}` : ''}</small>
        </button>
      ))}
      {ql && !all.some((m) => bkey(m.name) === ql) && <button className="res" onClick={() => onNew(q.trim())}><span>Create “{q.trim()}”</span><small>new marker with unit and reference</small></button>}
      <div style={{ marginTop: 12 }}><button className="btn ghost" onClick={onClose}>Close</button></div>
    </Sheet>
  )
}

function MarkerEdit({ b, tpl, item, f0, onClose, onSave }: { b: Any; tpl?: boolean; item?: Any; f0: Any; onClose: () => void; onSave: (items: Any[]) => void }) {
  const [f, setF] = useState<Record<string, string>>({ marker: f0.marker ?? '', unit: f0.unit ?? '', value: f0.value == null ? '' : String(f0.value), lo: f0.lo == null ? '' : String(f0.lo), hi: f0.hi == null ? '' : String(f0.hi) })
  const [err, setErr] = useState('')
  const num = (k: string) => { const v = parseFloat(f[k].replace(',', '.')); return isNaN(v) ? null : v }
  const save = () => {
    const name = f.marker.trim()
    if (!name) { setErr('Enter the marker.'); return }
    if (b.items.some((i: Any) => i !== item && bkey(i.marker) === bkey(name))) { setErr(`“${name}” is already on this ${tpl ? 'template' : 'sheet'}.`); return }
    const lo = num('lo'), hi = num('hi')
    if (lo != null && hi != null && lo > hi) { setErr('The lower reference value is above the upper one.'); return }
    const v: Any = { marker: name, unit: f.unit.trim(), lo, hi }
    if (!tpl) v.value = num('value')
    onSave(item ? b.items.map((i: Any) => (i.id === item.id ? { ...i, ...v } : i)) : [...b.items, { id: randomId(), ...v }])
  }
  const field = (k: string, l: string, type = 'number', wide = false) => (
    <label className={wide ? 'wide' : ''}>{l}<input type={type} inputMode={type === 'number' ? 'decimal' : undefined} step="any" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  )
  return (
    <Sheet title={item ? 'Edit marker' : 'New marker'} onClose={onClose}>
      <div className="form2">{field('marker', 'Marker', 'text', true)}{field('unit', 'Unit', 'text')}{!tpl && field('value', 'Value')}{field('lo', 'Reference from')}{field('hi', 'Reference to')}</div>
      <div className="err-line" aria-live="polite">{err}</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}><button className="btn" onClick={save}>Save</button><button className="btn ghost" onClick={onClose}>Cancel</button></div>
    </Sheet>
  )
}

/** All markers of the app: from results, templates, presets and the stored catalogue */
function MarkerList({ S, catalogue }: { S: Any; catalogue: () => Any[] }) {
  const [q, setQ] = useState('')
  const [ed, setEd] = useState<Any | null>(null)
  const use = (name: string) => {
    const k = bkey(name)
    return { r: (S.blood as Any[]).filter((b) => b.items.some((i: Any) => bkey(i.marker) === k)).length, t: (S.bloodTpls as Any[]).filter((t) => t.items.some((i: Any) => bkey(i.marker) === k)).length }
  }
  const ql = bkey(q)
  const rows = catalogue().filter((m) => !ql || bkey(m.name).includes(ql)).sort((a, b) => a.name.localeCompare(b.name, 'en'))
  return (
    <>
      <div className="toolbar" style={{ paddingTop: 0 }}>
        <input type="search" placeholder="Search markers" aria-label="Search markers" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} />
        <button className="btn" onClick={() => setEd({ name: q.trim(), unit: '', lo: null, hi: null, isNew: true })}>+ New marker</button>
      </div>
      <div className="sheet">
        {rows.length ? rows.map((m) => {
          const u = use(m.name)
          const where = [u.r ? `${u.r} result${u.r === 1 ? '' : 's'}` : '', u.t ? `${u.t} template${u.t === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ') || 'not used yet'
          return (
            <button key={m.name} className="mk-row" data-rid={`mk:${bkey(m.name)}`} onClick={() => setEd({ ...m })} aria-label={`Edit ${m.name}`}>
              <span><b>{m.name}</b><small>{[m.unit, refTxt(m) ? `ref ${refTxt(m)}` : '', where].filter(Boolean).join('   ')}</small></span>
              <span className="mk-edit" aria-hidden="true">✎</span>
            </button>
          )
        }) : <div className="empty">No marker matches.</div>}
      </div>
      {ed && <MarkerCatalogEdit m={ed} S={S} usage={ed.isNew ? { r: 0, t: 0 } : use(ed.name)} all={catalogue()} onClose={() => setEd(null)} />}
    </>
  )
}

function MarkerCatalogEdit({ m, S, usage, all, onClose }: { m: Any; S: Any; usage: { r: number; t: number }; all: Any[]; onClose: () => void }) {
  const w = usePlanWriter()
  const [f, setF] = useState({ name: m.name ?? '', unit: m.unit ?? '', lo: m.lo == null ? '' : String(m.lo), hi: m.hi == null ? '' : String(m.hi) })
  const [toTpl, setToTpl] = useState(usage.t > 0)
  const [toRes, setToRes] = useState(false)
  const [err, setErr] = useState('')
  const num = (v: string) => { const x = parseFloat(v.replace(',', '.')); return isNaN(x) ? null : x }
  const save = async () => {
    const name = f.name.trim(), unit = f.unit.trim(), lo = num(f.lo), hi = num(f.hi)
    if (!name) { setErr('Enter the marker.'); return }
    if (lo != null && hi != null && lo > hi) { setErr('The lower reference value is above the upper one.'); return }
    const oldK = bkey(m.name ?? ''), newK = bkey(name)
    if (newK !== oldK && all.some((x) => bkey(x.name) === newK)) { setErr(`“${name}” already exists. Choose another name.`); return }
    const rid = m.rid ?? (S.bloodMarkers || []).find((x: Any) => bkey(x.name) === oldK)?.id
    await w.saveBloodMarker({ id: rid, name, unit, lo, hi })
    if (!m.isNew && toTpl) for (const t of S.bloodTpls as Any[]) {
      if (!t.items.some((i: Any) => bkey(i.marker) === oldK)) continue
      await w.saveBloodTpl({ ...t, items: t.items.map((i: Any) => (bkey(i.marker) === oldK ? { ...i, marker: name, unit, lo, hi } : i)) })
    }
    if (!m.isNew && toRes) for (const b of S.blood as Any[]) {
      if (!b.items.some((i: Any) => bkey(i.marker) === oldK)) continue
      // values and units stay as measured; only name and reference range follow
      await w.saveBlood({ ...b, items: b.items.map((i: Any) => (bkey(i.marker) === oldK ? { ...i, marker: name, lo, hi } : i)) })
    }
    toast(m.isNew ? `“${name}” added.` : 'Marker saved.')
    onClose()
    reveal(`mk:${newK}`)
  }
  const field = (k: 'name' | 'unit' | 'lo' | 'hi', l: string, type = 'number', wide = false) => (
    <label className={wide ? 'wide' : ''}>{l}<input type={type} inputMode={type === 'number' ? 'decimal' : undefined} step="any" value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setErr('') }} /></label>
  )
  return (
    <Sheet title={m.isNew ? 'New marker' : 'Edit marker'} onClose={onClose}>
      <div className="form2">{field('name', 'Name', 'text', true)}{field('unit', 'Unit', 'text')}{field('lo', 'Reference from')}{field('hi', 'Reference to')}</div>
      {!m.isNew && (usage.t > 0 || usage.r > 0) && (
        <>
          <span className="lab" style={{ marginTop: 12 }}>Apply the change to</span>
          {usage.t > 0 && (
            <label className="mk-apply"><input type="checkbox" checked={toTpl} onChange={(e) => setToTpl(e.target.checked)} />
              <span>{usage.t} template{usage.t === 1 ? '' : 's'}<small>future sheets from {usage.t === 1 ? 'it' : 'them'} use the new values</small></span></label>
          )}
          {usage.r > 0 && (
            <label className="mk-apply"><input type="checkbox" checked={toRes} onChange={(e) => setToRes(e.target.checked)} />
              <span>{usage.r} past result{usage.r === 1 ? '' : 's'}<small>name and reference range only; values and units stay as measured</small></span></label>
          )}
        </>
      )}
      <div className="err-line" style={{ minHeight: 18 }} aria-live="polite">{err}</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 6 }}><button className="btn" onClick={save}>Save</button><button className="btn ghost" onClick={onClose}>Cancel</button></div>
    </Sheet>
  )
}
