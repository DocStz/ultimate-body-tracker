import { fmt } from '../lib/dates'
import type { Kind, Session, SItem } from './config'

const n1 = (v: number) => fmt(v, v % 1 ? 1 : 0)
const totalReps = (it: SItem) => (it.reps == null ? null : it.reps_mode === 'perset' ? (it.sets || 1) * it.reps : it.reps)
const repsTxt = (it: SItem) => (it.reps == null ? null : it.reps_mode === 'perset' ? `${it.reps}/set` : `${it.reps} reps total`)

export function perfText(it: SItem, kind: Kind) {
  const a = kind === 'mobility'
    ? [it.sets != null ? `${it.sets} sets` : null, repsTxt(it), it.load_kg != null ? `@ ${n1(it.load_kg)} kg` : null, it.hold_sec != null ? `hold ${it.hold_sec} s` : null]
    : kind === 'strength'
      ? [it.sets != null ? `${it.sets} sets` : null, repsTxt(it), it.load_kg != null ? `@ ${n1(it.load_kg)} kg` : null, it.rest_sec != null ? ` rest ${it.rest_sec} s` : null]
      : [it.duration_min != null ? `${n1(it.duration_min)} min` : null, it.distance_km != null ? `${fmt(it.distance_km, 1)} km` : null,
        it.avg_hr != null ? `avg ${it.avg_hr} bpm` : null, it.max_hr != null ? `max ${it.max_hr} bpm` : null, it.device_kcal != null ? `${fmt(it.device_kcal)} kcal` : null]
  return a.filter(Boolean).join('  ')
}

export function sessSummary(s: Session) {
  if (!s.items.length) return ''
  if (s.kind === 'mobility') {
    let h = 0
    for (const i of s.items) h += (i.sets || 1) * (i.hold_sec || 0)
    return `${s.items.length} exercise${s.items.length === 1 ? '' : 's'}${h ? `   ${n1(h / 60)} min held` : ''}`
  }
  if (s.kind === 'strength') {
    let sets = 0, ton = 0
    for (const i of s.items) { sets += i.sets || 0; ton += (totalReps(i) || 0) * (i.load_kg || 0) }
    return sets ? `${sets} sets${ton ? `   ${fmt(ton)} kg moved` : ''}` : ''
  }
  let m = 0, k = 0, c = 0
  for (const i of s.items) { m += i.duration_min || 0; k += i.distance_km || 0; c += i.device_kcal || 0 }
  return [m ? `${n1(m)} min` : '', k ? `${fmt(k, 1)} km` : '', c ? `${fmt(c)} kcal` : ''].filter(Boolean).join('   ')
}
export const byTime = (a: Session, b: Session) => ((a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : a.created - b.created)
