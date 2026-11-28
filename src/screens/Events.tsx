import { useRef, useState } from 'react'
import { reveal } from '../lib/reveal'
import { CustomEventSheet } from './CustomEventSheet'
import { defToCfg, useCustomDefs, type CustomDef } from '../data/customEvents'
import { useDragSort } from '../components/useDrag'
import { Ruler } from '../components/Ruler'
import { Chip, Section, useUi } from '../components/ui'
import { Sheet, toast, useConfirm } from '../components/Sheet'
import { useDate } from '../state/DateContext'
import { uiGet, uiSet, useDay, useDayWriter, type DayData } from '../data/dayStore'
import { useHidden } from '../day/visibility'
import { ASHRAE, choiceLabel, EVENTS, isCigarette, PREF, type EventCfg } from '../day/config'
import { fmt, fmtAuto, nowHM, num, shortDate, today } from '../lib/dates'
import type { TrackedRecord } from '../data/types'
import { bevList, caffeineTotal, useFoodLog, useFoodWriter, useFoods, type FoodRec } from '../data/foodStore'
import { sizesFor } from '../food/config'

type P = Record<string, unknown>

const thermTxt = (p: P) => {
  const l = num(p.level_value), pr = num(p.preference)
  return [
    l != null ? `${l > 0 ? '+' : l < 0 ? '−' : ''}${Math.abs(l)} ${ASHRAE.find((x) => x[0] === l)?.[1] ?? ''}` : null,
    pr != null ? PREF.find((x) => x[0] === pr)?.[1] : null,
  ].filter(Boolean).join(', ')
}
function evText(cfg: EventCfg, p: P) {
  if (cfg.thermal) return [thermTxt(p), p.comment, p.time].filter(Boolean).join('  ')
  const l = num(p.level_value), a = num(p.amount), d = num(p.duration_min)
  return [
    cfg.labels ? choiceLabel(cfg, p.option as string) : p.option,
    l != null && cfg.levels ? [cfg.levels[l - 1], p.level_label ?? cfg.hints?.[l - 1] ?? ''].filter(Boolean).join(' ') : null,
    a != null ? `${fmtAuto(a)} ${p.unit ?? cfg.amount?.unit ?? ''}` : null,
    d != null ? `${fmtAuto(d)} min` : null,
    p.cold_level, p.temperature,
    cfg.bg && num(p.bg_mmol) != null ? `BG ${fmtAuto(num(p.bg_mmol)!)} mmol/L` : null,
    cfg.note ? p.comment : null,
    p.time,
  ].filter(Boolean).join('  ')
}

const cafTxt = (p: P) => [p.bev_name, num(p.volume_ml) != null ? `${fmt(num(p.volume_ml))} ml` : null,
  num(p.amount) != null ? `${fmt(num(p.amount))} mg${p.is_estimate ? ' (est.)' : ''}` : null].filter(Boolean).join('  ')

function ThermGrid({ cur, pick }: { cur?: { l: number | null; pr: number | null }; pick: (l: number, pr: number) => void }) {
  return (
    <div className="tgrid" role="grid" aria-label="Thermal sensation and preference">
      <span />
      {ASHRAE.map(([v]) => <span key={v} className="tg-x">{(v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v)}</span>)}
      {PREF.map(([p, pl]) => [
        <span key={`y${p}`} className="tg-y">{pl}</span>,
        ...ASHRAE.map(([v, l]) => (
          <button key={`${p}:${v}`} className={['tg-c', cur && cur.l === v && cur.pr === p && 'on', v === 0 && p === 0 && 'mid'].filter(Boolean).join(' ')}
            aria-label={`${l}, ${pl}`} onClick={() => pick(v, p)} />
        )),
      ])}
      <span />
      <span className="tg-l" style={{ gridColumn: '2/5' }}>← cold</span>
      <span className="tg-l" style={{ gridColumn: '6/9', textAlign: 'right' }}>hot →</span>
    </div>
  )
}

