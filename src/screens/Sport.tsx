import { useMemo, useRef, useState } from 'react'
import { reveal } from '../lib/reveal'
import { Ruler } from '../components/Ruler'
import { Chip, NumInput, SortBar, TextCommit, useUi, type Sort } from '../components/ui'
import { Sheet, toast, useConfirm } from '../components/Sheet'
import { useDragSort } from '../components/useDrag'
import { useDate } from '../state/DateContext'
import { lastPerf, newItem, useAllSessions, useExercises, usePrograms, useSessionsOn, useSportWriter, type Exercise } from '../data/sportStore'
import { EFFORT, KIND, KINDS, type Kind, type Session, type SItem } from '../sport/config'
import { byTime, perfText, sessSummary } from '../sport/calc'
import { MON, nowHM, parse, shortDate, today } from '../lib/dates'
import { randomId } from '../data/uuid'

type View = 'log' | 'all' | 'prog' | 'ex'
const VIEWS: [View, string][] = [['log', 'Day'], ['all', 'All sessions'], ['prog', 'Programming'], ['ex', 'Exercises']]


const sortRows = (rows: { s: Session; k: string }[], so: Sort) => {
  const m = so.dir === 'asc' ? 1 : -1, byK = (a: { k: string }, b: { k: string }) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0)
  return rows.slice().sort((a, b) => m * (so.by === 'name' ? (a.s.title || '').localeCompare(b.s.title || '', 'en', { sensitivity: 'base' }) || byK(a, b) : byK(a, b)))
}
const pad = (n: number) => String(n || 0).padStart(15, '0')

export function Sport() {
  const [view, setView] = useUi<View>('sportView', 'log')
  const exercises = useExercises()
  const w = useSportWriter()
  const sw = (
    <div className="toolbar">
      <div className="chips">{VIEWS.map(([k, l]) => <Chip key={k} on={view === k} onClick={() => setView(k)}>{l}</Chip>)}</div>
    </div>
  )
  const seed = !exercises.length && (
    <div className="note">Your exercise list is empty. <button className="btn ghost" onClick={() => w.seedExercises()}>Add the starter exercises</button></div>
  )
  if (view === 'ex') return <><Ruler title="Exercises" />{sw}{seed}<ExerciseList /></>
  if (view === 'prog') return <><Ruler title="Programming" />{sw}{seed}<Programs /></>
  if (view === 'all') return <><Ruler title="All sessions" />{sw}<AllSessions /></>
  return <><Ruler />{sw}{seed}<DaySessions /></>
}

function FoldBtn({ list, closed, setClosed }: { list: Session[]; closed: (s: Session) => boolean; setClosed: (ids: string[], c: boolean) => void }) {
  if (!list.length) return null
  const anyOpen = list.some((s) => !closed(s))
  return <button className="btn ghost" onClick={() => setClosed(list.map((s) => s.id), anyOpen)}>{anyOpen ? 'Minimise all' : 'Expand all'}</button>
}

function DaySessions() {
  const { date } = useDate()
  const list = useSessionsOn(date).sort(byTime)
  const [add, setAdd] = useState(false)
  const [closedMap, setClosedMap] = useUi<Record<string, boolean>>('sessClosed', {})
  const closed = (s: Session) => !!closedMap[s.id]
  const setClosed = (ids: string[], c: boolean) => setClosedMap({ ...closedMap, ...Object.fromEntries(ids.map((i) => [i, c])) })
  return (
    <>
      {list.length ? list.map((s) => <div key={s.id} data-rid={s.id}><SessionBlock s={s} closed={closed(s)} toggle={() => setClosed([s.id], !closed(s))} /></div>)
        : <div className="note">No session on this day yet.</div>}
      <div className="toolbar">
        <button className="btn" onClick={() => setAdd(true)}>+ Add session</button>
        <FoldBtn list={list} closed={closed} setClosed={setClosed} />
      </div>
      {add && <AddSession onClose={() => setAdd(false)} />}
    </>
  )
}

