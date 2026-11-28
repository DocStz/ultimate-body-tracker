import { useEffect, useState } from 'react'
import { reveal } from '../lib/reveal'
import { Ruler } from '../components/Ruler'
import { Chip, NumInput, Section, useUi } from '../components/ui'
import { Sheet, toast, useConfirm } from '../components/Sheet'
import { useDate } from '../state/DateContext'
import { useFoods } from '../data/foodStore'
import { useIntakes, useSuppUsage, useSuppWriter, useSupps } from '../data/suppStore'
import {
  DAYN, FORMS, NUTK, SLOTS, UNITS, cycleInfo, cycleText, dayText, doseTxt, dueItems, gramsPerUnit, hasNut, slotText, slotsOf,
  type Intake, type Nut, type Supp,
} from '../supps/config'
import { fmt, today } from '../lib/dates'

type View = 'day' | 'sel' | 'manage'
const VIEWS: [View, string][] = [['day', 'Day'], ['sel', 'Current selection'], ['manage', 'Manage list']]
const Med = ({ cat }: { cat: string }) => (cat === 'medication' ? <span className="med">medication</span> : null)

export function Supps() {
  const [view, setView] = useUi<View>('suppView', 'day')
  const sw = <div className="toolbar"><div className="chips">{VIEWS.map(([k, l]) => <Chip key={k} on={view === k} onClick={() => setView(k)}>{l}</Chip>)}</div></div>
  if (view === 'manage') return <><Ruler title="Supplements and medication" />{sw}<Manage /></>
  if (view === 'sel') return <><Ruler title="Current selection" />{sw}<Selection /></>
  return <><Ruler />{sw}<SuppDay /></>
}