function EventBlock({ cfg, x, open, setOpen, grip, onEditDef, dragging }: { cfg: EventCfg; x: DayData; open: boolean; setOpen: (o: boolean) => void; grip?: React.ReactNode; onEditDef?: () => void; dragging?: string }) {
  const { date } = useDate()
  const w = useDayWriter()
  const confirm = useConfirm()
  const fw = useFoodWriter()
  const [edit, setEdit] = useState<TrackedRecord | null>(null)
  const list = x.events[cfg.key] || []
  return (
    <div className={['ev', dragging].filter(Boolean).join(' ')} data-id={`ev:${cfg.key}`}>
      <div className="ev-top">
        {grip}
        <div className="ev-name">{cfg.name}{list.length ? <b>{list.length}×</b> : null}
          {onEditDef && <button className="ev-def" aria-label={`Change the event ${cfg.name}`} title="Change this custom event" onClick={onEditDef}>✎</button>}
          {cfg.custom && <CustomTotal cfg={cfg} list={list} />}{cfg.bev ? <CafTotal list={list} /> : null}{cfg.key === 'nicotine' ? <NicTotal list={list} /> : null}</div>
        <button className={open ? 'plus open' : 'plus'} aria-label={`Add ${cfg.name}`} onClick={() => { if (!open) reveal(`form-${cfg.key}`, { block: 'nearest' }); setOpen(!open) }}>{open ? '×' : '+'}</button>
      </div>
      {list.length > 0 && (
        <div className="ev-list">
          {list.map((r, i) => (
            <span key={r.id} className="pill">
              <em>{i + 1}</em>
              <button className="pill-t" aria-label={`Change this ${cfg.name} entry`} onClick={() => setEdit(r)}>
                {cfg.bev ? [cafTxt(r.payload), r.payload.time].filter(Boolean).join('  ') : evText(cfg, r.payload)}
              </button>
              <button aria-label="Delete entry"
                onClick={() => confirm({
                  title: `Delete this ${cfg.name.toLowerCase()} entry?`,
                  detail: cfg.bev ? [cafTxt(r.payload), r.payload.time, r.payload.food_log_id ? 'The matching food entry is removed too.' : null].filter(Boolean).join('  ') : evText(cfg, r.payload),
                  yes: () => (cfg.bev ? fw.deleteCaffeine(r) : w.deleteEvent(r)),
                })}>×</button>
            </span>
          ))}
        </div>
      )}
      {open && (cfg.bev ? <CafForm date={date} onDone={() => setOpen(false)} /> : <EventForm cfg={cfg} date={date} onDone={() => setOpen(false)} />)}
      {edit && (cfg.bev ? <CafEdit rec={edit} onClose={() => setEdit(null)} /> : <EventEdit cfg={cfg} rec={edit} onClose={() => setEdit(null)} />)}
    </div>
  )
}