function AllSessions() {
  const all = useAllSessions()
  const [sort, setSort] = useUi<Sort>('sessSort', { by: 'date', dir: 'desc' })
  const [openIds, setOpenIds] = useUi<string[]>('allOpen', [])   // remembered per device, like every other fold
  const open = new Set(openIds), setOpen = (n: Set<string>) => setOpenIds([...n])
  const rows = sortRows(all.map((s) => ({ s, k: `${s.date}|${s.time || '99:99'}|${pad(s.created)}` })), sort)
  const closed = (s: Session) => !open.has(s.id)
  const setClosed = (ids: string[], c: boolean) => { const n = new Set(open); ids.forEach((i) => (c ? n.delete(i) : n.add(i))); setOpen(n) }
  if (!rows.length) return <div className="note">No sessions logged yet. Add one in the Day view.</div>
  return (
    <>
      <SortBar sort={sort} setSort={setSort} />
      <div className="toolbar"><FoldBtn list={all} closed={closed} setClosed={setClosed} /></div>
      {rows.map((r) => <div key={r.s.id} data-rid={r.s.id}><SessionBlock s={r.s} inAll closed={closed(r.s)} toggle={() => setClosed([r.s.id], !closed(r.s))} /></div>)}
    </>
  )
}

function Programs() {
  const progs = usePrograms()
  const [filter, setFilter] = useUi<'all' | Kind>('progFilter', 'all')
  const [sort, setSort] = useUi<Sort>('progSort', { by: 'date', dir: 'desc' })
  const [closedMap, setClosedMap] = useUi<Record<string, boolean>>('progClosed', {})
  const [add, setAdd] = useState(false)
  const shown = progs.filter((t) => filter === 'all' || t.kind === filter)
  const rows = sortRows(shown.map((s) => ({ s, k: pad(s.created) })), sort)
  const closed = (s: Session) => !!closedMap[s.id]
  const setClosed = (ids: string[], c: boolean) => setClosedMap({ ...closedMap, ...Object.fromEntries(ids.map((i) => [i, c])) })
  return (
    <>
      <div className="note">Predefine sessions here with target sets, reps and loads. They appear as choices whenever you add a session.</div>
      <div className="sortbar">Show
        <div className="chips" role="group" aria-label="Filter by type of sport">
          {(['all', ...KINDS] as ('all' | Kind)[]).map((k) => (
            <Chip key={k} on={filter === k} onClick={() => setFilter(k)}>
              {k === 'all' ? 'All' : KIND[k]}<small>{k === 'all' ? progs.length : progs.filter((t) => t.kind === k).length}</small>
            </Chip>
          ))}
        </div>
      </div>
      {rows.length > 1 && <SortBar sort={sort} setSort={setSort} />}
      {rows.length ? rows.map((r) => <div key={r.s.id} data-rid={r.s.id}><SessionBlock s={r.s} isTpl closed={closed(r.s)} toggle={() => setClosed([r.s.id], !closed(r.s))} /></div>)
        : <div className="note">{filter === 'all' ? 'No programmed sessions yet.' : `No programmed ${filter} sessions yet.`}</div>}
      <div className="toolbar">
        <button className="btn" onClick={() => setAdd(true)}>+ New programmed session</button>
        <FoldBtn list={shown} closed={closed} setClosed={setClosed} />
      </div>
      {add && <AddSession isTpl initialKind={filter === 'all' ? 'strength' : filter} onClose={() => setAdd(false)} onProgKind={(k) => { if (filter !== 'all' && filter !== k) setFilter('all') }} />}
    </>
  )
}

