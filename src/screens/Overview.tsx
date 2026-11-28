// Overview: one row per day with data, any columns, filters, sorting, statistics, saved views, CSV.
// Built for a desktop screen.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sheet, toast, useConfirm } from '../components/Sheet'
import * as E from '../engine'
import { DEFAULT_VIEW, useOverviewStore, type ColFilter, type OverviewState } from '../data/overviewStore'
import { useDayWriter } from '../data/dayStore'
import { useFoodWriter } from '../data/foodStore'
import { useDate } from '../state/DateContext'
import { VALUE_KEY_MAP } from '../day/config'
import { MEALS } from '../food/config'
import { WD, fmtAdaptive, parse, today } from '../lib/dates'
import { downloadBlob } from '../lib/download'

type Any = Record<string, any>
interface Col { id: string; label: string; unit: string; g: string; kind: 'num' | 'text' | 'date'; get: (d: string) => any }

const show = (c: Col, v: any) => (v == null || v === '' ? '' : c.kind === 'num' ? fmtAdaptive(v) : String(v))
const median = (a: number[]) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

export function Overview() {
  const S = E.useEngineState()
  const store = useOverviewStore()
  const [st, setSt] = useState<OverviewState | null>(null)
  const [pick, setPick] = useState(false)
  const [edit, setEdit] = useState(false)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const anchor = useRef<string | null>(null)
  const [liveW, setLiveW] = useState<Record<string, number>>({})
  const resizing = useRef(false)
  const confirm = useConfirm()
  const nav = useNavigate()
  const { setDate } = useDate()

  // start from the last view (synced); save changes shortly after they happen
  useEffect(() => { if (st == null && store.loaded) setSt(store.last ?? DEFAULT_VIEW) }, [store.loaded])
  const timer = useRef<number | undefined>(undefined)
  const update = (patch: Partial<OverviewState>) => {
    setSt((cur) => {
      const n = { ...(cur ?? DEFAULT_VIEW), ...patch }
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => { store.saveLast(n) }, 800)
      return n
    })
  }

  // all columns: the date, text columns, and every analysis variable
  const cols: Col[] = useMemo(() => {
    if (!S) return []
    E.setEngineState(S)
    const day = (d: string) => S.days[d] || {}
    const base: Col[] = [
      { id: 'weekday', label: 'Weekday', unit: '', g: 'Day', kind: 'text', get: (d) => WD[parse(d).getDay()] },
      { id: 'tags', label: 'Day tags', unit: '', g: 'Day', kind: 'text', get: (d) => (day(d).tags || []).join(', ') },
      { id: 'training', label: 'Training', unit: '', g: 'Day', kind: 'text', get: (d) => (day(d).sport || []).join(', ') },
      { id: 'comment', label: 'Comment', unit: '', g: 'Day', kind: 'text', get: (d) => day(d).comment || '' },
    ]
    const vars: Col[] = E.anaVars(S).filter((v: Any) => !v.id.startsWith('tag_')).map((v: Any) => ({ id: v.id, label: v.label, unit: v.unit || '', g: v.g, kind: 'num' as const, get: v.fn }))
    return [...base, ...vars]
  }, [S])
  const byId = useMemo(() => Object.fromEntries(cols.map((c) => [c.id, c])), [cols])
  const DATE: Col = { id: 'date', label: 'Date', unit: '', g: 'Day', kind: 'date', get: (d) => d }

  const days: string[] = useMemo(() => {
    if (!S) return []
    const t = today()
    return [...new Set([...Object.keys(S.days), ...Object.keys(S.log), ...Object.keys(S.sessions), ...Object.keys(S.suppLog || {})])]
      .filter((d) => d <= t && ((S.days[d] && E.hasData(d)) || (S.log[d] || []).length || (S.sessions[d] || []).length || (S.suppLog?.[d] || []).length)).sort()
  }, [S])

  const view = st ?? DEFAULT_VIEW
  const shown: Col[] = [DATE, ...view.cols.map((id) => byId[id]).filter(Boolean)]

  // values for every column in use (shown, filtered or sorted)
  const table = useMemo(() => {
    if (!S) return null
    E.setEngineState(S)
    const need = new Set([...shown.map((c) => c.id), ...Object.keys(view.filters), view.sort?.col].filter(Boolean) as string[])
    const use = [DATE, ...cols].filter((c) => need.has(c.id))
    return days.map((d) => { const r: Any = { d }; for (const c of use) { const v = c.get(d); r[c.id] = v == null || (typeof v === 'number' && !isFinite(v)) ? null : v } return r })
  }, [S, days, cols, view.cols.join(), Object.keys(view.filters).join(), view.sort?.col])

  const rows = useMemo(() => {
    if (!table) return []
    const q = view.search.trim().toLowerCase()
    let out = table.filter((r) => {
      for (const [id, f] of Object.entries(view.filters)) {
        const c = id === 'date' ? DATE : byId[id]; if (!c) continue
        const v = r[id]
        if (c.kind === 'date') { if ((f.from && v < f.from) || (f.to && v > f.to)) return false; continue }
        if (c.kind === 'text') { if (f.text && !String(v ?? '').toLowerCase().includes(f.text.toLowerCase())) return false; continue }
        if (!f.op) continue
        const a = f.a ?? null, b = f.b ?? null
        if (f.op === 'lt' && a != null && !(v != null && v < a)) return false
        if (f.op === 'gt' && a != null && !(v != null && v > a)) return false
        if (f.op === 'between' && (a != null || b != null) && !(v != null && (a == null || v >= a) && (b == null || v <= b))) return false
      }
      if (q && !shown.some((c) => show(c, r[c.id]).toLowerCase().includes(q))) return false
      return true
    })
    if (view.sort) {
      const { col, dir } = view.sort, m = dir === 'asc' ? 1 : -1
      out = out.slice().sort((x, y) => {
        const a = x[col], b = y[col]
        if (a == null && b == null) return 0
        if (a == null) return 1          // empty cells always last
        if (b == null) return -1
        return m * (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'de'))
      })
    }
    return out
  }, [table, view.filters, view.sort, view.search, view.cols.join()])

  if (!S || !st) return <div className="note">Loading…</div>

  const setFilter = (id: string, f: ColFilter | null) => {
    const n = { ...view.filters }
    if (f == null) delete n[id]; else n[id] = f
    update({ filters: n })
  }
  const toggleSort = (id: string) => {
    const s = view.sort
    update({ sort: !s || s.col !== id ? { col: id, dir: 'asc' } : s.dir === 'asc' ? { col: id, dir: 'desc' } : null })
  }
  const move = (from: string, to: string) => {
    if (from === to) return
    const a = view.cols.filter((x) => x !== from), i = a.indexOf(to)
    a.splice(i < 0 ? a.length : i, 0, from)
    update({ cols: a })
  }
  const exportCsv = () => {
    const cell = (v: any) => { if (v == null) return ''; const s = typeof v === 'number' ? String(Math.round(v * 10000) / 10000) : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
    const head = shown.map((c) => c.label + (c.unit ? ` (${c.unit})` : ''))
    const body = rows.map((r) => shown.map((c) => cell(r[c.id])).join(','))
    const blob = new Blob(['\uFEFF' + [head.map(cell).join(','), ...body].join('\r\n') + '\r\n'], { type: 'text/csv' })
    downloadBlob(blob, `overview-${today()}.csv`)
    toast(`${rows.length} rows exported.`)
  }
  const W = (c: Col) => liveW[c.id] ?? view.widths?.[c.id] ?? (c.id === 'date' ? 150 : c.kind === 'text' ? 180 : 110)
  const startResize = (e: React.PointerEvent, c: Col) => {
    e.preventDefault(); e.stopPropagation()
    resizing.current = true
    const x0 = e.clientX, w0 = W(c), width = (x: number) => Math.max(60, Math.round(w0 + x - x0))
    const mv = (ev: PointerEvent) => setLiveW({ [c.id]: width(ev.clientX) })
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up)
      setLiveW({}); update({ widths: { ...(view.widths || {}), [c.id]: width(ev.clientX) } })
      setTimeout(() => { resizing.current = false }, 0)
    }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
  }
  const resetWidth = (c: Col) => { const w = { ...(view.widths || {}) }; delete w[c.id]; update({ widths: w }) }
  // row selection: click a box; Shift+click selects the range from the last click
  const pickRow = (d: string, shift: boolean) => {
    const n = new Set(sel)
    if (shift && anchor.current) {
      const i = rows.findIndex((r) => r.d === anchor.current), j = rows.findIndex((r) => r.d === d)
      if (i >= 0 && j >= 0) { const on = !sel.has(d); for (let k = Math.min(i, j); k <= Math.max(i, j); k++) on ? n.add(rows[k].d) : n.delete(rows[k].d) }
    } else if (n.has(d)) n.delete(d)
    else n.add(d)
    anchor.current = d
    setSel(n)
  }
  const selRows = rows.filter((r) => sel.has(r.d))
  const statRows = selRows.length ? selRows : rows
  const allOn = rows.length > 0 && selRows.length === rows.length
  const total = 34 + shown.reduce((t, c) => t + W(c), 0) + 44

  const toggleEdit = () => {
    if (edit) { setEdit(false); return }
    confirm({ title: 'Switch on edit mode?', label: 'OK', detail: 'In edit mode, changes to cells are written directly to your data and synced to all your devices. Calculated columns cannot be edited.', yes: () => setEdit(true) })
  }

  return (
    <div className="ov">
      <div className="ov-bar">
        <h1>Overview</h1>
        <input type="search" className="ov-search" placeholder="Search all visible columns" aria-label="Search" value={view.search} onChange={(e) => update({ search: e.target.value })} />
        <button className="btn ghost" onClick={() => setPick(true)}>Columns ({view.cols.length})</button>
        <Views st={view} onOpen={(s) => { setSt(s); store.saveLast(s) }} />
        {Object.keys(view.filters).length > 0 && <button className="btn ghost" onClick={() => update({ filters: {} })}>Clear filters</button>}
        <button className="btn ghost" onClick={exportCsv}>Export CSV</button>
        <button className={edit ? 'btn ov-editon' : 'btn ghost'} aria-pressed={edit} onClick={toggleEdit}>{edit ? 'Edit mode: on' : 'Edit mode'}</button>
        <span className="ov-count">
          {selRows.length ? <>{selRows.length} selected <button className="ov-link" onClick={() => setSel(new Set())}>clear</button>   </> : null}
          {rows.length} of {days.length} days
        </span>
      </div>
      {edit && <div className="ov-warn" role="alert">Edit mode is on. Changes are saved immediately and synced. Grey columns are calculated and cannot be edited.</div>}
      <div className="ov-scroll">
        <table className="ov-t" style={{ width: total }}>
          <colgroup>
            <col style={{ width: 34 }} />
            {shown.map((c) => <col key={c.id} style={{ width: W(c) }} />)}
            <col style={{ width: 44 }} />
          </colgroup>
          <thead>
            <tr>
              <th className="ov-sel"><input type="checkbox" aria-label="Select all rows shown" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(rows.map((r) => r.d)))} /></th>
              {shown.map((c) => (
                <th key={c.id} draggable={c.id !== 'date'} className={c.kind === 'num' ? 'n' : ''}
                  onDragStart={(e) => { if (resizing.current) { e.preventDefault(); return } e.dataTransfer.setData('text/plain', c.id) }}
                  onDragOver={(e) => { if (c.id !== 'date') e.preventDefault() }}
                  onDrop={(e) => { e.preventDefault(); move(e.dataTransfer.getData('text/plain'), c.id) }}>
                  <div className="ov-h">
                    <button className="ov-sort" title={`${c.label}${c.unit ? ` (${c.unit})` : ''}: click to sort, drag the header to move`} onClick={() => toggleSort(c.id)}>
                      {c.label}{c.unit ? <small> {c.unit}</small> : null}
                      <span className="ov-arrow">{view.sort?.col === c.id ? (view.sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</span>
                    </button>
                    {c.id !== 'date' && <button className="ov-x" aria-label={`Remove column ${c.label}`} onClick={() => { update({ cols: view.cols.filter((x) => x !== c.id) }); setFilter(c.id, null) }}>×</button>}
                  </div>
                  <div className="ov-rs" title="Drag to resize, double-click to reset" onPointerDown={(e) => startResize(e, c)} onDoubleClick={() => resetWidth(c)} />
                </th>
              ))}
              <th className="ov-add"><button aria-label="Add columns" title="Add columns" onClick={() => setPick(true)}>+</button></th>
            </tr>
            <tr className="ov-f">
              <th />
              {shown.map((c) => <th key={c.id}><FilterCell c={c} f={view.filters[c.id]} set={(f) => setFilter(c.id, f)} /></th>)}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.d} className={sel.has(r.d) ? 'on' : undefined}>
                <td className="ov-sel"><input type="checkbox" aria-label={`Select ${r.d}`} checked={sel.has(r.d)} onChange={() => {}} onClick={(e) => pickRow(r.d, e.shiftKey)} /></td>
                {shown.map((c) => c.id === 'date'
                  ? <td key="date"><button className="ov-date" title="Open this day" onClick={() => { setDate(r.d); nav('/') }}>{r.d}</button></td>
                  : <Cell key={c.id} c={c} d={r.d} v={r[c.id]} edit={edit} />)}
                <td />
              </tr>
            ))}
          </tbody>
          <tfoot>
            {(['Mean', 'Median', 'Count'] as const).map((k) => (
              <tr key={k}>
                <th />
                {shown.map((c, i) => {
                  if (i === 0) return <th key="l">{k}{selRows.length ? <small> selected</small> : null}</th>
                  const vals = statRows.map((r) => r[c.id]).filter((v) => v != null && v !== '')
                  if (k === 'Count') return <td key={c.id} className="n">{vals.length}</td>
                  if (c.kind !== 'num' || !vals.length) return <td key={c.id} />
                  const v = k === 'Mean' ? vals.reduce((a: number, b: number) => a + b, 0) / vals.length : median(vals)
                  return <td key={c.id} className="n">{v == null ? '' : fmtAdaptive(v)}</td>
                })}
                <td />
              </tr>
            ))}
          </tfoot>
        </table>
      </div>
      {pick && <ColumnPicker cols={cols} sel={view.cols} onClose={() => setPick(false)} set={(a) => update({ cols: a })} />}
    </div>
  )
}