function EventForm({ cfg, date, onDone }: { cfg: EventCfg; date: string; onDone: () => void }) {
  const w = useDayWriter()
  const last = uiGet<Record<string, number | string | null>>(`last.${cfg.key}`, {})
  const [time, setTime] = useState(date === today() ? nowHM() : '')
  const [evDate, setEvDate] = useState(date)
  const [choice, setChoice] = useState<string | null>(cfg.choices ? (typeof last._c === 'string' && cfg.choices.includes(last._c) ? last._c : cfg.choices[0]) : null)
  // types with a convention value (cigarettes, pouch) always start from it; the others start from the last value used
  const dflt = (c: string | null) => (c && cfg.amount?.defaults?.[c] != null ? String(cfg.amount.defaults[c]) : c && last[c] != null ? String(last[c]) : '')
  const [amount, setAmount] = useState(cfg.amount?.remember ? dflt(choice) : '')
  const [dur, setDur] = useState('')
  const [bg, setBg] = useState('')
  const [note, setNote] = useState('')
  const [cold, setCold] = useState<string | null>(null)
  const [temp, setTemp] = useState('')
  const add = (level: number | null, pref?: number) => {
    const d = dur === '' ? null : parseFloat(dur.replace(',', '.'))
    if (cfg.duration && !(d != null && d > 0)) { toast('Enter the duration.'); return }
    const a = amount === '' ? null : parseFloat(amount.replace(',', '.'))
    const amt = a == null || isNaN(a) ? null : a
    if (cfg.amount?.required && amt == null) { toast(`Enter the ${cfg.amount.label}.`); return }
    const g = bg === '' ? null : parseFloat(bg.replace(',', '.'))
    const bgv = g == null || isNaN(g) || g <= 0 ? null : g
    if (cfg.amount?.remember && choice) uiSet(`last.${cfg.key}`, { ...last, _c: choice, [choice]: amt })
    const target = cfg.dateField && evDate ? evDate : date
    if (target > today()) { toast('Choose a date that is not in the future.'); return }
    if (target !== date) toast(`Added to ${shortDate(target)}.`)
    w.addEvent(target, cfg.key, {
      time: cfg.time ? time || null : null,
      level_value: level,
      option: choice,
      duration_min: cfg.duration ? d : null,
      amount: amt,
      ...(cfg.thermal ? { preference: pref ?? null, comment: note.trim() || null } : {}),
      ...(cfg.cold ? { cold_level: cold, temperature: temp.trim() || null } : {}),
      ...(cfg.bg ? { bg_mmol: bgv } : {}),
      ...(cfg.note ? { comment: note.trim() || null } : {}),
      ...(cfg.custom ? { def_name: cfg.custom.name, unit: cfg.custom.measure === 'amount' ? cfg.custom.unit : null, level_label: level != null ? cfg.custom.labels[level - 1] : null } : {}),
    })
    onDone()
  }
  return (
    <div className="ev-form" data-rid={`form-${cfg.key}`}>
      {cfg.dateField && <input type="date" value={evDate} max={today()} aria-label="Date" onChange={(e) => setEvDate(e.target.value)} />}
      {cfg.time && <input type="time" value={time} aria-label="Time" onChange={(e) => setTime(e.target.value)} />}
      {cfg.custom && cfg.levels && cfg.duration && <input type="number" inputMode="decimal" step="0.5" placeholder="min" aria-label="Duration in minutes" value={dur} onChange={(e) => setDur(e.target.value)} />}
      {cfg.custom && cfg.levels && cfg.note && <input type="text" placeholder="note, optional" aria-label="Note" maxLength={300} style={{ flex: 1, minWidth: 140 }} value={note} onChange={(e) => setNote(e.target.value)} />}
      {cfg.custom && cfg.levels && <span className="note" style={{ padding: 0, width: '100%' }}>Tap a level to add the entry.</span>}
      {cfg.choices && (
        <div className="chips">
          {cfg.choices.map((c) => (
            <Chip key={c} on={c === choice} onClick={() => {
              setChoice(c)
              if (cfg.amount?.remember) setAmount(dflt(c))
            }}>{choiceLabel(cfg, c)}</Chip>
          ))}
        </div>
      )}
      {cfg.levels && (
        <div className="chips">
          {cfg.levels.map((l, i) => (
            <button key={l} className="chip" onClick={() => add(i + 1)}>{l}{cfg.hints?.[i] ? <small>{cfg.hints[i]}</small> : null}</button>
          ))}
        </div>
      )}
      {cfg.amount && (
        <span className="row-r">
          <input type="number" inputMode="decimal" step={cfg.amount.step} placeholder={cfg.amount.label} value={amount}
            aria-label={`${cfg.amount.label} in ${cfg.amount.unit}`} onChange={(e) => setAmount(e.target.value)} />
          <span className="unit">{cfg.amount.unit}</span>
          {choice && cfg.amount.basis?.[choice] ? <small className="basis">{cfg.amount.basis[choice]}</small> : null}
        </span>
      )}
      {cfg.bg && (
        <span className="row-r">
          <input type="number" inputMode="decimal" step="0.1" min="0" placeholder="BG, optional" value={bg}
            aria-label="Blood glucose in mmol/L, optional" onChange={(e) => setBg(e.target.value)} />
          <span className="unit">mmol/L</span>
        </span>
      )}
      {cfg.cold && (
        <>
          <div className="chips" role="group" aria-label="Temperature">
            {cfg.cold.map((c) => <Chip key={c} on={cold === c} onClick={() => setCold(cold === c ? null : c)}>{c}</Chip>)}
          </div>
          <input type="text" placeholder="temperature, optional, e.g. 12 °C" aria-label="Temperature, free text" maxLength={80}
            style={{ flex: 1, minWidth: 140 }} value={temp} onChange={(e) => setTemp(e.target.value)} />
        </>
      )}
      {cfg.duration && !(cfg.custom && cfg.levels) && <input type="number" inputMode="decimal" step="0.5" placeholder="min" aria-label="Duration in minutes" value={dur} onChange={(e) => setDur(e.target.value)} />}
      {cfg.note && !cfg.levels && <input type="text" placeholder="note, optional" aria-label="Note" maxLength={300} style={{ flex: 1, minWidth: 140 }} value={note} onChange={(e) => setNote(e.target.value)} />}
      {(((cfg.duration || cfg.amount) && !cfg.levels) || cfg.custom?.measure === 'count') && <button className="btn" onClick={() => add(null)}>Add entry</button>}
      {cfg.thermal && (
        <>
          <input type="text" placeholder="note, e.g. after cold shower, in the car" aria-label="Note" style={{ flex: 1, minWidth: 160 }}
            value={note} onChange={(e) => setNote(e.target.value)} />
          <ThermGrid pick={(v, p) => add(v, p)} />
        </>
      )}
    </div>
  )
}

