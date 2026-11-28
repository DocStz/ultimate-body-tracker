import { useState } from 'react'
import { Ruler } from '../components/Ruler'
import { Band, useEnergy } from '../components/Band'
import { Chip, NumInput, NumRow, Section, TextCommit, useUi } from '../components/ui'
import { useConfirm } from '../components/Sheet'
import { useDate } from '../state/DateContext'
import { uiGet, uiSet, useCustomTags, useDay, useDayWriter, useProfile, type DayData } from '../data/dayStore'
import { GIRTHS, PALS, SLEEPQ, SPORTS, TAGS, VITALS, palDigits } from '../day/config'
import { durTxt, SKIN_SITES, skinfoldBf, sleepTimes, type SleepPayload } from '../day/calc'
import { fmt, num, today } from '../lib/dates'
import { useHidden } from '../day/visibility'
import { HealthDayImport } from './HealthDayImport'

const valOf = (x: DayData, key: string) => num(x.values[key]?.value_number)
const optsOf = (x: DayData, key: string) => (Array.isArray(x.values[key]?.options) ? (x.values[key].options as string[]) : [])

export function Day() {
  const { date } = useDate()
  const x = useDay(date)
  const w = useDayWriter()
  const setV = (key: string) => (v: number | null) => w.setMetric(date, key, { value_number: v })
  const [girths, setGirths] = useUi('girths', false)
  const H = useHidden(), on = (k: string) => !H.has(k)
  const G = GIRTHS.filter(([k]) => on(`f.${k}`)), V = VITALS.filter(([k]) => on(`f.${k}`))
  const moreFilled = G.slice(1).filter(([k]) => valOf(x, k) != null).length

  return (
    <>
      <Ruler />
      <Band date={date} />
      <HealthDayImport key={date} date={date} />
      {on('day.sleep') && <SleepSection x={x} date={date} H={H} />}
      {on('day.weight') && (
        <Section title="Weight">
          <NumRow label="Weight" unit="kg" value={num(x.dayLog.weight_kg)} onCommit={(v) => w.setDayLog(date, { weight_kg: v })} />
        </Section>
      )}
      {on('day.girths') && G.length > 0 && (
        <Section title="Circumferences" aside="usually weekly">
          {G.slice(0, girths ? G.length : 1).map(([k, l]) => (
            <NumRow key={k} label={l} unit="cm" value={valOf(x, k)} onCommit={setV(k)} />
          ))}
          {G.length > 1 && (
            <div className="block" style={{ borderTop: '1px solid var(--line)' }}>
              <button className="btn ghost" aria-expanded={girths} onClick={() => setGirths(!girths)}>
                {girths ? `Show ${G[0][1].toLowerCase()} only` : `Show all ${G.length}${moreFilled ? `   (${moreFilled} more filled in today)` : ''}`}
              </button>
            </div>
          )}
        </Section>
      )}
      {on('day.vitals') && V.length > 0 && (
        <Section title="Vitals" fold="vitals" summary={(() => { const n = V.filter(([k]) => valOf(x, k) != null).length; return n ? `${n} of ${V.length} filled` : 'nothing entered' })()}>
          {V.map(([k, l, u, st]) => <NumRow key={k} label={l} unit={u} step={st} value={valOf(x, k)} onCommit={setV(k)} />)}
        </Section>
      )}
      {on('day.bodyfat') && <BodyFat x={x} date={date} />}
      {on('day.training') && (on('f.training_tags') || on('f.steps')) && (
        <Section title="Training" aside="what you did today">
          {on('f.training_tags') && (
            <div className="block">
              <div className="chips">
                {SPORTS.map((t) => {
                  const sel = optsOf(x, 'training_tags').includes(t)
                  return <Chip key={t} on={sel} onClick={() => w.toggleOption(date, 'training_tags', t)}>{t}</Chip>
                })}
              </div>
            </div>
          )}
          {on('f.steps') && <NumRow label="Steps" unit="steps" step="1" value={valOf(x, 'steps')} onCommit={(v) => w.setMetric(date, 'steps', { value_number: v == null ? null : Math.round(v) })} />}
        </Section>
      )}
      {on('day.activity') && <Activity x={x} date={date} />}
      {on('day.tags') && <DayTags x={x} date={date} />}
      {on('day.state') && <Section title="State" aside="energy and mood in one tap"><AffectGrid x={x} date={date} /></Section>}
      {on('day.comment') && (
        <Section title="Comment">
          <div className="block">
            <TextCommit multiline label="Comment" value={String(x.dayLog.comment ?? '')} onCommit={(v) => w.setDayLog(date, { comment: v || null })} />
          </div>
        </Section>
      )}
    </>
  )
}

