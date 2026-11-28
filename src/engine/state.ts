// Builds the engine's in-memory state (./types.ts) from the synced records, and converts diet sprints both ways.
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import type { TrackedRecord } from '../data/types'
import { MEALS } from '../food/config'
import { EVENT_BACK, VALUE_BACK } from './keys'
import { emptyState, type EngineState, type Sprint } from './types'

// loosely typed record payloads (validated at write time by the stores)
type Any = Record<string, any>
const mealIdx = (m: string) => { const i = MEALS.findIndex((x) => x[0] === m); return i < 0 ? 99 : i }
/** metric keys of retired modules: records that still carry them are ignored everywhere */
const RETIRED_KEYS = new Set(['ejaculations', 'erection_ehs'])

/** a diet_sprint payload as the engine's Sprint */
export function sprintFromRecord(id: string, p: Any): Sprint {
  return {
    id, name: p.name ?? 'Diet sprint', kind: p.kind ?? 'loss', created: p.created ?? 0, start: p.start_date,
    startWeight: p.start_weight_kg, goalMode: p.goal_mode === 'bodyfat' ? 'bf' : 'weight', targetWeight: p.target_weight_kg ?? null,
    startBf: p.start_bf_percent ?? null, goalBf: p.target_bf_percent ?? null, leanShare: p.lean_share_percent ?? 22,
    weeks: p.duration_weeks ?? 10, pal: p.default_activity_factor ?? 1.55, kcalPerKg: p.kcal_per_kg ?? 7700,
  }
}
/** an engine Sprint as a diet_sprint payload */
export function sprintToRecord(s: Sprint): Record<string, unknown> {
  return {
    name: s.name, kind: s.kind, created: s.created, start_date: s.start, duration_weeks: s.weeks, start_weight_kg: s.startWeight,
    start_bf_percent: s.startBf ?? null, goal_mode: s.goalMode === 'bf' ? 'bodyfat' : 'weight', target_weight_kg: s.targetWeight ?? null,
    target_bf_percent: s.goalBf ?? null, lean_share_percent: s.leanShare, kcal_per_kg: s.kcalPerKg, default_activity_factor: s.pal,
  }
}