function EventEdit({ cfg, rec, onClose }: { cfg: EventCfg; rec: TrackedRecord; onClose: () => void }) {
  const w = useDayWriter()
  const confirm = useConfirm()
  const p = rec.payload
  const [f, setF] = useState({
    date: String(p.date), time: String(p.time ?? ''), level: num(p.level_value), option: (p.option as string) ?? null,
    amount: num(p.amount), bg: num(p.bg_mmol), duration: num(p.duration_min), pref: num(p.preference), comment: String(p.comment ?? ''),
    cold: ((p.cold_level as string) ?? null) as string | null, temp: String(p.temperature ?? ''),
  })
  const [err, setErr] = useState('')
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch })
  const numIn = (label: string, unit: string, step: string, v: number | null, k: 'amount' | 'duration' | 'bg') => (
    <>
      <span className="lab">{label}</span>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="number" inputMode="decimal" step={step} aria-label={label} defaultValue={v ?? ''}
          onChange={(e) => { const x = parseFloat(e.target.value); set({ [k]: isNaN(x) ? null : x }) }} />
        <span className="unit">{unit}</span>
      </div>
    </>
  )
  const save = () => {
    if (!f.date || f.date > today()) { setErr('Choose a date that is not in the future.'); return }
    if (cfg.amount?.required && f.amount == null) { setErr(`Enter the ${cfg.amount.label}.`); return }
    if (cfg.duration && !(f.duration != null && f.duration > 0)) { setErr('Enter the duration.'); return }
    w.updateEvent(rec, {
      date: f.date, time: f.time || null, level_value: f.level, option: f.option, amount: f.amount, duration_min: f.duration,
      ...(cfg.thermal ? { preference: f.pref, comment: f.comment.trim() || null } : {}),
      ...(cfg.cold ? { cold_level: f.cold, temperature: f.temp.trim() || null } : {}),
      ...(cfg.bg ? { bg_mmol: f.bg != null && f.bg > 0 ? f.bg : null } : {}),
      ...(cfg.note ? { comment: f.comment.trim() || null } : {}),
      ...(cfg.custom && cfg.levels && f.level !== num(p.level_value) ? { level_label: f.level != null ? cfg.custom.labels[f.level - 1] : null } : {}),
    })
    if (f.date !== p.date) toast(`Moved to ${shortDate(f.date)}.`)
    onClose()
  }
  return (
    <Sheet title={cfg.name} onClose={onClose}>
      <span className="lab" style={{ marginTop: 0 }}>Date</span>
      <input type="date" value={f.date} max={today()} aria-label="Date" onChange={(e) => set({ date: e.target.value })} />
      <span className="lab">Time</span>
      <input type="time" value={f.time} aria-label="Time" onChange={(e) => set({ time: e.target.value })} />
      {cfg.choices && (<><span className="lab">Type</span><div className="chips">{cfg.choices.map((c) => <Chip key={c} on={f.option === c} onClick={() => set({ option: c })}>{choiceLabel(cfg, c)}</Chip>)}</div></>)}
      {cfg.cold && (
        <>
          <span className="lab">Temperature</span>
          <div className="chips">{cfg.cold.map((c) => <Chip key={c} on={f.cold === c} onClick={() => set({ cold: f.cold === c ? null : c })}>{c}</Chip>)}</div>
          <input type="text" placeholder="optional, e.g. 12 °C" aria-label="Temperature, free text" maxLength={80} value={f.temp} onChange={(e) => set({ temp: e.target.value })} style={{ marginTop: 8 }} />
        </>
      )}
      {cfg.levels && (
        <>
          <span className="lab">{cfg.key === 'bowel_movement' ? 'Amount' : 'Strength'}</span>
          <div className="chips">{cfg.levels.map((l, i) => <Chip key={l} on={f.level === i + 1} onClick={() => set({ level: i + 1 })}>{l}{cfg.hints?.[i] ? <small>{cfg.hints[i]}</small> : null}</Chip>)}</div>
        </>
      )}
      {cfg.amount && numIn(cfg.custom ? 'Amount' : cfg.amount.label.charAt(0).toUpperCase() + cfg.amount.label.slice(1), String(p.unit ?? cfg.amount.unit), cfg.amount.step, f.amount, 'amount')}
      {cfg.bg && numIn('BG (blood glucose), optional', 'mmol/L', '0.1', f.bg, 'bg')}
      {cfg.duration && numIn('Duration', 'min', '0.5', f.duration, 'duration')}
      {cfg.note && (<><span className="lab">Note</span><input type="text" value={f.comment} maxLength={300} aria-label="Note" onChange={(e) => set({ comment: e.target.value })} /></>)}
      {cfg.thermal && (
        <>
          <span className="lab">Sensation and preference</span>
          <ThermGrid cur={{ l: f.level, pr: f.pref }} pick={(l, pr) => set({ level: l, pref: pr })} />
          <div className="note" style={{ padding: '6px 0 0' }}>{f.level != null ? thermTxt({ level_value: f.level, preference: f.pref }) : 'not rated'}</div>
          <span className="lab">Note</span>
          <input type="text" value={f.comment} aria-label="Note" onChange={(e) => set({ comment: e.target.value })} />
        </>
      )}
      <div className="err-line" aria-live="polite">{err}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
        <button className="btn" onClick={save}>Save</button>
        <button className="btn danger" onClick={() => { onClose(); confirm({ title: `Delete this ${cfg.name.toLowerCase()} entry?`, detail: shortDate(String(p.date)) + (p.time ? `, ${p.time}` : ''), yes: () => w.deleteEvent(rec) }) }}>Delete entry</button>
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>
    </Sheet>
  )
}