function SleepSection({ x, date, H }: { x: DayData; date: string; H: Set<string> }) {
  const w = useDayWriter()
  const sl = (x.sleep || { date }) as unknown as SleepPayload
  const T = sleepTimes(sl, date)
  const set = (k: string, v: string) => w.setSleep(date, { [k]: v || null })
  const dt = (label: string, dk: string, tk: 'bed_time' | 'wake_time', dval: string) => (
    <div className="block dt">
      <div className="row-l">{label}</div>
      <div className="dt-in">
        <input type="date" value={dval} max={today()} aria-label={`${label}, date`} onChange={(e) => set(dk, e.target.value)} />
        <input type="time" value={sl[tk] || ''} aria-label={`${label}, time`} onChange={(e) => set(tk, e.target.value)} />
      </div>
    </div>
  )
  return (
    <Section title="Sleep" aside="last night" fold="sleep" summary={T.bad ? 'check the dates' : T.min != null ? durTxt(T.min) : 'nothing entered'}>
      {dt('Time to bed', 'bed_date', 'bed_time', T.bedDate)}
      {dt('Time awaking', 'wake_date', 'wake_time', T.wakeDate)}
      <div className="row">
        <span className="row-l">Sleep time</span>
        <b className={T.bad ? 'sleepdur bad' : 'sleepdur'}>{T.bad ? 'check the dates' : durTxt(T.min)}</b>
      </div>
      {!H.has('f.sleep_quality') && <div className="block">
        <div style={{ marginBottom: 8 }}>Quality</div>
        <div className="chips" role="group" aria-label="Subjective sleep quality">
          {SLEEPQ.map(([n, l]) => (
            <Chip key={n} on={sl.quality === n} onClick={() => w.setSleep(date, { quality: sl.quality === n ? null : n })}>
              {n}<small>{l}</small>
            </Chip>
          ))}
        </div>
      </div>}
      {!H.has('f.resting_hr_night') && <NumRow label="Resting heart rate (night)" unit="bpm" step="1" value={valOf(x, 'resting_hr_night')} onCommit={(v) => w.setMetric(date, 'resting_hr_night', { value_number: v })} />}
      {!H.has('f.hrv') && <NumRow label="HRV" unit="ms" step="1" value={valOf(x, 'hrv')} onCommit={(v) => w.setMetric(date, 'hrv', { value_number: v })} />}
    </Section>
  )
}

const SKIN = 'skinfold_3site_self', SCALE = 'scale_bia'

