import { reveal } from '../lib/reveal'
import { useMemo, useState } from 'react'
import { Ruler } from '../components/Ruler'
import { Chip, FoldAllBtn, NumInput, Section, SortBar, TextCommit, useUi, type Sort } from '../components/ui'
import { useConfirm } from '../components/Sheet'
import { useDayWriter, useProfile } from '../data/dayStore'
import { usePlanWriter } from '../data/planStore'
import * as E from '../engine'
import { ageOn } from '../day/calc'
import { addDays, fmt, longDate, parse, shortDate, today } from '../lib/dates'
import { PALS, palDigits } from '../day/config'

const dm = (d: string) => shortDate(d).split(', ')[1]
const KINDS = E.KINDS


export function Diet() {
  const S = E.useEngineState()
  const w = usePlanWriter()
  const [closed, setClosed] = useUi<Record<string, boolean>>('sprintClosed', {})
  const [sort, setSort] = useUi<Sort>('sprintSort', { by: 'date', dir: 'desc' })
  if (!S) return <><Ruler title="Diet" /><Profile /><div className="note">Loading…</div></>
  E.setEngineState(S)
  const list: E.Sprint[] = S.sprints
  const m = sort.dir === 'asc' ? 1 : -1, key = (x: E.Sprint) => `${x.start}|${String(x.created || 0).padStart(15, '0')}`
  const rows = list.slice().sort((a, b) => m * (sort.by === 'name' ? (a.name || '').localeCompare(b.name || '', 'en', { sensitivity: 'base' }) || (key(a) < key(b) ? -1 : 1) : key(a) < key(b) ? -1 : 1))
  const add = async () => {
    const lw = E.weightFor(today()), lb = E.latestBf()
    const s = E.newSprint(`Diet sprint ${list.length + 1}`, lw, lb ? lb.v : null)
    reveal(await w.createSprint({ ...s, created: Date.now() }))
  }
  return (
    <>
      <Ruler title="Diet" />
      <Profile />
      <section className="sec"><div className="sec-h">Diet sprints<small>{list.length ? `${list.length} sprint${list.length === 1 ? '' : 's'}` : ''}</small></div></section>
      <div className="toolbar" style={{ paddingTop: 0 }}>
        <button className="btn" onClick={add}>+ New diet sprint</button>
        <FoldAllBtn ids={list.map((x) => x.id)} closed={closed} setClosed={setClosed} />
      </div>
      {rows.length > 1 && <SortBar sort={sort} setSort={setSort} />}
      {rows.length ? rows.map((p) => <div key={p.id} data-rid={p.id}><SprintBlock p={p} S={S} closed={!!closed[p.id]} toggle={() => setClosed({ ...closed, [p.id]: !closed[p.id] })} /></div>)
        : <div className="note">No sprint yet. A sprint holds one diet: its goal, the forecast and, at the end, the review of estimate against data.</div>}
    </>
  )
}

function Profile() {
  const pr = useProfile()
  const w = useDayWriter()
  return (
    <Section title="Profile">
      <div className="row"><span className="row-l">Sex</span>
        <div className="chips"><Chip on={pr.sex === 'male'} onClick={() => w.setProfile({ sex: 'male' })}>male</Chip><Chip on={pr.sex === 'female'} onClick={() => w.setProfile({ sex: 'female' })}>female</Chip></div>
      </div>
      <label className="row"><span className="row-l">Date of birth</span>
        <input type="date" value={pr.birth_date} max={today()} aria-label="Date of birth" onChange={(e) => {
          const v = e.target.value
          if (v && v < today()) { const a = ageOn({ ...pr, birth_date: v }); if (a >= 10 && a <= 110) w.setProfile({ birth_date: v }) }
        }} />
      </label>
      <div className="row"><span className="row-l">Age</span><b style={{ fontVariantNumeric: 'tabular-nums' }}>{ageOn(pr)} years</b></div>
      <label className="row"><span className="row-l">Height</span><span className="row-r">
        <NumInput step="1" label="Height" value={pr.height_cm} onCommit={(v) => v && v > 0 && w.setProfile({ height_cm: v })} /><span className="unit">cm</span></span>
      </label>
    </Section>
  )
}