function FilterCell({ c, f, set }: { c: Col; f?: ColFilter; set: (f: ColFilter | null) => void }) {
  const clean = (x: ColFilter) => (Object.values(x).some((v) => v != null && v !== '') ? x : null)
  const num = (s: string) => { const v = parseFloat(s.replace(',', '.')); return isNaN(v) ? null : v }
  if (c.kind === 'date') return (
    <div className="ov-fd">
      <input type="date" aria-label="From" value={f?.from ?? ''} onChange={(e) => set(clean({ ...f, from: e.target.value || undefined }))} />
      <input type="date" aria-label="To" value={f?.to ?? ''} onChange={(e) => set(clean({ ...f, to: e.target.value || undefined }))} />
    </div>
  )
  if (c.kind === 'text') return <input className="ov-fi" placeholder="contains" aria-label={`Filter ${c.label}`} value={f?.text ?? ''} onChange={(e) => set(clean({ text: e.target.value || undefined }))} />
  const op = f?.op ?? ''
  return (
    <div className="ov-fn">
      <select aria-label={`Condition for ${c.label}`} value={op} onChange={(e) => set(e.target.value ? { ...f, op: e.target.value as ColFilter['op'] } : null)}>
        <option value="">all</option><option value="lt">&lt;</option><option value="gt">&gt;</option><option value="between">range</option>
      </select>
      {op && <input key={`a${op}`} aria-label="Value" placeholder={op === 'between' ? 'from' : ''} defaultValue={f?.a ?? ''} onBlur={(e) => set({ ...f, op: f!.op, a: num(e.target.value) })} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />}
      {op === 'between' && <input key="b" aria-label="To" placeholder="to" defaultValue={f?.b ?? ''} onBlur={(e) => set({ ...f, op: 'between', b: num(e.target.value) })} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />}
    </div>
  )
}