function BodyFat({ x, date }: { x: DayData; date: string }) {
  const w = useDayWriter()
  const profile = useProfile()
  const has = (m: string) => !!x.bf[m]
  const [pick, setPick] = useState<string | null>(null)
  const method = pick ?? (has(SKIN) ? SKIN : has(SCALE) ? SCALE : uiGet('bfMethod', SKIN))
  const choose = (m: string) => { setPick(m); uiSet('bfMethod', m) }
  const sf = x.bf[SKIN] || {}
  const sites = SKIN_SITES(profile.sex)
  const setFold = (field: string) => (v: number | null) => w.setSkinfold(date, field, v, profile)
  const res = skinfoldBf(profile, sf, date)
  // measured with the old sites (men: iliac crest instead of chest): kept, but no longer calculated
  const oldSite = profile.sex !== 'female' && num(sf.skinfold_crest_mm) != null && num(sf.skinfold_chest_mm) == null
  return (
    <Section title="Body fat" fold="bodyfat" summary={(() => { const v = method === SKIN ? res : num(x.bf[SCALE]?.bf_percent); return v != null ? `${fmt(v, 1)} %` : 'nothing entered' })()}>
      <div className="block">
        <div className="chips">
          <Chip on={method === SKIN} onClick={() => choose(SKIN)}>3 skinfolds</Chip>
          <Chip on={method === SCALE} onClick={() => choose(SCALE)}>Value from scale</Chip>
        </div>
      </div>
      {method === SKIN ? (
        <>
          {sites.map(([k, l]) => <NumRow key={k} label={l} unit="mm" value={num(sf[k])} onCommit={setFold(k)} />)}
          <div className="row"><span className="row-l">Body fat, calculated<small className="sub">Jackson-Pollock 3-site ({profile.sex === 'female' ? 'women' : 'men'}), Siri</small></span><b>{res != null ? `${fmt(res, 1)} %` : '–'}</b></div>
          {oldSite && <div className="note">Older measurement with iliac crest ({fmt(num(sf.skinfold_crest_mm)!, 1)} mm). The men's formula uses the chest; this day is not calculated.</div>}
        </>
      ) : (
        <NumRow label="Body fat" unit="%" value={num(x.bf[SCALE]?.bf_percent)} onCommit={(v) => w.setBodyFat(date, SCALE, { bf_percent: v })} />
      )}
    </Section>
  )
}

function Activity({ x, date }: { x: DayData; date: string }) {
  const w = useDayWriter()
  const pal = num(x.dayLog.activity_factor)
  const manual = x.dayLog.activity_factor_source === 'manual'
  const en = useEnergy(date)
  const def = en.pal
  return (
    <Section title="Activity" aside={pal ? 'your rating of the whole day' : `default ${fmt(def, 3)} applies until you rate the day`}>
      <div className="block">
        <div className="chips">
          {PALS.map(([f, l]) => (
            <Chip key={f} on={pal === f && !manual}
              onClick={() => w.setDayLog(date, { activity_factor: pal === f && !manual ? null : f, activity_factor_source: pal === f && !manual ? null : 'preset' })}>
              {fmt(f, palDigits(f))}<small>{l}</small>
            </Chip>
          ))}
          <Chip on={manual} expanded={manual}
            onClick={() => w.setDayLog(date, manual ? { activity_factor: null, activity_factor_source: null } : { activity_factor_source: 'manual' })}>
            manual
          </Chip>
        </div>
      </div>
      {en.device != null && (
        <div className="row">
          <span className="row-l">Burned (device)<small className="sub">Health Connect, information only{date === today() ? '; today so far' : ''}</small></span>
          <span className="row-r"><b>{fmt(en.device)} kcal</b>{en.bmr > 0 && <small className="unit" style={{ width: 'auto' }}>≈ {fmt(en.device / en.bmr, 2)}</small>}</span>
        </div>
      )}
      {manual && (
        <label className="row">
          <span className="row-l">Your factor<small className="sub">between 1.0 and 2.5</small></span>
          <span className="row-r">
            <NumInput step="0.01" min="1" max="2.5" placeholder={fmt(def, 2)} label="Manual activity factor" value={pal}
              onCommit={(v) => w.setDayLog(date, { activity_factor: v == null ? null : Math.round(Math.max(1, Math.min(2.5, v)) * 1000) / 1000 })} />
            <span className="unit" />
          </span>
        </label>
      )}
    </Section>
  )
}

function DayTags({ x, date }: { x: DayData; date: string }) {
  const w = useDayWriter()
  const confirm = useConfirm()
  const custom = useCustomTags()
  const cur = optsOf(x, 'day_tags')
  const all = [...new Set([...TAGS, ...custom, ...cur])]
  const [edit, setEdit] = useState(false)
  const [name, setName] = useState('')
  const toggle = (t: string) => w.toggleOption(date, 'day_tags', t)
  const add = async () => {
    const t = name.trim().replace(/\s+/g, ' ')
    if (!t) return
    const hit = all.find((z) => z.toLowerCase() === t.toLowerCase())
    const label = hit || t
    if (!hit) await w.addCustomTag(label, custom.length + 1)
    await w.toggleOption(date, 'day_tags', label, true)
    setName('')
  }
  return (
    <Section title="Day tags">
      <div className="block">
        <div className="chips">
          {all.map((t) => <Chip key={t} on={cur.includes(t)} onClick={() => toggle(t)}>{t}</Chip>)}
          <Chip on={edit} expanded={edit} onClick={() => setEdit(!edit)}>manual</Chip>
        </div>
      </div>
      {edit && (
        <>
          <div className="toolbar" style={{ padding: '0 16px 12px' }}>
            <input type="text" maxLength={24} placeholder="New tag, e.g. Fasting" aria-label="Name of the new tag" style={{ flex: 1, minWidth: 0 }}
              value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
            <button className="btn" onClick={add}>Add</button>
          </div>
          {custom.length > 0 && (
            <div className="block" style={{ borderTop: '1px solid var(--line)' }}>
              <div className="lab" style={{ marginTop: 0 }}>Your own tags. Removing one takes it off the list; days already tagged keep it.</div>
              <div className="ev-list">
                {custom.map((t) => (
                  <span key={t} className="pill">{t}
                    <button aria-label={`Remove the tag ${t} from the list`}
                      onClick={() => confirm({ title: `Remove the tag “${t}” from the list?`, detail: 'Days already tagged keep it.', label: 'Remove', yes: () => w.removeCustomTag(t) })}>×</button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </Section>
  )
}

function AffectGrid({ x, date }: { x: DayData; date: string }) {
  const w = useDayWriter()
  const ax = valOf(x, 'activation'), vx = valOf(x, 'valence'), has = ax != null && vx != null
  const sg = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n)
  const quad = !has ? '' : ax === 0 || vx === 0 ? (ax === 0 && vx === 0 ? 'neutral' : 'on the axis')
    : ax! > 0 ? (vx! > 0 ? 'energised, driven (high positive)' : 'tense, stressed (high negative)')
    : vx! > 0 ? 'calm, relaxed (low positive)' : 'drained, low (low negative)'
  const pick = (a: number, t: number) => {
    const clear = ax === a && vx === t
    w.setMetric(date, 'activation', { value_number: clear ? null : a })
    w.setMetric(date, 'valence', { value_number: clear ? null : t })
  }
  const cells = []
  for (let a = 3; a >= -3; a--)
    for (let t = -3; t <= 3; t++)
      cells.push(
        <button key={`${a}:${t}`} className={['cell', (a === 0 || t === 0) && 'mid', has && a === ax && t === vx && 'on'].filter(Boolean).join(' ')}
          aria-label={`Activation ${a}, tone ${t}`} onClick={() => pick(a, t)} />,
      )
  return (
    <div className="block">
      <div className="grid-wrap">
        <div className="gy-title">Activation <span>exhausted → wired</span></div>
        <div className="gy-nums" aria-hidden="true">{[3, 2, 1, 0, -1, -2, -3].map((n) => <span key={n}>{sg(n)}</span>)}</div>
        <div className="grid-box">
          <div className="grid">{cells}</div>
          <div className="q tl" aria-hidden="true">tense, stressed</div>
          <div className="q tr" aria-hidden="true">energised, driven</div>
          <div className="q bl" aria-hidden="true">drained, low</div>
          <div className="q br" aria-hidden="true">calm, relaxed</div>
        </div>
        <div className="gx-nums" aria-hidden="true">{[-3, -2, -1, 0, 1, 2, 3].map((n) => <span key={n}>{sg(n)}</span>)}</div>
        <div className="gx-title">Tone <span>unpleasant → pleasant</span></div>
      </div>
      <div className="grid-read">
        {has ? <>Activation <b>{sg(ax!)}</b>   Tone <b>{sg(vx!)}</b>   {quad}</> : 'Tap the cell that matches your day: up = more energy, right = better mood.'}
      </div>
    </div>
  )
}