// ---------------------------------------------------------------- day
function SuppDay() {
  const { date } = useDate()
  const supps = useSupps()
  const log = useIntakes(date)
  const w = useSuppWriter()
  const confirm = useConfirm()
  const [pick, setPick] = useState<string | null>(null)
  const [edit, setEdit] = useState<Intake | null>(null)
  useEffect(() => { if (supps.length) w.materialisePlan(supps) }, [supps.length])
  const isTaken = (e: Intake) => !e.status || e.status === 'taken'
  const future = date > today()
  const tot: Record<string, { name: string; unit: string; v: number }> = {}
  for (const e of log) if (isTaken(e)) { const k = `${e.name}|${e.unit}`; (tot[k] ||= { name: e.name, unit: e.unit, v: 0 }).v += e.dose * e.applications }
  let planned = 0, done = 0
  const blocks = SLOTS.map(([k, label]) => {
    const items = log.filter((e) => e.slot === k), taken = items.filter(isTaken), skipped = items.filter((e) => e.status === 'skipped'), stored = items.filter((e) => e.status === 'planned')
    const liveDue = dueItems(supps, log, k, date), paused = dueItems(supps, log, k, date, true), open = stored.length + liveDue.length
    planned += items.filter((e) => e.plan).length + liveDue.length
    done += taken.filter((e) => e.plan).length
    const info = [taken.length ? `${taken.length} taken` : null, open ? `${open} open` : null, skipped.length ? `${skipped.length} skipped` : null].filter(Boolean).join(', ')
    const openRow = (key: string, name: string, cat: string, sub: string, totTxt: string, onTake: () => void, onSkip: () => void) => (
      <div key={key} className="srow open">
        <span><b>{name}<Med cat={cat} /></b><small>{sub}</small></span>
        <span className="tot">{totTxt}</span>
        <span className="acts">
          <button className="mini yes" disabled={future} aria-label={`Mark ${name} as taken`} onClick={onTake}>Taken</button>
          <button className="mini" disabled={future} aria-label={`Mark ${name} as skipped`} onClick={onSkip}>Skip</button>
        </span>
      </div>
    )
    return (
      <section key={k} className="sec">
        <div className="sheet">
          <div className="meal-h">
            <span>{label}{info ? <small>{info}</small> : null}</span>
            <button className="plus" aria-label={`${label}: add manually`} onClick={() => setPick(k)}>+</button>
          </div>
          {taken.map((e) => (
            <div key={e.id} className="srow" data-rid={e.id}>
              <button aria-label={`Edit ${e.name}`} onClick={() => setEdit(e)}>
                <b>{e.name}<Med cat={e.category} /></b>
                <small>{e.form}   {e.applications} × {doseTxt(e.dose, e.unit)}{e.taken_at ? `   ${e.taken_at}` : ''}{e.plan ? '' : '   added manually'}</small>
              </button>
              <span className="tot">{doseTxt(e.dose * e.applications, e.unit)}</span>
              <button className="xbtn" aria-label={`Undo ${e.name}`} onClick={() => confirm({
                title: e.plan ? `Set “${e.name}” back to open?` : `Delete “${e.name}”?`,
                detail: e.plan ? 'The intake is no longer counted as taken.' : 'This manually added intake is removed.',
                label: e.plan ? 'Set back' : 'Delete', yes: () => w.undo(e),
              })}>×</button>
            </div>
          ))}
          {stored.map((e) => openRow(e.id, e.name, e.category, `${e.form}   ${e.applications} × ${doseTxt(e.dose, e.unit)}   not confirmed`, doseTxt(e.dose * e.applications, e.unit), () => w.setStatus(e, 'taken'), () => w.setStatus(e, 'skipped')))}
          {liveDue.map((x) => openRow(x.id, x.name, x.category, `${x.form}   ${x.applications || 1} × ${doseTxt(x.dose, x.unit)}${future ? '   planned' : ''}`, doseTxt(x.dose * (x.applications || 1), x.unit), () => w.setPlanned(date, k, x, 'taken'), () => w.setPlanned(date, k, x, 'skipped')))}
          {skipped.map((e) => (
            <div key={e.id} className="srow skip" data-rid={e.id}>
              <span><b>{e.name}</b><small>skipped</small></span>
              <span className="tot">{doseTxt(e.dose * e.applications, e.unit)}</span>
              <button className="xbtn" aria-label={`Undo skip of ${e.name}`} onClick={() => confirm({ title: `Set “${e.name}” back to open?`, detail: 'The skip is undone.', label: 'Set back', yes: () => w.undo(e) })}>×</button>
            </div>
          ))}
          {!items.length && !liveDue.length && <div className="empty">Nothing planned and nothing logged.</div>}
          {open > 0 && !future && (
            <div className="block" style={{ borderTop: '1px solid var(--line)' }}>
              <button className="btn" onClick={async () => { for (const e of stored) await w.setStatus(e, 'taken'); for (const x of liveDue) await w.setPlanned(date, k, x, 'taken') }}>All taken ({open})</button>
            </div>
          )}
          {paused.length > 0 && <div className="note" style={{ borderTop: '1px solid var(--line)' }}>Paused by cycle: {paused.map((x) => x.name).join(', ')}.</div>}
        </div>
      </section>
    )
  })
  return (
    <>
      {!supps.length && <div className="note">Your list is empty. Add supplements and medication under Manage list.</div>}
      {planned > 0 && <div className="note" style={{ paddingBottom: 0 }}>{future ? `Plan for this day: ${planned} item${planned === 1 ? '' : 's'}. Future days cannot be confirmed.` : `Plan for this day: ${done} of ${planned} taken.`}</div>}
      {blocks}
      {Object.keys(tot).length > 0 && (
        <Section title="Day total" aside="taken items only, morning and evening combined">
          {Object.values(tot).sort((a, b) => a.name.localeCompare(b.name, 'en')).map((t) => <div key={`${t.name}|${t.unit}`} className="kv"><span>{t.name}</span><b>{doseTxt(t.v, t.unit)}</b></div>)}
        </Section>
      )}
      {pick && <PickSheet slot={pick} onClose={() => setPick(null)} />}
      {edit && <IntakeForm slot={edit.slot} edit={edit} onClose={() => setEdit(null)} />}
    </>
  )
}