export function Events() {
  const { date } = useDate()
  const x = useDay(date)
  const H = useHidden()
  const [open, setOpen] = useState<string | null>(null)
  const defs = useCustomDefs()
  const [sheet, setSheet] = useState<{ def?: CustomDef } | null>(null)
  const [order, setOrder] = useUi<string[]>('eventOrder', [])
  // default: built-in events (cold exposure last), then custom events in the order they were created
  const builtIn = [...EVENTS.filter((c) => c.key !== 'cold_exposure'), EVENTS.find((c) => c.key === 'cold_exposure')!]
  const all = [...builtIn, ...defs.filter((d) => !d.archived).map(defToCfg)]
  const rank = (k: string, i: number) => { const j = order.indexOf(k); return j >= 0 ? j : 10000 + i }
  const shown = all.map((c, i) => ({ c, r: rank(c.key, i) })).sort((a, b) => a.r - b.r).map((x) => x.c).filter((c) => !H.has(`ev.${c.key}`))
  const scope = useRef<HTMLDivElement>(null)
  const drag = useDragSort(scope, (id, t) => {
    const keys = shown.map((c) => c.key), k = id.replace(/^ev:/, ''), before = t.beforeId ? t.beforeId.replace(/^ev:/, '') : null
    const rest = keys.filter((x) => x !== k)
    const i = before ? rest.indexOf(before) : rest.length
    rest.splice(i < 0 ? rest.length : i, 0, k)
    // keep the positions of hidden events: append them after the visible ones in their old order
    const hidden = all.map((c) => c.key).filter((x) => !rest.includes(x)).sort((a, b) => rank(a, 0) - rank(b, 0))
    setOrder([...rest, ...hidden])
  }, '.ev[data-id]')
  const block = (cfg: EventCfg, sortable = false) => (
    <EventBlock key={cfg.key} cfg={cfg} x={x} open={open === cfg.key} setOpen={(o) => setOpen(o ? cfg.key : null)}
      onEditDef={cfg.custom ? () => setSheet({ def: cfg.custom }) : undefined}
      dragging={sortable ? [drag.dragId === `ev:${cfg.key}` && 'drag', drag.dragId && drag.target?.beforeId === `ev:${cfg.key}` && 'drop-before'].filter(Boolean).join(' ') : undefined}
      grip={sortable ? <button className="grip ev-grip" aria-label={`Move ${cfg.name}`} title="Drag to reorder" onPointerDown={(e) => drag.start(e, `ev:${cfg.key}`)}>≡</button> : undefined} />
  )
  return (
    <>
      <Ruler />
      <Section title="Events" aside={<button className="btn ghost ev-add" onClick={() => setSheet({})}>+ Add custom event</button>}>
        <div ref={scope}>
          {shown.map((c) => block(c, true))}
          {drag.dragId && drag.target && drag.target.beforeId == null && <div className="drop-line" />}
        </div>
      </Section>
      {sheet && <CustomEventSheet def={sheet.def} onClose={() => setSheet(null)} />}
    </>
  )
}