/** the whole engine state from the live records (deleted records are skipped) */
export function fromRecords(recs: TrackedRecord[]): EngineState {
  const S: Any = emptyState()
  const D = (d: string) => (S.days[d] ||= { values: {}, events: {}, tags: [], sport: [] })
  const bf: Record<string, Any> = {}
  for (const r of recs) {
    if (r.deleted) continue
    const p = r.payload as Any, d = p.date as string
    switch (r.type) {
      case 'user_profile': S.profile = { sex: p.sex === 'female' ? 'f' : 'm', birth: p.birth_date, height: p.height_cm, hidden: Array.isArray(p.hidden) ? p.hidden : [] }; break
      case 'day_log': {
        const x = D(d)
        if (p.weight_kg != null) x.weight = p.weight_kg
        if (p.activity_factor != null) { x.pal = p.activity_factor; x.palManual = p.activity_factor_source === 'manual' }
        if (p.comment) x.comment = p.comment
        break
      }
      case 'metric_value': {
        const x = D(d), k = p.metric_key
        if (RETIRED_KEYS.has(k)) break
        if (k === 'day_tags') x.tags = p.options || []
        else if (k === 'training_tags') { x.sport = p.options || []; x.sportAuto = p.auto || [] }
        else x.values[VALUE_BACK[k] || k] = p.value_number ?? p.value_text ?? null
        break
      }
      case 'metric_event': {
        if (RETIRED_KEYS.has(p.metric_key)) break
        const x = D(d), k = EVENT_BACK[p.metric_key] || p.metric_key
        const e: Any = { id: r.id, n: p.n ?? 0, t: p.time ?? null, l: p.level_value ?? null, o: p.option ?? null, d: p.duration_min ?? null, a: p.amount ?? null }
        e.comment = p.comment ?? null   // free-text note of any event type
        if (p.bg_mmol != null) e.bg = p.bg_mmol
        if (k === 'thermal') e.pr = p.preference ?? null
        if (k === 'cold') { e.cl = p.cold_level ?? null; e.temp = p.temperature ?? null }
        if (k.startsWith('custom:')) { e.dn = p.def_name ?? null; e.ll = p.level_label ?? null; e.u = p.unit ?? null }
        if (k === 'caffeine') { e.a = undefined; e.mg = p.amount ?? null; e.bev = p.food_id; e.bevName = p.bev_name; e.ml = p.volume_ml; e.est = !!p.is_estimate; e.link = p.food_log_id ?? undefined }
        ;(x.events[k] ||= []).push(e)
        break
      }
      case 'sleep_entry': D(d).sleep = { bed: p.bed_time ?? null, wake: p.wake_time ?? null, bedDate: p.bed_date ?? null, wakeDate: p.wake_date ?? null, q: p.quality ?? null }; break
      case 'body_fat_entry': (bf[d] ||= {})[p.method] = p; break
      case 'meal_insulin': (D(d).insulin ||= {})[p.meal] = p.units; break
      case 'meal_glucose': (D(d).mealBg ||= {})[p.meal] = p.mmol; break
      case 'food_log':
        (S.log[d] ||= []).push({ id: r.id, meal: p.meal, food: p.food_id, label: p.label, g: p.amount_g, k: p.kcal_per_100g, p: p.protein_per_100g, c: p.carbs_per_100g,
          f: p.fat_per_100g, fb: p.fibre_per_100g || 0, sa: p.salt_per_100g || 0, caf: p.caffeine_per_100g || 0, ev: p.event_id ?? undefined, _o: p.sort_order ?? 0 })
        break
      case 'workout_session':
        (S.sessions[d] ||= []).push({ id: r.id, created: p.created, time: p.time, kind: p.kind, title: p.title, dur: p.duration_min, rpe: p.rpe,
          items: (p.items || []).map((i: Any) => ({ id: i.id, ex: i.exercise_id, name: i.name, sets: i.sets, reps: i.reps, repsMode: i.reps_mode, kg: i.load_kg,
            rest: i.rest_sec, hold: i.hold_sec, min: i.duration_min, km: i.distance_km, hr: i.avg_hr, hrmax: i.max_hr, kcal: i.device_kcal, note: i.note })) })
        break
      case 'session_template':
        S.templates.push({ id: r.id, created: p.created, kind: p.kind, title: p.title, items: (p.items || []).map((i: Any) => ({ ...i, ex: i.exercise_id, kg: i.load_kg })) })
        break
      case 'supplement_intake':
        (S.suppLog[d] ||= []).push({ id: r.id, slot: p.slot, supp: p.supplement_id, name: p.name, cat: p.category, form: p.form, dose: p.dose, unit: p.unit,
          n: p.applications || 1, nut: p.nut ?? undefined, plan: !!p.plan, status: p.status, t: p.taken_at })
        break
      case 'supplement':
        S.supps.push({ id: r.id, name: p.name, cat: p.category, form: p.form, dose: p.dose, unit: p.unit, n: p.applications, used: p.use_count, sel: p.selected, gpu: p.gpu,
          slots: p.slots, days: p.days, cycle: p.cycle, nut: p.nut })
        break
      case 'food':
        S.foods.push({ id: r.id, name: p.name, k: p.kcal_per_100g, p: p.protein_per_100g, c: p.carbs_per_100g, f: p.fat_per_100g, fb: p.fibre_per_100g,
          sa: p.salt_per_100g, caf: p.caffeine_per_100g, bev: p.is_caffeine_drink, portion: p.default_portion_g, fav: p.is_favourite, used: p.use_count, src: p.source, ref: p.source_ref })
        break
      case 'food_template': {
        const t = { id: r.id, created: p.created, name: p.name, items: (p.items || []).map((i: Any) => ({ meal: i.meal, food: i.food_id, label: i.label, g: i.amount_g, k: i.kcal_per_100g, p: i.protein_per_100g, c: i.carbs_per_100g, f: i.fat_per_100g })) }
        ;(p.kind === 'day' ? S.dayTpls : S.mealTpls).push(t)
        break
      }
      case 'exercise': S.exercises.push({ id: r.id, name: p.name, kind: p.kind, used: p.use_count }); break
      case 'diet_sprint': S.sprints.push(sprintFromRecord(r.id, p)); break
      case 'bloodwork':
        S.blood.push({ id: r.id, created: p.created, date: p.date, time: p.time, title: p.title, lab: p.lab, note: p.note,
          items: (p.items || []).map((i: Any) => ({ id: i.id, marker: i.marker, unit: i.unit, value: i.value ?? null, lo: i.ref_low ?? null, hi: i.ref_high ?? null })) })
        break
      case 'blood_template':
        S.bloodTpls.push({ id: r.id, created: p.created, name: p.name, preset: !!p.is_preset, items: (p.items || []).map((i: Any) => ({ id: i.id, marker: i.marker, unit: i.unit, lo: i.ref_low ?? null, hi: i.ref_high ?? null })) })
        break
      case 'consent': if (p.document === 'tester-note') S.consent = p; break
      case 'blood_marker': S.bloodMarkers.push({ id: r.id, name: p.name, unit: p.unit ?? '', lo: p.ref_low ?? null, hi: p.ref_high ?? null }); break
      case 'custom_event_def': S.customDefs.push({ id: r.id, ...p }); break
      case 'dish': S.recipes.push({ id: r.id, ...p }); break
      case 'metric_option': if (p.metric_key === 'day_tags') S.customTags.push(p.label); break
    }
  }
  // one body fat value per day: complete skinfolds first, then the scale value
  for (const [d, m] of Object.entries(bf)) {
    const sk = m.skinfold_3site_self, sc = m.scale_bia
    // every entered body fat value, for the export
    D(d).bfRaw = { ch: sk?.skinfold_chest_mm ?? null, ab: sk?.skinfold_abdomen_mm ?? null, cr: sk?.skinfold_crest_mm ?? null, tr: sk?.skinfold_triceps_mm ?? null, th: sk?.skinfold_thigh_mm ?? null, scale: sc?.bf_percent ?? null }
    // the three sites of the current formula (men: chest, abdomen, thigh; women: triceps, iliac crest, thigh)
    const site = S.profile.sex === 'f' ? ['skinfold_triceps_mm', 'skinfold_crest_mm', 'skinfold_thigh_mm'] : ['skinfold_chest_mm', 'skinfold_abdomen_mm', 'skinfold_thigh_mm']
    const tri = sk ? { a: sk[site[0]] ?? null, c: sk[site[1]] ?? null, t: sk[site[2]] ?? null } : null
    const full = !!tri && tri.a > 0 && tri.c > 0 && tri.t > 0
    if (full) D(d).bfSk = tri
    if (full) D(d).bf = { method: 'skinfold', ...tri }
    else if (sc && sc.bf_percent != null) D(d).bf = { method: 'scale', manual: sc.bf_percent }
    else if (tri && (tri.a != null || tri.c != null || tri.t != null)) D(d).bf = { method: 'skinfold', ...tri }
  }
  for (const a of Object.values<Any[]>(S.log)) a.sort((x, y) => mealIdx(x.meal) - mealIdx(y.meal) || x._o - y._o)
  for (const x of Object.values<Any>(S.days)) for (const k of Object.keys(x.events)) x.events[k].sort((a: Any, b: Any) => ((a.t || '99') < (b.t || '99') ? -1 : (a.t || '99') > (b.t || '99') ? 1 : a.n - b.n))
  return S as EngineState
}

/** the engine state, rebuilt when records change (used by Diet, Analysis, Blood, Overview, export) */
export function useEngineState(enabled = true): EngineState | null {
  const { db } = useAuth()
  return useLiveQuery(async () => (db && enabled ? fromRecords(await db.records.toArray()) : null), [db, enabled]) ?? null
}