function PickSheet({ slot, onClose }: { slot: string; onClose: () => void }) {
  const supps = useSupps()
  const [q, setQ] = useState('')
  const [form, setForm] = useState<{ x: Supp | null; name: string } | null>(null)
  const slotName = SLOTS.find((s) => s[0] === slot)![1]
  if (form) return <IntakeForm slot={slot} base={form.x} name={form.name} onClose={onClose} onBack={() => setForm(null)} />
  const ql = q.toLowerCase().trim()
  const list = supps.filter((x) => !ql || x.name.toLowerCase().includes(ql)).sort((a, b) => (b.use_count || 0) - (a.use_count || 0) || a.name.localeCompare(b.name, 'en'))
  return (
    <Sheet title={`${slotName}: add supplement or medication`} onClose={onClose}>
      <input type="search" placeholder="Search" value={q} aria-label="Search" onChange={(e) => setQ(e.target.value)} />
      {list.map((x) => <button key={x.id} className="res" onClick={() => setForm({ x, name: x.name })}><span>{x.name}<Med cat={x.category} /></span><small>{x.form}   {doseTxt(x.dose, x.unit)}</small></button>)}
      {ql && !supps.some((x) => x.name.toLowerCase() === ql) && <button className="res" onClick={() => setForm({ x: null, name: q.trim() })}><span>Create “{q.trim()}”</span><small>new supplement or medication</small></button>}
      {!list.length && !ql && <div className="empty" style={{ padding: '12px 0' }}>Your list is empty.</div>}
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn ghost" onClick={() => setForm({ x: null, name: q.trim() })}>New entry</button>
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------- forms
type F = { name: string; category: 'supplement' | 'medication'; form: string; dose: number | null; unit: string; applications: number }

function BaseFields({ f, set, manage }: { f: F; set: (p: Partial<F>) => void; manage?: boolean }) {
  return (
    <>
      <span className="lab">Name</span>
      <input type="text" value={f.name} placeholder="e.g. Magnesium bisglycinate" aria-label="Name" onChange={(e) => set({ name: e.target.value })} />
      <span className="lab">Category</span>
      <div className="chips">{(['supplement', 'medication'] as const).map((c) => <Chip key={c} on={f.category === c} onClick={() => set({ category: c })}>{c}</Chip>)}</div>
      <span className="lab">Form</span>
      <div className="chips">{FORMS.map((c) => <Chip key={c} on={f.form === c} onClick={() => set({ form: c })}>{c}</Chip>)}</div>
      <span className="lab">{manage ? 'Usual single dose' : 'Single dose'}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <input type="number" inputMode="decimal" step="any" placeholder="amount" aria-label="Single dose" defaultValue={f.dose ?? ''}
          onChange={(e) => { const v = parseFloat(e.target.value); set({ dose: isNaN(v) ? null : v }) }} />
        <div className="chips">{UNITS.map((u) => <Chip key={u} on={f.unit === u} onClick={() => set({ unit: u })}>{u}</Chip>)}</div>
      </div>
      <span className="lab">{manage ? 'Usual number of applications' : 'Number of applications'}</span>
      <div className="counter">
        <button className="plus" aria-label="One application fewer" onClick={() => set({ applications: Math.max(1, f.applications - 1) })}>−</button>
        <b>{f.applications}</b>
        <button className="plus" aria-label="One application more" onClick={() => set({ applications: Math.min(99, f.applications + 1) })}>+</button>
      </div>
      <div className="totline">{f.dose && f.dose > 0 ? <>Total   <b>{doseTxt(f.dose * f.applications, f.unit)}</b>   ({f.applications} × {doseTxt(f.dose, f.unit)})</> : 'Total appears once the single dose is entered.'}</div>
    </>
  )
}

function IntakeForm({ slot, edit, base, name, onClose, onBack }: { slot: string; edit?: Intake; base?: Supp | null; name?: string; onClose: () => void; onBack?: () => void }) {
  const supps = useSupps()
  const w = useSuppWriter()
  const { date } = useDate()
  const slotName = SLOTS.find((s) => s[0] === slot)![1]
  const src = edit ?? base
  const [f, setF] = useState<F>({
    name: src?.name ?? name ?? '', category: (src?.category as F['category']) ?? 'supplement', form: src?.form ?? 'capsule',
    dose: src?.dose ?? null, unit: src?.unit ?? 'mg', applications: src?.applications ?? 1,
  })
  const [err, setErr] = useState('')
  const save = async () => {
    const nm = f.name.trim()
    if (!nm) { setErr('Enter a name.'); return }
    if (!(f.dose && f.dose > 0)) { setErr('Enter the single dose.'); return }
    let c = supps.find((x) => x.name.toLowerCase() === nm.toLowerCase())
    const vals = { name: nm, category: f.category, form: f.form, dose: f.dose, unit: f.unit, applications: f.applications }
    if (!c) {
      const id = await w.saveSupp({ ...vals, use_count: 0, selected: false, slots: ['morning'], days: 'daily', cycle: null, nut: null, gpu: null })
      c = { ...vals, id, use_count: 0, selected: false, slots: ['morning'], days: 'daily', cycle: null, nut: null, gpu: null }
    } else {
      await w.patchSupp(c.id, { ...vals, use_count: (c.use_count || 0) + (edit ? 0 : 1) })
      c = { ...c, ...vals }
    }
    const rec = { supplement_id: c.id, ...vals, nut: hasNut(c.nut) ? { ...c.nut } : null }
    if (edit) await w.saveIntake({ ...edit, ...rec })
    else { const id = await w.addManual(date, slot, c); onClose(); reveal(id); return }
    onClose()
  }
  return (
    <Sheet title={edit ? 'Edit entry' : `${slotName}: new entry`} onClose={onClose}>
      <BaseFields f={f} set={(p) => setF({ ...f, ...p })} />
      <div className="err-line" aria-live="polite">{err}</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn" onClick={save}>{edit ? 'Save changes' : `Add to ${slotName}`}</button>
        <button className="btn ghost" onClick={edit || !onBack ? onClose : onBack}>{edit ? 'Cancel' : 'Back'}</button>
      </div>
    </Sheet>
  )
}

function SuppForm({ item, preset, onClose }: { item?: Supp; preset?: Partial<Supp>; onClose: () => void }) {
  const supps = useSupps()
  const w = useSuppWriter()
  const [f, setF] = useState<F>({ name: item?.name ?? '', category: item?.category ?? 'supplement', form: item?.form ?? 'capsule', dose: item?.dose ?? null, unit: item?.unit ?? 'mg', applications: item?.applications ?? 1 })
  const [sel, setSel] = useState(preset?.selected ?? item?.selected ?? false)
  const [slots, setSlots] = useState<string[]>(item ? slotsOf(item).slice() : ['morning'])
  const [days, setDays] = useState<'daily' | number[]>(item && item.days !== 'daily' ? item.days.slice() : 'daily')
  const [cycle, setCycle] = useState(item?.cycle ? { ...item.cycle } : null)
  const [nut, setNut] = useState<Nut>(item?.nut ? { ...item.nut } : {})
  const [gpu, setGpu] = useState<number | null>(item?.gpu ?? null)
  const [err, setErr] = useState('')
  const save = async () => {
    const nm = f.name.trim()
    if (!nm) { setErr('Enter a name.'); return }
    if (!(f.dose && f.dose > 0)) { setErr('Enter the usual single dose.'); return }
    if (sel && cycle && !(cycle.on > 0 && cycle.off > 0 && cycle.start)) { setErr('The cycle needs weeks on, weeks off and a start date.'); return }
    if (supps.some((x) => x.id !== item?.id && x.name.toLowerCase() === nm.toLowerCase())) { setErr(`“${nm}” already exists.`); return }
    const rid = await w.saveSupp({
      id: item?.id, name: nm, category: f.category, form: f.form, dose: f.dose, unit: f.unit, applications: f.applications,
      use_count: item?.use_count ?? 0, selected: sel, slots, days, cycle: cycle ?? null, nut: hasNut(nut) ? nut : null, gpu,
    })
    onClose()
    if (!item?.id || sel) reveal(rid)
  }
  const toggleDay = (i: number) => {
    const a = days === 'daily' ? [] : days.slice()
    const j = a.indexOf(i)
    if (j < 0) a.push(i); else a.splice(j, 1)
    setDays(a.length === 0 || a.length === 7 ? 'daily' : a)
  }
  const ci = cycle ? cycleInfo({ cycle }, today()) : null
  return (
    <Sheet title={item ? 'Change item' : 'New supplement or medication'} onClose={onClose}>
      <BaseFields manage f={f} set={(p) => setF({ ...f, ...p })} />
      <NutBox unit={f.unit} name={f.name} nut={nut} setNut={setNut} gpu={gpu} setGpu={setGpu} />
      <span className="lab">Current selection</span>
      <div className="chips"><Chip on={sel} onClick={() => setSel(true)}>I take this</Chip><Chip on={!sel} onClick={() => setSel(false)}>not at the moment</Chip></div>
      {sel && (
        <>
          <span className="lab">When</span>
          <div className="chips">{SLOTS.map(([k, l]) => <Chip key={k} on={slots.includes(k)} onClick={() => setSlots(slots.includes(k) ? (slots.length > 1 ? slots.filter((z) => z !== k) : slots) : [...slots, k])}>{l}</Chip>)}</div>
          <span className="lab">Days</span>
          <div className="chips">
            <Chip on={days === 'daily'} onClick={() => setDays('daily')}>Daily</Chip>
            {DAYN.map((l, i) => <Chip key={l} on={days !== 'daily' && days.includes(i + 1)} onClick={() => toggleDay(i + 1)}>{l}</Chip>)}
          </div>
          <span className="lab">Cycle</span>
          <div className="chips">
            <Chip on={!cycle} onClick={() => setCycle(null)}>No cycle</Chip>
            <Chip on={!!cycle} onClick={() => setCycle(cycle ?? { on: 6, off: 2, start: today() })}>On and off</Chip>
          </div>
          {cycle && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 16px', alignItems: 'center', marginTop: 8 }}>
                {(['on', 'off'] as const).map((k) => (
                  <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--muted)', fontSize: 14 }}>
                    <input type="number" inputMode="numeric" min="1" step="1" value={cycle[k] || ''} aria-label={`weeks ${k}`} style={{ width: 64, textAlign: 'center' }}
                      onChange={(e) => { const v = parseInt(e.target.value, 10); setCycle({ ...cycle, [k]: isNaN(v) ? 0 : v }) }} />weeks {k}
                  </label>
                ))}
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--muted)', fontSize: 14 }}>starting
                  <input type="date" value={cycle.start} aria-label="Cycle start date" onChange={(e) => setCycle({ ...cycle, start: e.target.value })} />
                </label>
              </div>
              <div className="note" style={{ padding: '8px 0 0' }}>{ci ? `Today: ${ci.text}.` : 'Enter weeks on, weeks off and a start date.'}</div>
            </>
          )}
        </>
      )}
      <div className="err-line" aria-live="polite">{err}</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn" onClick={save}>Save</button>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  )
}