function CustomTotal({ cfg, list }: { cfg: EventCfg; list: TrackedRecord[] }) {
  const c = cfg.custom!
  const sum = (k: string) => list.reduce((t, e) => t + (Number(e.payload[k]) || 0), 0)
  const parts = [
    c.measure === 'amount' ? `${fmtAuto(sum('amount'))} ${c.unit}` : null,
    c.duration ? `${fmtAuto(sum('duration_min'))} min` : null,
  ].filter(Boolean)
  return list.length && parts.length ? <small className="caftot">Total today {parts.join(', ')}</small> : null
}

function NicTotal({ list }: { list: TrackedRecord[] }) {
  const f1 = (v: number) => fmt(v, v % 1 ? 1 : 0)
  const sum = (a: TrackedRecord[]) => a.reduce((t, e) => t + (Number(e.payload.amount) || 0), 0)
  const cig = list.filter((e) => isCigarette(e.payload.option)), oral = list.filter((e) => !isCigarette(e.payload.option))
  const miss = list.filter((e) => e.payload.amount == null).length
  if (!list.length) return null
  const split = cig.length && oral.length ? `   (cigarettes ${f1(sum(cig))} uptake, other ${f1(sum(oral))} package)` : ''
  return <small className="caftot">Total today {f1(sum(list))} mg{split}{miss ? `   ${miss} without amount` : ''}</small>
}

function CafTotal({ list }: { list: TrackedRecord[] }) {
  const { date } = useDate()
  const log = useFoodLog(date)
  const tot = caffeineTotal(log, list)
  const dr = list.reduce((t, e) => t + (Number(e.payload.amount) || 0), 0)
  const fo = Math.max(0, tot - dr)
  return tot > 0 ? <small className="caftot">Total today {fmt(tot)} mg{fo >= 1 ? `   (drinks ${fmt(dr)}, food ${fmt(fo)})` : ''}</small> : null
}

