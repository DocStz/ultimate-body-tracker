// CSV export: one table per record group, zipped without compression (store) so no library is needed.
import { ASHRAE, EVENTS, PREF, TAGS } from '../day/config'
import { MEALS } from '../food/config'
import { WD, parse } from '../lib/dates'
import { EFFORT } from '../sport/config'
import { DAYN, NUTK } from '../supps/config'
import { sleepTimes, totalRepsOf } from './analysis'
import { current } from './current'
import { ageOn, bfValue, bmr, dayNut, hasData, hasIntake, palFor, weightFor } from './energy'
import { dayIns } from './glucose'
import { EVENT_BACK } from './keys'
import { goal, planNumbers, sprintEnd } from './sprint'
import type { BloodItem, Day, EngineState, Ev } from './types'

type Cell = string | number | boolean | null | undefined

/** one CSV cell: numbers rounded to 3 decimals, booleans as 1/0, text quoted when needed, formula injection guarded */
function csvCell(v: Cell): string {
  if (v == null) return ''
  if (typeof v === 'number') return isFinite(v) ? String(Math.round(v * 1000) / 1000) : ''
  if (typeof v === 'boolean') return v ? '1' : '0'
  let t = String(v)
  if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t   // formula injection guard, numbers stay numbers
  return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t
}
const csv = (cols: string[], rows: Cell[][]) => [cols.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n') + '\r\n'

const sortDays = (o?: Record<string, unknown>) => Object.keys(o || {}).sort()
const outOfRef = (i: BloodItem) => i.value != null && ((i.lo != null && i.value < i.lo) || (i.hi != null && i.value > i.hi))
/** the event configuration with the engine's short ids (caffeine, bowel, nicotine, ketones, cold, thermal) */
const EXPORT_EVENTS = EVENTS.map((c) => ({ ...c, id: EVENT_BACK[c.key] ?? c.key }))

/** Every table of the export, keyed by file name. */
export function exportTables(): Record<string, string> {
  const S: EngineState = current()
  const allDays = [...new Set([...sortDays(S.days), ...sortDays(S.log), ...sortDays(S.sessions), ...sortDays(S.suppLog)])].sort(), T: Record<string, string> = {}
  const tags = [...new Set([...TAGS, ...(S.customTags || []), ...Object.values(S.days).flatMap((x) => x.tags || [])])], pr = S.profile
  // every entered daily value gets a column: values without a named column are appended as value_<key>
  const KNOWN = new Set(['steps', 'rhr', 'hrv', 'waist', 'chest', 'thigh', 'biceps', 'calf', 'neck', 'bp_sys', 'bp_dia', 'bg', 'insulin', 'hrv_avg', 'rhr_avg', 'activation', 'valence'])
  const extraKeys = [...new Set(Object.values(S.days).flatMap((x) => Object.keys(x.values || {}).filter((k) => !KNOWN.has(k) && x.values[k] != null && x.values[k] !== '')))].sort()

  // 1 days: one row per day, entered values plus computed daily totals
  const dcols = ['date', 'weekday', 'weight_kg', 'activity_factor', 'activity_source', 'steps', 'sleep_bed', 'sleep_wake', 'sleep_min', 'sleep_quality', 'resting_hr_bpm', 'hrv_ms', 'bodyfat_pct', 'bodyfat_method',
    'skinfold_chest_mm', 'skinfold_abdomen_mm', 'skinfold_crest_mm', 'skinfold_triceps_mm', 'skinfold_thigh_mm', 'bodyfat_scale_pct', 'bodyfat_skinfold_pct',
    'waist_cm', 'chest_cm', 'thigh_cm', 'biceps_cm', 'calf_cm', 'neck_cm', 'bp_systolic', 'bp_diastolic', 'insulin_total', 'blood_glucose_avg', 'hrv_avg_ms', 'resting_hr_avg_bpm', 'insulin_meals_total',
    ...MEALS.map(([k]) => 'insulin_' + k), ...MEALS.map(([k]) => 'bg_before_' + k), 'bg_before_meals_mean', 'activation', 'tone', 'thermal_mean', 'training_strength', 'training_cardio', 'training_mobility',
    'intake_kcal', 'protein_g', 'carbs_g', 'fat_g', 'fibre_g', 'salt_g', 'caffeine_mg', 'expenditure_kcal', 'balance_kcal', 'sessions', 'session_load', 'supplements_taken', 'supplements_skipped', 'supplements_open',
    ...tags.map((t) => 'tag_' + t.toLowerCase().replace(/[^a-z0-9]+/g, '_')), 'comment', ...extraKeys.map((k) => 'value_' + k)]
  T['days.csv'] = csv(dcols, allDays.map((d) => {
    const x: Day = S.days[d] || ({ values: {}, events: {}, tags: [], sport: [] } as Day), v = x.values || {}, sl = sleepTimes(x.sleep, d), bf = x.bf
    const bfv = bfValue(x, d)
    const hasFood = hasIntake(S, d), n = hasFood ? dayNut(S, d) : null, out = hasData(d) || hasFood ? bmr(weightFor(d)) * palFor(d) : null
    const ses = S.sessions[d] || [], sup = S.suppLog[d] || [], sp = x.sport || [], raw = x.bfRaw
    const skV = x.bfSk ? bfValue({ bf: { method: 'skinfold', ...x.bfSk } } as Day, d) : null, skBf = skV != null ? Math.round(skV * 10) / 10 : null
    const bgMean = (() => { const a = MEALS.map(([k]) => (x.mealBg || {})[k]).filter((q) => q != null); return a.length ? Math.round(a.reduce((t, q) => t + q, 0) / a.length * 100) / 100 : null })()
    const thMean = (() => { const a = ((x.events || {}).thermal || []).filter((e) => e.l != null); return a.length ? a.reduce((t, e) => t + e.l!, 0) / a.length : null })()
    return [d, WD[parse(d).getDay()], x.weight, x.pal != null ? x.pal : null, x.pal != null ? (x.palManual ? 'manual' : 'rated') : 'default', v.steps,
      x.sleep && x.sleep.bed ? (sl.bedDate || '') + ' ' + x.sleep.bed : null, x.sleep && x.sleep.wake ? (sl.wakeDate || '') + ' ' + x.sleep.wake : null, sl.min ?? null, x.sleep ? x.sleep.q : null, v.rhr, v.hrv,
      bfv != null ? Math.round(bfv * 10) / 10 : null, bfv != null ? (bf!.method === 'scale' ? 'scale' : 'skinfold_3site') : null,
      raw?.ch ?? null, raw?.ab ?? null, raw?.cr ?? null, raw?.tr ?? null, raw?.th ?? null, raw?.scale ?? (bf && bf.method === 'scale' ? bf.manual : null), skBf,
      v.waist, v.chest, v.thigh, v.biceps, v.calf, v.neck, v.bp_sys, v.bp_dia, v.insulin, v.bg, v.hrv_avg, v.rhr_avg, dayIns(S, d), ...MEALS.map(([k]) => (x.insulin || {})[k] ?? null),
      ...MEALS.map(([k]) => (x.mealBg || {})[k] ?? null), bgMean, v.activation, v.valence, thMean, sp.includes('Strength') ? 1 : 0, sp.includes('Cardio') ? 1 : 0, sp.includes('Mobility') ? 1 : 0,
      n ? n.k : null, n ? n.p : null, n ? n.c : null, n ? n.f : null, n ? n.fb : null, n ? n.sa : null, dayNut(S, d).caf || (n ? 0 : null), out, n && out != null ? n.k - out : null,
      ses.length, ses.reduce((a, s) => a + (s.rpe || 0) * (s.dur || 0), 0) || (ses.length ? 0 : null),
      sup.filter((e) => !e.status || e.status === 'taken').length, sup.filter((e) => e.status === 'skipped').length, sup.filter((e) => e.status === 'planned').length,
      ...tags.map((t) => ((x.tags || []).includes(t) ? 1 : 0)), x.comment, ...extraKeys.map((k) => v[k] ?? null)]
  }))

  // 2 events
  const byTime = (p: Ev, q: Ev) => ((p.t || '99') < (q.t || '99') ? -1 : (p.t || '99') > (q.t || '99') ? 1 : (p.n || 0) - (q.n || 0))
  const er: Cell[][] = []
  for (const d of allDays) {
    const ev = (S.days[d] || ({} as Day)).events || {}
    for (const cfg of EXPORT_EVENTS) {
      const a = (ev[cfg.id] || []).slice().sort(byTime)
      a.forEach((e, i) => er.push([d, e.t, cfg.id, i + 1, e.l != null ? e.l : null,
        cfg.thermal ? (e.l != null ? ASHRAE.find((x) => x[0] === e.l)![1] : null) : e.l != null && cfg.hints ? cfg.hints[e.l - 1] || null : null,
        cfg.bev ? e.bevName || null : cfg.thermal ? (e.pr != null ? PREF.find((x) => x[0] === e.pr)![1] : null) : e.o,
        cfg.bev ? e.mg : e.a, cfg.bev ? 'mg' : cfg.amount ? cfg.amount.unit : null, cfg.id === 'nicotine' ? (/^Cigarette/.test(e.o || '') ? 'average uptake' : 'package value') : null,
        e.d, cfg.bev ? e.ml : null, cfg.bev ? (e.est ? 1 : 0) : null, e.cl ?? null, e.temp ?? null, e.bg ?? null, e.comment]))
    }
  }
  ;(S.customDefs || []).forEach((c) => {
    const k = 'custom:' + c.id
    for (const d of sortDays(S.days)) {
      const a = ((S.days[d] || ({} as Day)).events || {})[k] || []
      a.forEach((e, i) => er.push([d, e.t, 'custom: ' + (e.dn || c.name), i + 1, e.l != null ? e.l : null, e.l != null ? (e.ll || (c.labels || [])[e.l - 1] || null) : null, null, e.a,
        c.measure === 'amount' ? (e.u || c.unit || null) : null, null, e.d, null, null, null, null, null, e.comment]))
    }
  })
  er.sort((x, y) => (x[0]! < y[0]! ? -1 : x[0]! > y[0]! ? 1 : String(x[1] || '99') < String(y[1] || '99') ? -1 : String(x[1] || '99') > String(y[1] || '99') ? 1 : 0))
  T['events.csv'] = csv(['date', 'time', 'event', 'sequence', 'level', 'level_label', 'type', 'amount', 'amount_unit', 'amount_basis', 'duration_min', 'volume_ml', 'estimated', 'cold_level', 'temperature', 'blood_glucose_mmol', 'comment'], er)

  // 3 food log (nutrient values as logged, not the current food list)
  T['food_log.csv'] = csv(['date', 'meal', 'food', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'fibre_g', 'salt_g', 'caffeine_mg', 'kcal_per_100g', 'protein_per_100g', 'carbs_per_100g', 'fat_per_100g', 'fibre_per_100g', 'salt_per_100g', 'caffeine_per_100g', 'food_id'],
    allDays.flatMap((d) => (S.log[d] || []).map((e) => { const q = e.g / 100; return [d, e.meal, e.label, e.g, e.k * q, e.p * q, e.c * q, e.f * q, (e.fb || 0) * q, (e.sa || 0) * q, (e.caf || 0) * q, e.k, e.p, e.c, e.f, e.fb || 0, e.sa || 0, e.caf || 0, e.food] })))

  // 4 sessions and their items
  const sr: Cell[][] = [], ir: Cell[][] = []
  for (const d of allDays) for (const s of S.sessions[d] || []) {
    const load = (s.rpe || 0) * (s.dur || 0)
    sr.push([s.id, d, s.time, s.kind, s.title, s.dur, s.rpe, s.rpe != null ? (EFFORT.find((x) => x[0] === s.rpe) || [])[1] || null : null, load || null, s.items.length, s.comment])
    s.items.forEach((it, i) => ir.push([s.id, d, s.kind, i + 1, it.name, it.sets, totalRepsOf(it), it.reps, it.repsMode || 'total', it.kg, it.rest, it.hold, it.min, it.km, it.hr, it.hrmax, it.kcal,
      s.kind === 'strength' && totalRepsOf(it) && it.kg ? totalRepsOf(it)! * it.kg : null, it.note, it.ex]))
  }
  T['sessions.csv'] = csv(['session_id', 'date', 'time', 'kind', 'title', 'duration_min', 'rpe', 'rpe_label', 'session_load', 'exercises', 'comment'], sr)
  T['session_items.csv'] = csv(['session_id', 'date', 'kind', 'order', 'exercise', 'sets', 'reps_total', 'reps_entered', 'reps_mode', 'load_kg', 'rest_s', 'hold_s', 'duration_min', 'distance_km', 'avg_hr', 'max_hr', 'device_kcal', 'kg_moved', 'note', 'exercise_id'], ir)

  // 5 supplements log
  T['supplement_log.csv'] = csv(['date', 'slot', 'name', 'category', 'form', 'dose', 'dose_unit', 'applications', 'total_dose', 'status', 'time', 'planned', 'supplement_id'],
    allDays.flatMap((d) => (S.suppLog[d] || []).map((e) => [d, e.slot, e.name, e.cat, e.form, e.dose, e.unit, e.n, e.dose * e.n, e.status || 'taken', e.t, e.plan ? 1 : 0, e.supp])))

  // 6 reference lists
  T['foods.csv'] = csv(['food_id', 'name', 'kcal_per_100g', 'protein_per_100g', 'carbs_per_100g', 'fat_per_100g', 'fibre_per_100g', 'salt_per_100g', 'caffeine_per_100g', 'usual_portion_g', 'favourite', 'caffeine_drink', 'source', 'source_ref'],
    S.foods.map((f) => [f.id, f.name, f.k, f.p, f.c, f.f, f.fb || 0, f.sa || 0, f.caf || 0, f.portion, f.fav ? 1 : 0, f.bev ? 1 : 0, f.src || 'own', f.ref]))
  T['exercises.csv'] = csv(['exercise_id', 'name', 'kind'], S.exercises.map((x) => [x.id, x.name, x.kind]))
  const nutCol: Record<string, string> = { k: 'kcal', p: 'protein_g', c: 'carbs_g', f: 'fat_g', fb: 'fibre_g', sa: 'salt_g', caf: 'caffeine_mg' }
  T['supplements.csv'] = csv(['supplement_id', 'name', 'category', 'form', 'dose', 'dose_unit', 'applications', 'in_selection', 'slots', 'days', 'cycle_weeks_on', 'cycle_weeks_off', 'cycle_start', 'grams_per_unit', ...NUTK.map(([k]) => 'per_unit_' + (nutCol[k] || k))],
    S.supps.map((x) => [x.id, x.name, x.cat, x.form, x.dose, x.unit, x.n || 1, x.sel ? 1 : 0, (x.slots || []).join('|'),
      !x.days || x.days === 'daily' ? 'daily' : x.days.slice().sort().map((n) => DAYN[n - 1]).join('|'), x.cycle ? x.cycle.on : null, x.cycle ? x.cycle.off : null, x.cycle ? x.cycle.start : null, x.gpu ?? null,
      ...NUTK.map(([k]) => (x.nut && x.nut[k as keyof typeof x.nut] != null ? x.nut[k as keyof typeof x.nut]! : null))]))
  const tr: Cell[][] = []
  for (const t of S.templates || []) t.items.forEach((it, i) => tr.push(['session', t.kind, t.title, null, i + 1, it.name, it.sets, totalRepsOf(it), it.kg, it.rest, it.hold, it.min, it.km, it.note]))
  for (const t of S.mealTpls || []) t.items.forEach((it, i) => tr.push(['meal', null, t.name, null, i + 1, it.label, null, null, it.g, null, null, null, null, null]))
  for (const t of S.dayTpls || []) t.items.forEach((it, i) => tr.push(['day', null, t.name, it.meal, i + 1, it.label, null, null, it.g, null, null, null, null, null]))
  T['templates.csv'] = csv(['template_type', 'kind', 'template', 'meal', 'order', 'item', 'sets', 'reps_total', 'load_kg_or_grams', 'rest_s', 'hold_s', 'duration_min', 'distance_km', 'note'], tr)
  T['diet_sprints.csv'] = csv(['name', 'type', 'start', 'last_day', 'weeks', 'start_weight_kg', 'start_bodyfat_pct', 'goal_mode', 'target_weight_kg', 'goal_bodyfat_pct', 'lean_share_pct', 'kcal_per_kg', 'default_activity', 'planned_change_kg', 'deficit_per_day_kcal', 'calories_per_day'],
    (S.sprints || []).map((p) => { const G = goal(p), pn = planNumbers(p); return [p.name, p.kind || 'loss', p.start, sprintEnd(p), p.weeks, p.startWeight, p.startBf, p.goalMode, p.targetWeight, p.goalBf, p.leanShare, p.kcalPerKg, p.pal, G.err ? null : G.delta, G.err ? null : pn.def, G.err ? null : pn.intake] }))
  T['blood.csv'] = csv(['bloodwork_id', 'date', 'time', 'title', 'lab', 'marker', 'value', 'unit', 'ref_from', 'ref_to', 'outside_reference', 'note'],
    (S.blood || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1)).flatMap((b) => b.items.map((i) => [b.id, b.date, b.time, b.title, b.lab, i.marker, i.value, i.unit, i.lo, i.hi, i.value == null ? null : (outOfRef(i) ? 1 : 0), b.note])))
  T['event_definitions.csv'] = csv(['definition_id', 'name', 'measure', 'unit', 'label_1', 'label_2', 'label_3', 'duration', 'free_text', 'archived', 'created'],
    (S.customDefs || []).map((c) => [c.id, c.name, c.measure, c.unit || null, ...(c.measure === 'dots' ? (c.labels || []) : [null, null, null]), c.duration ? 1 : 0, c.text ? 1 : 0, c.archived ? 1 : 0, c.created ? new Date(c.created).toISOString() : null]))
  T['recipes.csv'] = csv(['recipe_id', 'recipe', 'final_weight_g', 'raw_weight_g', 'ingredient', 'amount_g', 'kcal_per_100g', 'protein_per_100g', 'carbs_per_100g', 'fat_per_100g', 'fibre_per_100g', 'salt_per_100g', 'caffeine_per_100g'],
    (S.recipes || []).flatMap((r) => { const raw = (r.items || []).reduce((t, i) => t + (i.amount_g || 0), 0); return (r.items || []).map((i) => [r.id, r.name, r.final_weight_g || null, Math.round(raw * 10) / 10, i.label, i.amount_g, i.kcal_per_100g, i.protein_per_100g, i.carbs_per_100g, i.fat_per_100g, i.fibre_per_100g || 0, i.salt_per_100g || 0, i.caffeine_per_100g || 0]) }))
  T['blood_markers.csv'] = csv(['marker', 'unit', 'ref_from', 'ref_to'], (S.bloodMarkers || []).map((m) => [m.name, m.unit, m.lo, m.hi]))
  T['blood_templates.csv'] = csv(['template', 'preset', 'order', 'marker', 'unit', 'ref_from', 'ref_to'], (S.bloodTpls || []).flatMap((t) => t.items.map((i, n) => [t.name, t.preset ? 1 : 0, n + 1, i.marker, i.unit, i.lo, i.hi])))
  const cs = S.consent || {}
  T['profile.csv'] = csv(['sex', 'date_of_birth', 'age_years', 'height_cm', 'tester_note_version', 'tester_note_agreed_at', 'exported_at'], [[pr.sex === 'f' ? 'female' : 'male', pr.birth, ageOn(), pr.height, cs.version ?? null, cs.accepted_at ?? null, new Date().toISOString()]])
  T['README.txt'] = ['Ultimate Body Tracker export, ' + new Date().toISOString().slice(0, 16).replace('T', ' '), '',
    'Format: comma-separated, decimal point, UTF-8, dates as YYYY-MM-DD, times as HH:MM (local). Empty cell = not entered (never 0).',
    'German Excel: import with Data > From Text/CSV, separator comma, decimal point; or open a file, use Text to Columns.', '',
    'days.csv            one row per day. Entered values plus computed totals (intake, expenditure = BMR x activity factor, balance, sleep_min, session_load = rpe x minutes). tag_* columns: 1 = tag set. training_* : 1 = chip on.',
    'insulin_* and bg_before_* columns in days.csv: units and blood glucose before the meal (mmol/L) entered per meal in the Food tab (snack_am = morning snack, snack = afternoon snack); insulin_total is the separate Vitals field.',
    'Body fat: bodyfat_pct is the value the app uses for the day (complete skinfolds first, otherwise the scale); bodyfat_scale_pct and the skinfold columns hold every value entered. hrv_avg_ms and resting_hr_avg_bpm are the Vitals averages; resting_hr_bpm and hrv_ms the night values from Sleep. value_* columns: other daily values entered.',
    'Custom events: rows in events.csv with event "custom: <name>" (level 1-3 with its label, amount with its unit, duration, note); their definitions are in event_definitions.csv.',
    'Nicotine in events.csv: Cigarette = normal cigarette. Cigarettes are logged as average nicotine uptake per cigarette (estimate), other products as the value on the package (amount_basis). Totals across both mix two bases.',
    'recipes.csv         one row per ingredient of each recipe. Per 100 g of the dish = sum of the ingredients divided by final_weight_g (or raw_weight_g if no final weight was entered). Diary entries of a recipe are in food_log.csv like any food.',
    'events.csv          one row per event. level: 1-3 for caffeine and bowel movement (dots), -3..+3 ASHRAE sensation for thermal (type = McIntyre preference). amount: mg nicotine or mmol/L ketones. blood_glucose_mmol: optional blood glucose entered with a ketone value. duration_min: cold exposure.',
    'food_log.csv        one row per logged food. Nutrient columns are the values at the time of logging (snapshot); per-100 g columns likewise.',
    'sessions.csv        one row per training session; rpe on the 1-10 scale, session_load = rpe x duration.',
    'session_items.csv   one row per exercise within a session, linked by session_id. reps_total = reps across all sets; kg_moved = reps_total x load (strength only).',
    'supplement_log.csv  one row per planned or logged intake. status: taken, skipped, planned (= was due, never confirmed). Only "taken" counts.',
    'blood.csv          one row per marker per bloodwork; ref_from/ref_to are the reference values entered with the sheet; outside_reference: 1 = value outside them.',
    'foods, exercises, supplements (incl. nutrition per unit), templates, blood_templates, diet_sprints, profile (incl. agreement to the tester note): the reference lists as they are now.',
    'Body fat: skinfold_3site = Jackson-Pollock 3-site with Siri conversion; men: chest, abdomen, thigh; women: triceps, iliac crest (suprailiac), thigh. Older entries with formula id jp3_siri_v1 (men: abdomen, iliac crest, thigh; wrong sites) keep their folds in the skinfold columns but get no skinfold body fat.',
    'This export is for analysis. To restore the app, use the JSON backup.'].join('\r\n') + '\r\n'
  return T
}