// ---------------------------------------------------------------- one session or programme
function SessionBlock({ s, isTpl, closed, toggle, inAll }: { s: Session; isTpl?: boolean; closed: boolean; toggle: () => void; inAll?: boolean }) {
  const { setDate } = useDate()
  const w = useSportWriter()
  const confirm = useConfirm()
  const all = useAllSessions(!isTpl)
  const exercises = useExercises()
  const [pick, setPick] = useState<{ swap?: SItem } | null>(null)
  const scope = useRef<HTMLDivElement>(null)
  const drag = useDragSort(scope, (id, t) => w.setItems(s, !!isTpl, (items) => {
    const it = items.find((x) => x.id === id)
    if (!it) return items
    const rest = items.filter((x) => x.id !== id)
    const i = t.beforeId ? rest.findIndex((x) => x.id === t.beforeId) : rest.length
    rest.splice(i < 0 ? rest.length : i, 0, it)
    return rest
  }), '.it[data-id]')
  const nameOf = (it: SItem) => exercises.find((x) => x.id === it.exercise_id)?.name ?? it.name
  const dx = s.date ? parse(s.date) : null
  const dateTxt = inAll && dx ? `${dx.getDate()} ${MON[dx.getMonth()]} ${dx.getFullYear()}` : null
  const del = () => confirm({
    title: isTpl ? 'Delete this programmed session?' : 'Delete this session?',
    detail: (s.title || KIND[s.kind]) + (s.items.length ? `, ${s.items.length} exercise${s.items.length === 1 ? '' : 's'}` : ''),
    yes: () => (isTpl ? w.deleteProgram(s.id) : w.deleteSession(s)),
  })
  const patch = (p: Partial<Session>) => w.patchSession(s, !!isTpl, p)
  const setIt = (it: SItem, p: Partial<SItem>) => w.patchItem(s, !!isTpl, it.id, p)
  const num = (it: SItem, k: keyof SItem, ph: string, step = '1') => (
    <NumInput key={k} step={step} placeholder={ph} label={ph} value={(it[k] as number | null | undefined) ?? null}
      onCommit={(v) => setIt(it, { [k]: v, ...(k === 'reps' && !it.reps_mode ? { reps_mode: 'total' as const } : {}) })} />
  )
  const repsTag = (it: SItem) => {
    const ps = it.reps_mode === 'perset'
    return (
      <button className={ps ? 'chip repsmode' : 'chip repsmode on'} title="Switch between reps total and reps per set"
        aria-label={ps ? 'Reps per set. Tap to switch to total reps.' : 'Total reps. Tap to switch to reps per set.'}
        onClick={() => {
          if (ps) setIt(it, { reps: it.reps == null ? null : (it.sets || 1) * it.reps, reps_mode: 'total' })
          else {
            const n = it.sets || 1
            if (it.reps != null && it.reps % n !== 0) { toast(`${it.reps} reps do not divide evenly by ${n} sets. Enter the reps per set yourself.`); setIt(it, { reps: null, reps_mode: 'perset' }) }
            else setIt(it, { reps: it.reps != null ? it.reps / n : null, reps_mode: 'perset' })
          }
        }}>{ps ? 'reps per set' : 'reps total'}</button>
    )
  }
  const head = (
    <div className="sess-h">
      <button className="xbtn tog" aria-label={closed ? 'Expand session' : 'Minimise session'} aria-expanded={!closed} onClick={toggle}>{closed ? '▸' : '▾'}</button>
      {closed ? (
        <button className="sess-t" onClick={toggle}>
          <b>{s.title || KIND[s.kind]}</b>
          <small>{[dateTxt, isTpl ? null : s.time, sessSummary(s) || `${s.items.length} exercise${s.items.length === 1 ? '' : 's'}`].filter(Boolean).join('   ')}</small>
        </button>
      ) : <TextCommit label="Session name" value={s.title} onCommit={(v) => patch({ title: v })} />}
      <span className="kind">{KIND[s.kind]}</span>
      {isTpl && <button className="xbtn dup" aria-label={`Duplicate ${s.title || KIND[s.kind]}`} title="Duplicate"
        onClick={async () => reveal(await w.createProgram({ kind: s.kind, title: `${s.title || KIND[s.kind]} (copy)`, created: Date.now(), items: s.items.map((i) => ({ ...i, id: randomId() })) }))}>⧉</button>}
      {!closed && <button className="xbtn" aria-label="Delete session" onClick={del}>×</button>}
    </div>
  )
  if (closed) return <section className="sec" style={{ marginTop: 8 }}><div className="sheet">{head}</div></section>
  const known = s.rpe == null || EFFORT.some(([n]) => n === s.rpe)
  return (
    <section className="sec" style={{ marginTop: 8 }}>
      <div className="sheet" ref={scope}>
        {head}
        {!isTpl && (
          <>
            <div className="it-f" style={{ padding: '0 6px 8px 16px' }}>
              <input type="date" value={s.date} aria-label="Session date" onChange={(e) => {
                const to = e.target.value
                if (!to) return
                w.moveSession(s, to)
                if (!inAll) setDate(to)
              }} />
              <input type="time" value={s.time || ''} aria-label="Session time" onChange={(e) => patch({ time: e.target.value || null })} />
            </div>
            <div className="it-f" style={{ padding: '0 6px 10px 16px' }}>
              <NumInput step="1" placeholder="min" label="min" value={s.duration_min ?? null} onCommit={(v) => patch({ duration_min: v })} />
              <span>min</span>
              <select aria-label="Effort of the session" style={{ width: 'auto', minWidth: 150, flex: 1 }} value={s.rpe == null ? '' : String(s.rpe)}
                onChange={(e) => { const v = parseFloat(e.target.value); patch({ rpe: isNaN(v) ? null : v }) }}>
                <option value="">effort</option>
                {EFFORT.map(([n, l]) => <option key={n} value={n}>{n}  {l}</option>)}
                {!known && <option value={s.rpe!}>{s.rpe}  other</option>}
              </select>
              <span className="sess-sum">{sessSummary(s)}</span>
            </div>
          </>
        )}
        {s.items.map((it) => {
          const lp = !isTpl && s.date ? lastPerf(all, it.exercise_id, s.id, s.date) : null
          const x = lp ? parse(lp.d) : null
          const name = nameOf(it)
          const cls = ['it', drag.dragId === it.id && 'drag', drag.target?.beforeId === it.id && drag.dragId && 'drop-before'].filter(Boolean).join(' ')
          return (
            <div key={it.id} className={cls} data-id={it.id}>
              <div className="it-h">
                <button className="grip" aria-label={`Move ${name}: drag, or use the arrow keys`} title="Drag to reorder"
                  onPointerDown={(ev) => drag.start(ev, it.id)}
                  onKeyDown={(ev) => {
                    const dir = ev.key === 'ArrowUp' ? -1 : ev.key === 'ArrowDown' ? 1 : 0
                    if (!dir) return
                    ev.preventDefault()
                    w.setItems(s, !!isTpl, (items) => {
                      const i = items.findIndex((z) => z.id === it.id), j = i + dir
                      if (i < 0 || j < 0 || j >= items.length) return items
                      const a = items.slice(); a.splice(i, 1); a.splice(j, 0, items[i]); return a
                    })
                  }}>≡</button>
                <button className="it-n it-sw" aria-label={`Change exercise: ${name}`} title="Tap to swap the exercise" onClick={() => setPick({ swap: it })}>{name}</button>
                <button className="xbtn" aria-label={`Remove ${name}`}
                  onClick={() => confirm({ title: `Remove “${name}” from this ${isTpl ? 'programme' : 'session'}?`, detail: perfText(it, s.kind), label: 'Remove', yes: () => w.setItems(s, !!isTpl, (items) => items.filter((z) => z.id !== it.id)) })}>×</button>
              </div>
              {lp && x && perfText(lp.it, s.kind) ? <small>last time: {perfText(lp.it, s.kind)}   ({x.getDate()} {MON[x.getMonth()]})</small> : null}
              <div className="it-f">
                {s.kind === 'cardio' ? (
                  <>
                    {num(it, 'duration_min', 'min', '0.5')}<span>min</span>{num(it, 'distance_km', 'km', '0.1')}<span>km</span>
                    {!isTpl && <>{num(it, 'avg_hr', 'avg')}<span>avg bpm</span>{num(it, 'max_hr', 'max')}<span>max bpm</span>{num(it, 'device_kcal', 'kcal')}<span>kcal</span></>}
                  </>
                ) : (
                  <>
                    {num(it, 'sets', 'sets')}<span>sets</span>{num(it, 'reps', 'reps')}{repsTag(it)}{num(it, 'load_kg', 'kg', '0.5')}<span>kg</span>
                    {s.kind === 'strength' ? <>{num(it, 'rest_sec', 'rest', '5')}<span>s rest</span></> : <>{num(it, 'hold_sec', 'hold', '5')}<span>s hold</span></>}
                  </>
                )}
              </div>
              <TextCommit label="Note" placeholder={isTpl ? 'note, e.g. tempo or target' : 'note'} value={it.note || ''} onCommit={(v) => setIt(it, { note: v })} />
            </div>
          )
        })}
        {drag.dragId && drag.target && drag.target.beforeId == null && <div className="drop-line" />}
        <div className="block"><button className="btn ghost" onClick={() => setPick({})}>+ Add exercise</button></div>
      </div>
      {pick && <ExercisePicker s={s} isTpl={!!isTpl} swap={pick.swap} all={all} onClose={() => setPick(null)} />}
    </section>
  )
}