function CafForm({ date, onDone }: { date: string; onDone: () => void }) {
  const foods = useFoods()
  const fw = useFoodWriter()
  const L = bevList(foods)
  const last = uiGet<{ bev?: string; ml?: number }>('last.caffeine', {})
  const [pick, setPick] = useState<string | null>(null)
  const bev: FoodRec | undefined = L.find((f) => f.id === (pick ?? last.bev)) ?? L[0]
  const [time, setTime] = useState(date === today() ? nowHM() : '')
  const [ml, setMl] = useState('')
  const add = (v: number) => {
    if (!bev) return
    fw.addCaffeine(date, bev, v, time || null)
    uiSet('last.caffeine', { bev: bev.id, ml: v })
    onDone()
  }
  return (
    <div className="ev-form" data-rid="form-caffeine" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="time" value={time} aria-label="Time" onChange={(e) => setTime(e.target.value)} /></div>
      <div className="chips">{L.map((f) => <Chip key={f.id} on={bev?.id === f.id} onClick={() => setPick(f.id)}>{f.name}</Chip>)}</div>
      {bev ? (
        <>
          <div className="chips">
            {sizesFor(bev.name).map(([l, v]) => (
              <button key={l} className={last.bev === bev.id && last.ml === v ? 'chip on' : 'chip'} onClick={() => add(v)}>
                {l}<small>{fmt(Math.round((bev.caffeine_per_100g || 0) * v / 100))} mg</small>
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="number" inputMode="decimal" step="10" placeholder="other ml" aria-label="Other volume in ml" style={{ width: 110 }} value={ml} onChange={(e) => setMl(e.target.value)} />
            <button className="btn ghost" onClick={() => { const v = parseFloat(ml.replace(',', '.')); if (v > 0) add(v) }}>Add</button>
          </div>
        </>
      ) : <div className="note">No caffeine drinks yet. Mark a food with caffeine as a caffeine drink in the food database.</div>}
    </div>
  )
}

function CafEdit({ rec, onClose }: { rec: TrackedRecord; onClose: () => void }) {
  const foods = useFoods()
  const fw = useFoodWriter()
  const confirm = useConfirm()
  const p = rec.payload
  const L = bevList(foods)
  const [f, setF] = useState({ date: String(p.date), time: String(p.time ?? ''), bev: (p.food_id as string) ?? null, ml: num(p.volume_ml) })
  const [err, setErr] = useState('')
  const save = () => {
    if (!f.date || f.date > today()) { setErr('Choose a date that is not in the future.'); return }
    const food = L.find((z) => z.id === f.bev) ?? null
    if (food && !(f.ml != null && f.ml > 0)) { setErr('Enter the volume.'); return }
    fw.updateCaffeine(rec, f.date, f.time || null, food, f.ml)
    if (f.date !== p.date) toast(`Moved to ${shortDate(f.date)}.`)
    onClose()
  }
  return (
    <Sheet title="Caffeine" onClose={onClose}>
      <span className="lab" style={{ marginTop: 0 }}>Date</span>
      <input type="date" value={f.date} max={today()} aria-label="Date" onChange={(e) => setF({ ...f, date: e.target.value })} />
      <span className="lab">Time</span>
      <input type="time" value={f.time} aria-label="Time" onChange={(e) => setF({ ...f, time: e.target.value })} />
      <span className="lab">Beverage</span>
      <div className="chips">{L.map((z) => <Chip key={z.id} on={f.bev === z.id} onClick={() => setF({ ...f, bev: z.id })}>{z.name}</Chip>)}</div>
      <span className="lab">Volume</span>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="number" inputMode="decimal" step="10" aria-label="Volume" defaultValue={f.ml ?? ''} onChange={(e) => { const v = parseFloat(e.target.value); setF({ ...f, ml: isNaN(v) ? null : v }) }} />
        <span className="unit">ml</span>
      </div>
      {!!p.is_estimate && <div className="note" style={{ padding: '6px 0 0' }}>Estimated from an older dot entry. Choosing a beverage and volume replaces the estimate and adds a food entry.</div>}
      <div className="err-line" aria-live="polite">{err}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
        <button className="btn" onClick={save}>Save</button>
        <button className="btn danger" onClick={() => { onClose(); confirm({ title: 'Delete this caffeine entry?', detail: shortDate(String(p.date)) + (p.time ? `, ${p.time}` : ''), yes: () => fw.deleteCaffeine(rec) }) }}>Delete entry</button>
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>
    </Sheet>
  )
}
