import { addDays, dayDiff, hm } from '../lib/dates'
import { ageAt } from '../lib/dates'

export interface Profile { sex: 'male' | 'female'; birth_date: string; height_cm: number; hidden?: string[]; shown?: string[] }
export const DEFAULT_PROFILE: Profile = { sex: 'male', birth_date: '1990-01-01', height_cm: 175 }

/** Age in completed years on a given day. */
export const ageOn = (p: Profile, d?: string) => ageAt(p.birth_date, d)

/** Jackson-Pollock 3-site skinfolds (Jackson & Pollock 1978; Jackson, Pollock & Ward 1980), Siri conversion.
 *  Men: chest, abdomen, thigh. Women: triceps, suprailiac (iliac crest), thigh. The equation depends only on the sum.
 *  Formula id jp3_siri_v2. Entries with formula id jp3_siri_v1 (men: abdomen, iliac crest, thigh) used the wrong sites and are not calculated. */
export const SKIN_SITES = (sex: Profile['sex']): [string, string][] => sex === 'female'
  ? [['skinfold_triceps_mm', 'Triceps'], ['skinfold_crest_mm', 'Suprailiac (iliac crest)'], ['skinfold_thigh_mm', 'Thigh']]
  : [['skinfold_chest_mm', 'Chest'], ['skinfold_abdomen_mm', 'Abdomen'], ['skinfold_thigh_mm', 'Thigh']]

/** body fat from a stored skinfold record, or null if a site of the current formula is missing */
export function skinfoldBf(p: Profile, rec: Record<string, unknown>, d?: string): number | null {
  const v = SKIN_SITES(p.sex).map(([k]) => rec[k])
  if (!v.every((x) => typeof x === 'number' && x > 0)) return null
  const [a, b, c] = v as number[]
  return Math.round(jp3Pct(a + b + c, ageOn(p, d), p.sex === 'female') * 10) / 10
}

/** Jackson-Pollock 3-site body density with Siri conversion, in percent: sum of the three folds (mm), age on the day of measuring, sex. */
export function jp3Pct(sum: number, age: number, female: boolean) {
  const den = female
    ? 1.0994921 - 0.0009929 * sum + 0.0000023 * sum * sum - 0.0001392 * age
    : 1.10938 - 0.0008267 * sum + 0.0000016 * sum * sum - 0.0002574 * age
  return 495 / den - 450
}

export interface SleepPayload {
  date: string
  bed_time?: string | null
  bed_date?: string | null   // null = automatic
  wake_time?: string | null
  wake_date?: string | null  // null = automatic
  quality?: number | null
}

export interface SleepSpan { bedDate: string; wakeDate: string; bedAbs?: number; wakeAbs?: number; min: number | null; bad: boolean }

/** Sleep is booked on the day of waking (d). Going to bed is the evening before, unless the time is before noon.
 *  bedAbs and wakeAbs are minutes relative to midnight of d (negative = evening before). */
export function sleepSpan(bed: string | null | undefined, wake: string | null | undefined, bedDateSet: string | null | undefined, wakeDateSet: string | null | undefined, d: string): SleepSpan {
  const wakeDate = wakeDateSet || d
  const bedDate = bedDateSet || (bed && hm(bed) < 720 ? wakeDate : addDays(wakeDate, -1))
  const o: SleepSpan = { bedDate, wakeDate, min: null, bad: false }
  if (bed) o.bedAbs = dayDiff(bedDate, d) * 1440 + hm(bed)
  if (wake) o.wakeAbs = dayDiff(wakeDate, d) * 1440 + hm(wake)
  if (o.bedAbs != null && o.wakeAbs != null) {
    const m = o.wakeAbs - o.bedAbs
    o.min = m > 0 && m <= 1440 ? m : null
    o.bad = o.min == null
  }
  return o
}
export const sleepTimes = (sl: SleepPayload | null | undefined, d: string) => sleepSpan(sl?.bed_time, sl?.wake_time, sl?.bed_date, sl?.wake_date, d)
export const durTxt = (m: number | null) => (m == null ? '–' : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`)