function SprintBlock({ p, S, closed, toggle }: { p: E.Sprint; S: E.EngineState; closed: boolean; toggle: () => void }) {
  const w = usePlanWriter()
  const confirm = useConfirm()
  const [info, setInfo] = useState<string | null>(null)
  const [src, setSrc] = useUi<'mine' | 'demo'>('reviewSrc', 'mine')
  const save = (patch: Partial<E.Sprint>) => w.saveSprint({ ...p, ...patch })
  const kind = p.kind || 'loss', t = today(), end = E.sprintEnd(p), G = E.goal(p), pn = E.planNumbers(p), lb = E.latestBf()
  const status = p.start > t ? 'planned' : end < t ? 'finished' : `day ${Math.round((parse(t).getTime() - parse(p.start).getTime()) / 864e5) + 1} of ${pn.n}`
  const head = (
    <div className="sess-h">
      <button className="xbtn tog" aria-label={closed ? 'Expand sprint' : 'Minimise sprint'} aria-expanded={!closed} onClick={toggle}>{closed ? '▸' : '▾'}</button>
      {closed ? (
        <button className="sess-t" onClick={toggle}>
          <b>{p.name}</b>
          <small>{dm(p.start)} to {dm(end)} {parse(end).getFullYear()}   {kind === 'maintain' ? `hold ${fmt(p.startWeight, 1)} kg` : G.err ? 'goal incomplete' : `${fmt(G.amount, 1)} kg to ${kind === 'gain' ? 'gain' : 'lose'}`}   {KINDS.find((x) => x[0] === kind)![1].toLowerCase()}</small>
        </button>
      ) : <TextCommit label="Name of the sprint" value={p.name} onCommit={(v) => save({ name: v.trim() || p.name })} />}
      <span className="kind">{status}</span>
      {!closed && <button className="xbtn" aria-label="Delete sprint" onClick={() => confirm({ title: `Delete “${p.name}”?`, detail: 'Only the plan is deleted. Everything you logged on those days stays.', yes: () => w.deleteSprint(p.id) })}>×</button>}
    </div>
  )
  if (closed) return <div className="sprint" style={{ marginTop: 8 }}><div className="sheet">{head}</div></div>

  const setKind = (k: E.SprintKind) => {
    if (k === kind) return
    const was = kind === 'gain' ? [50, 5600] : [22, 7700], now = k === 'gain' ? [50, 5600] : [22, 7700]
    const patch: Partial<E.Sprint> = { kind: k }
    if (p.leanShare === was[0] && p.kcalPerKg === was[1]) { patch.leanShare = now[0]; patch.kcalPerKg = now[1] }   // untouched defaults follow the kind
    if (p.goalMode !== 'bf') { const d = Math.abs((p.targetWeight || p.startWeight) - p.startWeight) || 4; patch.targetWeight = Math.round((p.startWeight + (k === 'gain' ? d : -d)) * 10) / 10 }
    save(patch)
  }
  type NumKey = 'startWeight' | 'targetWeight' | 'startBf' | 'goalBf' | 'weeks' | 'kcalPerKg' | 'pal' | 'leanShare'
  const num = (label: React.ReactNode, unit: string, k: NumKey, min = 0, max = 1e9, zeroOk = false, aria?: string) => (
    <div className="row"><span className="row-l">{label}</span><span className="row-r">
      <NumInput step="0.1" label={aria ?? (typeof label === 'string' ? label : undefined)} value={p[k] ?? null}
        onCommit={(v) => save({ [k]: v == null ? (zeroOk ? 0 : null) : Math.max(min, Math.min(max, v)) })} />
      <span className="unit">{unit}</span></span></div>
  )
  const pos = (label: string, unit: string, k: NumKey, step = '0.1') => (
    <label className="row"><span className="row-l">{label}</span><span className="row-r">
      <NumInput step={step} label={label} value={p[k] ?? null} onCommit={(v) => { if (v != null && v > 0) save({ [k]: v }) }} /><span className="unit">{unit}</span></span></label>
  )
  const iBtn = (ctx: string, label: string) => (
    <button className="ibtn" aria-label={label} aria-expanded={info === ctx} title="Lean mass share and kcal per kg" onClick={() => setInfo(info === ctx ? null : ctx)}>i</button>
  )
  const infoPanel = (ctx: string) => {
    const nearQ = (E.QS as number[]).reduce((a, b) => (Math.abs(b - (p.leanShare || 0)) < Math.abs(a - (p.leanShare || 0)) || (Math.abs(b - (p.leanShare || 0)) === Math.abs(a - (p.leanShare || 0)) && b === 22) ? b : a))
    return (
      <div className="block info" style={{ borderTop: '1px solid var(--line)' }}>
        <p>One kilogram of body weight does not always hold the same energy. Pure body fat holds about 9,400 kcal per kg, lean mass (muscle, water, glycogen) only about 1,800. The larger the lean share of what you lose, the fewer kcal each lost kilogram represents.{kind === 'gain' ? ' The same holds for a gain: the leaner the gain, the fewer kcal each gained kilogram costs. A lean share of 50 % is a common assumption for a controlled gain with strength training.' : ''}</p>
        <div className="ktab" role="table">
          <div className="kth" role="row"><span>Lean share of the {kind === 'gain' ? 'gain' : 'loss'}</span><span>kcal per kg</span></div>
          {(E.QS as number[]).filter((q) => q <= 50 || kind === 'gain').map((q) => {
            const v = q === 22 ? 7700 : Math.round((9400 - 76 * q) / 10) * 10, near = q === nearQ, cur = Math.abs(p.kcalPerKg - v) < 40
            return (
              <button key={q} className={['ktr', near && 'near', cur && 'cur'].filter(Boolean).join(' ')} role="row" onClick={() => save(ctx === 'l' ? { leanShare: q } : { kcalPerKg: v })}>
                <span>{q} %{q === 22 ? '   classic rule' : ''}{near ? '   your lean share' : ''}</span><b>{fmt(v)}{cur ? '   in use' : ''}</b>
              </button>
            )
          })}
        </div>
        <p>{ctx === 'l' ? 'Tap a row to use its lean share. ' : 'Tap a row to use its kcal per kg. '}The two belong together, so check the other field as well. Your lean share is set to {fmt(p.leanShare || 0, (p.leanShare || 0) % 1 ? 1 : 0)} %, and you currently calculate with {fmt(p.kcalPerKg)} kcal per kg.</p>
        <p className="dim">The familiar 7,700 is not the value of pure fat. It already contains a lean share of about 22 %. Values after Kevin Hall (2008): kcal per kg = 9,400 − 76 × lean share in %. A higher figure raises the daily deficit, or surplus, needed for the same change in weight.</p>
      </div>
    )
  }
  const c = E.chart(p)
  const kv = (l: React.ReactNode, v: React.ReactNode, st?: React.CSSProperties) => <div className="kv" style={st}><span>{l}</span><b>{v}</b></div>
  const endDate = addDays(p.start, pn.n)
  return (
    <div className="sprint" style={{ marginTop: 8 }}>
      <div className="sheet">
        {head}
        <div className="block" style={{ paddingTop: 0 }}>
          <div className="chips" role="group" aria-label="Type of sprint">{KINDS.map(([k, l]) => <Chip key={k} on={kind === k} onClick={() => setKind(k)}>{l}</Chip>)}</div>
        </div>
      </div>
      <Section title="Trend">
        <div className="chart" dangerouslySetInnerHTML={{ __html: c.svg }} />
        <div className="legend">
          <span><i style={{ borderColor: 'var(--muted)', borderTopStyle: 'dashed' }} />Plan</span>
          <span><i style={{ borderColor: 'var(--blue)' }} />Actual and projection</span>
          <span><i style={{ borderColor: 'var(--red)' }} />measured</span>
        </div>
      </Section>
      <Section title="Diet goal">
        <label className="row"><span className="row-l">First day</span><input type="date" value={p.start} onChange={(e) => e.target.value && save({ start: e.target.value })} /></label>
        {pos('Start weight', 'kg', 'startWeight')}
        {num('Start body fat', '%', 'startBf', 3, 60)}
        {lb && lb.v !== p.startBf && (
          <div className="block" style={{ paddingTop: 0, borderTop: 0 }}><button className="btn ghost" onClick={() => save({ startBf: lb.v })}>Use latest measurement: {fmt(lb.v, 1)} % on {dm(lb.d)}</button></div>
        )}
        {kind === 'maintain' ? kv('Goal', <span style={{ font: '600 20px var(--cond)' }}>hold {fmt(p.startWeight, 1)} kg</span>, { borderTop: '1px solid var(--line)', background: 'var(--blue-soft)' }) : (
          <>
            <div className="row"><span className="row-l">Goal</span>
              <div className="chips"><Chip on={p.goalMode === 'weight'} onClick={() => save({ goalMode: 'weight' })}>Weight</Chip><Chip on={p.goalMode === 'bf'} onClick={() => save({ goalMode: 'bf' })}>Body fat</Chip></div>
            </div>
            {p.goalMode === 'bf' ? num('Goal body fat', '%', 'goalBf', 3, 60) : pos('Target weight', 'kg', 'targetWeight')}
            {num(<>Lean mass share of the {kind === 'gain' ? 'gain' : 'loss'}{iBtn('l', 'What does the lean mass share mean?')}</>, '%', 'leanShare', 0, kind === 'gain' ? 90 : 50, true, 'Lean mass share')}
            {info === 'l' && infoPanel('l')}
            {G.err ? <div className="note err" style={{ borderTop: '1px solid var(--line)' }}>{G.err}</div> : (
              <>
                {kv(kind === 'gain' ? 'To gain' : 'To lose', <span style={{ font: '600 20px var(--cond)' }}>{fmt(G.amount, 1)} kg</span>, { borderTop: '1px solid var(--line)', background: 'var(--blue-soft)' })}
                {p.goalMode === 'bf' ? kv('Target weight', `${fmt(G.target, 1)} kg`) : G.endBf != null ? kv('Body fat at the target weight', `${fmt(G.endBf, 1)} %`) : null}
                {G.lean != null && kv('Lean mass, start to end', `${fmt(G.lean, 1)}${Math.abs((G.leanEnd ?? 0) - G.lean) > 0.05 ? ` → ${fmt(G.leanEnd, 1)}` : ''} kg`)}
              </>
            )}
          </>
        )}
        {pos('Duration', 'weeks', 'weeks', '1')}
        <div className="row"><span className="row-l">{kind === 'loss' ? 'Last day of diet' : 'Last day of sprint'}</span><b style={{ fontVariantNumeric: 'tabular-nums' }}>{longDate(endDate)}</b></div>
        <label className="row"><span className="row-l">Default activity</span>
          <select aria-label="Default activity" style={{ width: 'auto', maxWidth: '60%' }} value={String(p.pal)} onChange={(e) => save({ pal: parseFloat(e.target.value) })}>
            {(PALS.some(([f]) => f === p.pal) ? PALS : [...PALS, [p.pal, 'custom value'] as [number, string]]).map(([f, l]) => (
              <option key={f} value={f}>{fmt(f, palDigits(f))}  {l}</option>
            ))}
          </select>
        </label>
        <div className="row"><span className="row-l">kcal per kg{iBtn('k', 'What does kcal per kg mean?')}</span><span className="row-r">
          <NumInput step="10" label="kcal per kg" value={p.kcalPerKg} onCommit={(v) => { if (v != null && v >= 4000 && v <= 9500) save({ kcalPerKg: Math.round(v) }) }} /><span className="unit" /></span></div>
        {info === 'k' && infoPanel('k')}
      </Section>
      <Section title="Result">
        {kv('Basal metabolic rate', `${fmt(pn.b)} kcal`)}
        {kv('Daily expenditure', `${fmt(pn.out)} kcal`)}
        {kv(kind === 'gain' ? 'Surplus per day' : kind === 'maintain' ? 'Balance per day' : 'Deficit per day', `${fmt(Math.abs(pn.def))} kcal`)}
        {kv('Calories per day', `${fmt(pn.intake)} kcal`)}
        {kind === 'loss' && <div className="kv"><span>Deficit feasible</span><b className={pn.ok ? 'neg' : 'pos'}>{pn.ok ? 'yes' : 'no, below basal rate'}</b></div>}
      </Section>
      <Review p={p} S={S} src={src} setSrc={setSrc} />
    </div>
  )
}