// ---- zip (store method, no compression) ----
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c } return t })()
const crc32 = (b: Uint8Array) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0 }

/** a zip archive of text files (UTF-8, stored uncompressed) */
export function makeZip(files: Record<string, string>): Uint8Array {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], cd: Uint8Array[] = []
  let off = 0
  const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF
  const u16 = (v: number) => [v & 255, (v >> 8) & 255], u32 = (v: number) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), b = enc.encode(text), c = crc32(b)
    const lh = new Uint8Array([80, 75, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(dt), ...u16(dd), ...u32(c), ...u32(b.length), ...u32(b.length), ...u16(n.length), ...u16(0), ...n])
    cd.push(new Uint8Array([80, 75, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(dt), ...u16(dd), ...u32(c), ...u32(b.length), ...u32(b.length), ...u16(n.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off), ...n]))
    parts.push(lh, b)
    off += lh.length + b.length
  }
  const cdLen = cd.reduce((a, x) => a + x.length, 0), end = new Uint8Array([80, 75, 5, 6, ...u16(0), ...u16(0), ...u16(cd.length), ...u16(cd.length), ...u32(cdLen), ...u32(off), ...u16(0)])
  const out = new Uint8Array(off + cdLen + end.length)
  let p = 0
  for (const x of [...parts, ...cd, end]) { out.set(x, p); p += x.length }
  return out
}