/** nutrition per unit of dose (optional), e.g. protein powder or fish oil */
function NutBox({ unit, name, nut, setNut, gpu, setGpu }: { unit: string; name: string; nut: Nut; setNut: (n: Nut) => void; gpu: number | null; setGpu: (g: number | null) => void }) {
  const foods = useFoods()
  const [pick, setPick] = useState(false)
  const [q, setQ] = useState('')
  const g = gramsPerUnit(unit)
  const u = unit || 'unit'
  return (
    <>
      <span className="lab">Nutrition per {u} (optional)</span>
      <div className="form2" style={{ gridTemplateColumns: 'repeat(5,1fr)', gap: 6, margin: 0 }}>
        {NUTK.map(([k, l, un]) => (
          <label key={k}>{l}{un ? ` ${un}` : ''}
            <NumInput step="any" placeholder="" label={`${l} per ${u}`} value={nut[k as keyof Nut] ?? null} onCommit={(v) => setNut({ ...nut, [k]: v })} />
          </label>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 8 }}>
        {g == null && (
          <>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>grams per {u}</span>
            <input type="number" inputMode="decimal" step="any" defaultValue={gpu ?? ''} aria-label={`Grams per ${u}`} style={{ width: 80 }} onChange={(e) => setGpu(parseFloat(e.target.value) || null)} />
          </>
        )}
        <button className="btn ghost" style={{ minHeight: 34, padding: '4px 12px' }} onClick={() => setPick(!pick)}>Copy from a food</button>
      </div>
      {pick && (
        <div style={{ marginTop: 8 }}>
          <input type="search" placeholder="Search your foods" aria-label="Search foods" value={q} onChange={(e) => setQ(e.target.value)} />
          {foods.filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase())).slice(0, 8).map((x) => (
            <button key={x.id} className="res" onClick={() => {
              const per = g != null ? g : gpu
              if (per == null) { toast(`Enter the grams per ${u} first.`); return }
              const s = per / 100, r = (v: number) => Math.round(v * s * 1000) / 1000
              setNut({ k: r(x.kcal_per_100g), p: r(x.protein_per_100g), c: r(x.carbs_per_100g), f: r(x.fat_per_100g), sa: r(x.salt_per_100g || 0) })
              setPick(false)
            }}><span>{x.name}</span><small>{fmt(x.kcal_per_100g)} kcal/100 g</small></button>
          ))}
        </div>
      )}
      {foods.some((x) => x.name.toLowerCase() === name.trim().toLowerCase()) && <div className="note" style={{ padding: '6px 0 0' }}>A food with this name exists. Log it in one place only, otherwise its nutrients count twice.</div>}
      {/kollagen|collagen/i.test(name) && <div className="note" style={{ padding: '6px 0 0' }}>Collagen counts as protein here, but it lacks tryptophan and is not a complete protein.</div>}
    </>
  )
}