function ExercisePicker({ s, isTpl, swap, all, onClose }: { s: Session; isTpl: boolean; swap?: SItem; all: Session[]; onClose: () => void }) {
  const exercises = useExercises()
  const w = useSportWriter()
  const [q, setQ] = useState('')
  const ql = q.trim().toLowerCase()
  const mine = exercises.filter((x) => x.kind === s.kind)
  const list = mine.filter((x) => !ql || x.name.toLowerCase().includes(ql)).sort((a, b) => (b.use_count || 0) - (a.use_count || 0) || a.name.localeCompare(b.name, 'en'))
  const addEx = async (x: Exercise) => {
    if (swap) {   // swap keeps sets, reps, load and note
      await w.patchItem(s, isTpl, swap.id, { exercise_id: x.id, name: x.name })
    } else {
      const lp = isTpl || !s.date ? null : lastPerf(all, x.id, s.id, s.date)
      const it = newItem(s.kind, x, lp?.it ?? {}, !isTpl)
      await w.setItems(s, isTpl, (items) => [...items, it])
      reveal(it.id)
    }
    await w.bumpExercise(x)
    onClose()
  }
  return (
    <Sheet title={swap ? `Replace “${swap.name}”` : `Add ${s.kind} exercise`} onClose={onClose}>
      {swap && <div className="note" style={{ padding: '0 0 8px' }}>Sets, reps, load and the note stay as they are.</div>}
      <input type="search" placeholder="Search or type a new name" value={q} autoFocus aria-label="Search exercises" onChange={(e) => setQ(e.target.value)} />
      {list.map((x) => <button key={x.id} className="res" onClick={() => addEx(x)}><span>{x.name}</span></button>)}
      {ql && !mine.some((x) => x.name.toLowerCase() === ql) && (
        <button className="res" onClick={async () => addEx(await w.addExercise(q.trim(), s.kind))}><span>Create “{q.trim()}”</span><small>new {s.kind} exercise</small></button>
      )}
      <div style={{ marginTop: 12 }}><button className="btn ghost" onClick={onClose}>Close</button></div>
    </Sheet>
  )
}