function Review({ p, S, src, setSrc }: { p: E.Sprint; S: E.EngineState; src: 'mine' | 'demo'; setSrc: (v: 'mine' | 'demo') => void }) {
  const demo = useMemo(() => (src === 'demo' ? E.exampleData() : null), [src])
  const t = today()
  const DS = demo ?? S
  const pv = demo ? { ...p, start: addDays(t, -74), weeks: 10, startWeight: demo.days[addDays(t, -74)].weight ?? p.startWeight } : p
  const R = E.sprintReview(pv, DS)
  const sg = (v: number) => (v < 0 ? '−' : '+') + fmt(Math.abs(v)), sk = (v: number) => (Math.abs(v) < 0.05 ? '' : v < 0 ? '−' : '+') + fmt(Math.abs(v), 1)
  const kv = (l: string, v: string, st?: React.CSSProperties) => <div className="kv" style={st}><span>{l}</span><b>{v}</b></div>
  return (
    <Section title="Review" aside={R.running ? 'interim, the sprint is still running' : 'estimate against your data'}>
      <div className="block"><div className="chips"><Chip on={src === 'mine'} onClick={() => setSrc('mine')}>My data</Chip><Chip on={src === 'demo'} onClick={() => setSrc('demo')}>Example data</Chip></div></div>
      {src === 'demo' && <div className="banner" style={{ margin: '0 16px 12px' }}>Invented example data, 75 days, with a real expenditure set 7 % above the formula. None of it is yours.</div>}
      {!R.ok ? (
        <div className="note" style={{ borderTop: '1px solid var(--line)' }}>
          {!R.started ? 'The sprint has not started yet.' : `Not enough data yet. The first 7 days are skipped because early weight loss is mostly water. After that the review needs at least 10 weigh-ins spread over 14 days and 7 days with food logged. So far: ${R.nW} weigh-in${R.nW === 1 ? '' : 's'} over ${R.span} days, ${R.nFed} day${R.nFed === 1 ? '' : 's'} with food.`}
        </div>
      ) : (
        <>
          {kv('Period evaluated', `${dm(R.from)} to ${dm(R.last)}, ${R.nDays} days`, { borderTop: '1px solid var(--line)' })}
          {kv('Weigh-ins, days with food logged', `${R.nW}, ${R.nFed} (${fmt(R.cover * 100)} %)`)}
          {kv('Weight trend', `${R.slopeWeek < 0 ? '−' : '+'}${fmt(Math.abs(R.slopeWeek), 2)} kg per week`)}
          {kv('Weight change in this period: planned, trend', `${sk(R.planChange)} kg, ${sk(R.trendChange)} kg`)}
          {kv('Average intake logged', `${fmt(R.intake)} kcal`)}
          {kv('Estimated expenditure (formula)', `${fmt(R.est)} kcal`)}
          {kv('Measured expenditure', `${fmt(R.measured)} ± ${fmt(R.unc)} kcal`, { background: 'var(--blue-soft)' })}
          {kv('Gap', `${sg(R.gap)} kcal (${sg(R.gapPct)} %)`)}
          {kv('Activity factor: rated, matching the data', `${fmt(R.rated, 2)}, ${fmt(R.eqPal, 2)}`)}
          {R.lean && kv('Lean share of the weight change, from your body fat values', `${fmt(R.lean.v)} %`)}
          <div className="block info" style={{ borderTop: '1px solid var(--line)' }}>
            <p>{Math.abs(R.gap) <= R.unc ? 'Estimate and data agree within the uncertainty of the weight trend.' : `Your data point to an expenditure ${fmt(Math.abs(R.gapPct))} % ${R.gap > 0 ? 'above' : 'below'} the estimate. In the unit you control, that corresponds to an average activity factor of ${fmt(R.eqPal, 2)} where you rated ${fmt(R.rated, 2)}.`}</p>
            {R.cover < 0.8 && <p>Food was logged on only {fmt(R.cover * 100)} % of the days. If the unlogged days differed from the logged ones, the measured value is off.</p>}
            <p className="dim">The gap cannot say where it comes from: the basal rate formula, the activity ratings, food logging and the kcal per kg value all end up in the same number. Measured expenditure = average intake − weight trend × kcal per kg, from day 8 on. It works the same for loss, gain and maintenance.</p>
          </div>
        </>
      )}
    </Section>
  )
}