// entered values that can be edited in the table; everything else is calculated
function useEditors() {
  const w = useDayWriter(), fw = useFoodWriter()
  const metric = (key: string) => (d: string, v: any) => w.setMetric(d, key, { value_number: v })
  const m: Record<string, (d: string, v: any) => any> = {
    weight: (d, v) => w.setDayLog(d, { weight_kg: v }),
    pal: (d, v) => w.setDayLog(d, { activity_factor: v, activity_factor_source: v == null ? null : 'manual' }),
    steps: (d, v) => w.setMetric(d, 'steps', { value_number: v == null ? null : Math.round(v) }),
    kcal_device: (d, v) => w.setMetric(d, 'kcal_device', { value_number: v == null ? null : Math.round(v) }),
    sl_q: (d, v) => w.setSleep(d, { quality: v == null ? null : Math.max(1, Math.min(5, Math.round(v))) }),
    act: metric('activation'), tone: metric('valence'),
    comment: (d, v) => w.setDayLog(d, { comment: v || null }),
  }
  for (const [proto, key] of Object.entries(VALUE_KEY_MAP)) if (!m[proto]) m[proto] = metric(key)
  for (const [meal] of MEALS) m[`bgpre_${meal}`] = (d, v) => fw.setMealGlucose(d, meal, v)
  return m
}