function AddSession({ isTpl, initialKind = 'strength', onClose, onProgKind }: { isTpl?: boolean; initialKind?: Kind; onClose: () => void; onProgKind?: (k: Kind) => void }) {
  const { date } = useDate()
  const w = useSportWriter()
  const progs = usePrograms()
  const all = useAllSessions()
  const [kind, setKind] = useState<Kind | 'past'>(initialKind)
  const [q, setQ] = useState('')
  const mk = async (tpl: Session | null) => {
    const k = kind as Kind
    const base = { kind: k, created: Date.now(), title: tpl ? tpl.title : isTpl ? `New ${k} session` : KIND[k] }
    if (isTpl) { const id = await w.createProgram({ ...base, items: [] }); onProgKind?.(k); onClose(); reveal(id); return }
    const items = (tpl?.items || []).map((i) => {
      const it: SItem = { ...i, id: randomId() }
      const lp = lastPerf(all, i.exercise_id, null, date)
      if (lp) { if (lp.it.note) it.note = lp.it.note; if (lp.it.load_kg != null) it.load_kg = lp.it.load_kg }
      return it
    })
    const id = await w.createSession(date, { ...base, time: nowHM(), items })
    onClose()
    reveal(id)
  }
  const copyPast = async (src: Session) => {
    if (isTpl) {
      const items = src.items.map((i) => { const c: SItem = { ...i, id: randomId() }; delete c.avg_hr; delete c.max_hr; delete c.device_kcal; return c })
      const id = await w.createProgram({ kind: src.kind, title: src.title || KIND[src.kind], created: Date.now(), items })
      onProgKind?.(src.kind)
      toast(`Programme created from ${shortDate(src.date!)}.`)
      reveal(id)
    } else {
      const id = await w.createSession(date, { kind: src.kind, title: src.title, created: Date.now(), time: nowHM(), duration_min: src.duration_min ?? null, rpe: src.rpe ?? null, copied_from: src.date, items: src.items.map((i) => ({ ...i, id: randomId() })) })
      toast(`Copied from ${shortDate(src.date!)}.`)
      reveal(id)
    }
    onClose()
  }
  const past = useMemo(() => {
    const ql = q.toLowerCase().trim()
    return all.filter((x) => (isTpl ? (x.date ?? '') <= today() : (x.date ?? '') < date))
      .filter((x) => !ql || (x.title || '').toLowerCase().includes(ql) || x.items.some((i) => (i.name || '').toLowerCase().includes(ql)))
      .sort((a, b) => ((a.date ?? '') < (b.date ?? '') ? 1 : (a.date ?? '') > (b.date ?? '') ? -1 : (b.time || '') < (a.time || '') ? -1 : 1))
      .slice(0, 60)
  }, [all, q, isTpl, date])
  const tpls = kind === 'past' ? [] : progs.filter((t) => t.kind === kind)
  return (
    <Sheet title={isTpl ? 'New programmed session' : 'Add session'} onClose={onClose}>
      <div className="chips" style={{ marginBottom: 12 }}>
        {[...KINDS, 'past' as const].map((k) => <Chip key={k} on={kind === k} onClick={() => { setKind(k); setQ('') }}>{k === 'past' ? 'Past' : KIND[k]}</Chip>)}
      </div>
      {kind === 'past' ? (
        <>
          <input type="search" placeholder="Search by title or exercise" value={q} aria-label="Search past sessions" onChange={(e) => setQ(e.target.value)} />
          {past.map((x) => (
            <button key={x.id} className="res" onClick={() => copyPast(x)}>
              <span><b style={{ display: 'block', fontWeight: 500 }}>{x.title || KIND[x.kind]}</b>
                <small style={{ display: 'block', whiteSpace: 'normal' }}>{x.items.slice(0, 4).map((i) => i.name).join(', ')}{x.items.length > 4 ? ' …' : ''}</small></span>
              <small style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{shortDate(x.date!).split(', ')[1]}  <span className="kind">{KIND[x.kind]}</span></small>
            </button>
          ))}
          {!past.length && <div className="note" style={{ padding: '10px 0' }}>{q ? 'No past session matches.' : isTpl ? 'No sessions logged yet.' : `No sessions before ${shortDate(date)}.`}</div>}
          <div className="note" style={{ padding: '8px 0 0' }}>
            {isTpl ? 'The new programme takes the exercises, sets, reps, loads, rest and notes. Heart rate and calories of that day are left out.' : `The copy keeps exercises, sets, reps, loads and notes, and lands on ${shortDate(date)}.`}
          </div>
        </>
      ) : isTpl ? (
        <button className="btn" onClick={() => mk(null)}>Create {kind} session</button>
      ) : (
        <>
          <button className="res" onClick={() => mk(null)}><span>Empty {kind} session</span></button>
          {tpls.map((t) => <button key={t.id} className="res" onClick={() => mk(t)}><span>{t.title}</span><small>{t.items.length} exercise{t.items.length === 1 ? '' : 's'}</small></button>)}
          {!tpls.length && <div className="note" style={{ padding: '10px 0' }}>No programmed {kind} sessions yet. Create them under Programming.</div>}
        </>
      )}
      <div style={{ marginTop: 12 }}><button className="btn ghost" onClick={onClose}>Close</button></div>
    </Sheet>
  )
}