// ---------------------------------------------------------------- selection and list
function Selection() {
  const supps = useSupps()
  const w = useSuppWriter()
  const confirm = useConfirm()
  const [edit, setEdit] = useState<{ item: Supp; preset?: Partial<Supp> } | null>(null)
  const [pick, setPick] = useState(false)
  const [q, setQ] = useState('')
  const sel = supps.filter((x) => x.selected)
  const t = today()
  return (
    <>
      <div className="note">What you currently take, when, and on which days. The Day view lists these items as open every day until you confirm or skip them.</div>
      {SLOTS.map(([k, label]) => {
        const items = sel.filter((x) => slotsOf(x).includes(k)).sort((a, b) => a.name.localeCompare(b.name, 'en'))
        return (
          <Section key={k} title={label} aside={items.length ? `${items.length} item${items.length === 1 ? '' : 's'}` : undefined}>
            {items.length ? items.map((x) => {
              const ci = cycleInfo(x, t)
              return (
                <div key={x.id} className="srow" data-rid={x.id}>
                  <button aria-label={`Change ${x.name}`} onClick={() => setEdit({ item: x })}>
                    <b>{x.name}<Med cat={x.category} /></b>
                    <small>{x.form}   {x.applications || 1} × {doseTxt(x.dose, x.unit)}   {dayText(x)}{cycleText(x)}</small>
                    {ci && <small style={{ color: ci.on ? 'var(--ok)' : 'var(--red)' }}>today: {ci.text}</small>}
                  </button>
                  <span className="tot" style={ci && !ci.on ? { opacity: 0.4 } : undefined}>{doseTxt(x.dose * (x.applications || 1), x.unit)}</span>
                  <button className="xbtn" aria-label={`Take ${x.name} out of the selection`} onClick={() => confirm({ title: `Take “${x.name}” out of the current selection?`, detail: 'It stays in your list and can be added again.', label: 'Take out', yes: () => w.patchSupp(x.id, { selected: false }) })}>×</button>
                </div>
              )
            }) : <div className="empty" style={{ paddingTop: 12 }}>Nothing selected for the {label.toLowerCase()}.</div>}
          </Section>
        )
      })}
      <div className="toolbar"><button className="btn" onClick={() => setPick(true)}>+ Add to the selection</button></div>
      {pick && (
        <Sheet title="Add to the current selection" onClose={() => setPick(false)}>
          <input type="search" placeholder="Search" value={q} aria-label="Search" onChange={(e) => setQ(e.target.value)} />
          {supps.filter((x) => !x.selected && (!q || x.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => a.name.localeCompare(b.name, 'en')).map((x) => (
            <button key={x.id} className="res" onClick={() => { setPick(false); setEdit({ item: x, preset: { selected: true } }) }}>
              <span>{x.name}<Med cat={x.category} /></span><small>{x.form}   {doseTxt(x.dose, x.unit)}</small>
            </button>
          ))}
          {!supps.some((x) => !x.selected) && <div className="empty" style={{ padding: '12px 0' }}>Nothing to add. Create new items under “Manage list”.</div>}
          <div style={{ marginTop: 12 }}><button className="btn ghost" onClick={() => setPick(false)}>Close</button></div>
        </Sheet>
      )}
      {edit && <SuppForm item={edit.item} preset={edit.preset} onClose={() => setEdit(null)} />}
    </>
  )
}

function Manage() {
  const supps = useSupps()
  const usage = useSuppUsage()
  const w = useSuppWriter()
  const confirm = useConfirm()
  const [edit, setEdit] = useState<{ item?: Supp } | null>(null)
  const list = supps.slice().sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
  return (
    <>
      <div className="note">Your list of supplements and medication. The values here are the starting values when you log an item.</div>
      <div className="toolbar"><button className="btn" onClick={() => setEdit({})}>+ New supplement or medication</button></div>
      <section className="sec">
        <div className="sheet">
          {list.length ? list.map((x) => {
            const u = usage.get(x.id) || 0
            return (
              <div key={x.id} className="srow" data-rid={x.id}>
                <button aria-label={`Change ${x.name}`} onClick={() => setEdit({ item: x })}>
                  <b>{x.name}<Med cat={x.category} /></b>
                  <small>{x.form}   {x.applications || 1} × {doseTxt(x.dose, x.unit)}   {u ? `logged on ${u} day${u === 1 ? '' : 's'}` : 'unused'}</small>
                  <small style={x.selected ? { color: 'var(--blue)' } : undefined}>{x.selected ? `in selection: ${slotText(x)}, ${dayText(x)}${cycleText(x)}` : 'not in the current selection'}</small>
                </button>
                <span />
                <button className="xbtn" aria-label={`Delete ${x.name}`} onClick={() => confirm({
                  title: `Delete “${x.name}”?`,
                  detail: u ? `It is logged on ${u} day${u === 1 ? '' : 's'}. Those entries stay as they are. The item only disappears from the list of choices.` : 'It has never been logged.',
                  yes: () => w.deleteSupp(x.id),
                })}>×</button>
              </div>
            )
          }) : <div className="empty" style={{ paddingTop: 12 }}>The list is empty. Use “+ New” to add the first item.</div>}
        </div>
      </section>
      {edit && <SuppForm item={edit.item} onClose={() => setEdit(null)} />}
    </>
  )
}