function Cell({ c, d, v, edit }: { c: Col; d: string; v: any; edit: boolean }) {
  const ed = useEditors()
  const can = edit && !!ed[c.id]
  const cls = [c.kind === 'num' ? 'n' : '', edit && !can ? 'ro' : ''].filter(Boolean).join(' ')
  if (!can) return <td className={cls} title={c.kind === 'text' ? String(v ?? '') : undefined}>{show(c, v)}</td>
  const commit = (s: string) => {
    if (c.kind === 'text') { if (s !== (v ?? '')) ed[c.id](d, s.trim()); return }
    const n = s.trim() === '' ? null : parseFloat(s.replace(',', '.'))
    if (n != null && isNaN(n)) { toast('Not a number.'); return }
    if (n !== (v ?? null)) ed[c.id](d, n)
  }
  return (
    <td className={cls + ' ed'}>
      <input key={`${d}:${v}`} defaultValue={v ?? ''} aria-label={`${c.label} on ${d}`} inputMode={c.kind === 'num' ? 'decimal' : undefined}
        onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { (e.target as HTMLInputElement).value = v ?? ''; (e.target as HTMLInputElement).blur() } }} />
    </td>
  )
}

function ColumnPicker({ cols, sel, set, onClose }: { cols: Col[]; sel: string[]; set: (a: string[]) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const groups = [...new Set(cols.map((c) => c.g))]
  const ql = q.trim().toLowerCase()
  const toggle = (id: string) => set(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id])
  return (
    <Sheet title="Columns" onClose={onClose} className="ov-pick">
      <input type="search" placeholder="Search columns" aria-label="Search columns" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <div className="ov-pick-list">
        {groups.map((g) => {
          const list = cols.filter((c) => c.g === g && (!ql || `${c.label} ${c.unit} ${g}`.toLowerCase().includes(ql)))
          if (!list.length) return null
          return (
            <div key={g}>
              <h3>{g}</h3>
              {list.map((c) => (
                <label key={c.id} className="ov-pick-row">
                  <input type="checkbox" checked={sel.includes(c.id)} onChange={() => toggle(c.id)} />
                  <span>{c.label}{c.unit ? <small> {c.unit}</small> : null}</span>
                </label>
              ))}
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn" onClick={onClose}>Done</button>
        <button className="btn ghost" onClick={() => set([])}>Remove all</button>
      </div>
    </Sheet>
  )
}

function Views({ st, onOpen }: { st: OverviewState; onOpen: (s: OverviewState) => void }) {
  const store = useOverviewStore()
  const confirm = useConfirm()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const save = async () => {
    const n = name.trim()
    if (!n) { toast('Enter a name.'); return }
    const same = store.views.find((v) => v.name.toLowerCase() === n.toLowerCase())
    if (same) confirm({ title: `Replace the view “${same.name}”?`, label: 'Replace', yes: async () => { await store.saveView(same.name, st, same.id); toast('View replaced.'); setName('') } })
    else { await store.saveView(n, st); toast(`Saved as “${n}”.`); setName('') }
  }
  return (
    <>
      <button className="btn ghost" onClick={() => setOpen(true)}>Views{store.views.length ? ` (${store.views.length})` : ''}</button>
      {open && (
        <Sheet title="Views" onClose={() => setOpen(false)}>
          <div className="ov-save">
            <input placeholder="Name, e.g. Diet or Nicotine" aria-label="Name of the view" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save() }} />
            <button className="btn" onClick={save}>Save selection as …</button>
          </div>
          <p className="note" style={{ padding: '6px 0' }}>A view keeps the columns, their order, sorting, filters and search. The table always opens with your last view.</p>
          {store.views.length ? store.views.map((v) => (
            <div key={v.id} className="ov-view">
              <button className="res" onClick={() => { onOpen(v.state); setOpen(false) }}><span>{v.name}</span><small>{v.state.cols.length} columns</small></button>
              <button className="xbtn" aria-label={`Delete view ${v.name}`} onClick={() => confirm({ title: `Delete the view “${v.name}”?`, detail: 'Only the saved selection is deleted, not any data.', yes: () => store.deleteView(v.id) })}>×</button>
            </div>
          )) : <div className="empty">No saved views yet.</div>}
          <div style={{ marginTop: 12 }}><button className="btn ghost" onClick={() => setOpen(false)}>Close</button></div>
        </Sheet>
      )}
    </>
  )
}