function ExerciseList() {
  const exercises = useExercises()
  const all = useAllSessions()
  const progs = usePrograms()
  const w = useSportWriter()
  const confirm = useConfirm()
  const [kind, setKind] = useUi<Kind>('exKind', 'strength')
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  const list = exercises.filter((x) => x.kind === kind).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
  const exists = (n: string, except?: Exercise) => exercises.some((x) => x !== except && x.kind === kind && x.name.toLowerCase() === n.toLowerCase())
  const usage = (id: string) => ({ n: all.filter((s) => s.items.some((i) => i.exercise_id === id)).length, m: progs.filter((t) => t.items.some((i) => i.exercise_id === id)).length })
  const add = () => {
    const n = name.trim()
    if (!n) return
    if (exists(n)) { setMsg(`“${n}” already exists.`); return }
    w.addExercise(n, kind); setName(''); setMsg('')
  }
  return (
    <>
      <div className="toolbar">
        <div className="chips">{KINDS.map((k) => <Chip key={k} on={kind === k} onClick={() => setKind(k)}>{KIND[k]}<small>{exercises.filter((x) => x.kind === k).length}</small></Chip>)}</div>
      </div>
      <div className="toolbar">
        <input type="text" placeholder={`New ${kind} exercise`} aria-label="Name of the new exercise" style={{ flex: 1, minWidth: 0 }} value={name}
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
        <button className="btn" onClick={add}>Add</button>
      </div>
      {msg && <div className="note err" style={{ padding: '6px 16px 0' }} aria-live="polite">{msg}</div>}
      <section className="sec">
        <div className="sheet">
          {list.length ? list.map((x) => {
            const u = usage(x.id), used = u.n + u.m > 0
            const txt = [u.n ? `${u.n} session${u.n === 1 ? '' : 's'}` : null, u.m ? `${u.m} programme${u.m === 1 ? '' : 's'}` : null].filter(Boolean).join(', ')
            return (
              <div key={x.id} className="row" style={{ paddingRight: 6 }}>
                <TextCommit label="Exercise name" value={x.name} onCommit={(v) => { const t = v.trim(); if (t && !exists(t, x)) w.renameExercise(x, t) }} />
                <small style={{ color: 'var(--muted)', whiteSpace: 'nowrap', fontSize: 13 }}>{used ? txt : 'unused'}</small>
                <button className="xbtn" aria-label={`Delete ${x.name}`} onClick={() => confirm({
                  title: `Delete “${x.name}”?`,
                  detail: used ? `It is logged in ${txt}. Those entries stay as they are. The exercise only disappears from the list of choices.` : 'It has never been logged.',
                  yes: () => w.deleteExercise(x.id),
                })}>×</button>
              </div>
            )
          }) : <div className="empty" style={{ paddingTop: 12 }}>No {kind} exercises yet.</div>}
        </div>
      </section>
    </>
  )
}
