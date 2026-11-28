// Day and event configuration: events, tags, activity factors and the key maps between
// the engine's short keys and the stored metric keys.

export interface EventCfg {
  key: string                 // metric key (schema)
  name: string
  time?: boolean
  levels?: string[]
  hints?: string[]
  choices?: string[]
  cold?: string[]             // temperature chips; with an optional free-text temperature
  dateField?: boolean         // the add form has its own date field (defaults to the day shown)
  note?: boolean              // free text field
  bg?: boolean                // optional blood glucose at the time of the entry (mmol/L), stored as bg_mmol
  custom?: import('../data/customEvents').CustomDef   // user-defined event
  amount?: { unit: string; step: string; label: string; required?: boolean; remember?: boolean; defaults?: Record<string, number>; basis?: Record<string, string> }
  labels?: Record<string, string>   // display names for stored choice values
  duration?: boolean
  thermal?: boolean
  bev?: boolean               // caffeine: arrives with the Food package
}

/** average nicotine uptake per cigarette (mg); estimates, see the note at the nicotine event */
const NIC_UPTAKE: Record<string, number> = { 'Cigarette light': 1.0, Cigarette: 1.2, 'Cigarette unfiltered': 1.5 }
export const isCigarette = (o: unknown) => typeof o === 'string' && o.startsWith('Cigarette')

export const EVENTS: EventCfg[] = [
  { key: 'caffeine', name: 'Caffeine', time: true, bev: true },
  { key: 'bowel_movement', name: 'Bowel movement', time: true, levels: ['●', '●●', '●●●'], hints: ['small', 'normal', 'large'] },
  // Nicotine convention: cigarettes = average nicotine taken up per cigarette (smokers absorb about
  // 1-1.5 mg, Benowitz and Jacob 1984; light cigarettes about the same through compensatory puffing; unfiltered a
  // little more); oral products = value on the package.
  { key: 'nicotine', name: 'Nicotine', time: true,
    choices: ['Cigarette light', 'Cigarette', 'Cigarette unfiltered', 'Pouch', 'Vape', 'Gum', 'Lozenge'],
    labels: { Cigarette: 'Cigarette normal' },
    amount: { unit: 'mg', step: '0.1', label: 'amount', remember: true,
      defaults: { 'Cigarette light': NIC_UPTAKE['Cigarette light'], Cigarette: NIC_UPTAKE.Cigarette, 'Cigarette unfiltered': NIC_UPTAKE['Cigarette unfiltered'], Pouch: 9.9 },
      basis: { 'Cigarette light': 'average uptake', Cigarette: 'average uptake', 'Cigarette unfiltered': 'average uptake', Pouch: 'value on the package', Gum: 'value on the package', Lozenge: 'value on the package', Vape: 'value on the package' } } },
  { key: 'ketones', name: 'Ketones', time: true, amount: { unit: 'mmol/L', step: '0.1', label: 'value', required: true }, bg: true, note: true },
  { key: 'cold_exposure', name: 'Cold exposure', time: true, dateField: true, choices: ['Shower', 'Bath'], duration: true, cold: ['cool', 'cold', 'ice'] },
  { key: 'thermal_sensation', name: 'Thermal sensation', time: true, thermal: true },
]

export const ASHRAE: [number, string][] = [[-3, 'cold'], [-2, 'cool'], [-1, 'slightly cool'], [0, 'neutral'], [1, 'slightly warm'], [2, 'warm'], [3, 'hot']]
export const PREF: [number, string][] = [[1, 'want warmer'], [0, 'no change'], [-1, 'want cooler']]

// [schema key, label, unit, step]
export const VITALS: [string, string, string, string][] = [
  ['bp_systolic', 'Blood pressure systolic', 'mmHg', '1'],
  ['bp_diastolic', 'Blood pressure diastolic', 'mmHg', '1'],
  ['insulin_total', 'Insulin total', 'U', '0.5'],
  ['bg_average', 'Blood glucose average', 'mmol/L', '0.1'],
  ['hrv_average', 'HRV average', 'ms', '1'],
  ['resting_hr_average', 'Resting heart rate average', 'bpm', '1'],
]
export const choiceLabel = (cfg: EventCfg, v: string | null | undefined) => (v ? cfg.labels?.[v] ?? v : '')
export const GIRTHS: [string, string][] = [
  ['waist_cm', 'Waist (navel)'], ['chest_cm', 'Chest'], ['thigh_cm', 'Thigh (widest point)'],
  ['biceps_r_cm', 'Biceps (R)'], ['calf_r_cm', 'Calf (R)'], ['neck_cm', 'Neck'],
]
export const TAGS = ['Work', 'Rest', 'Housework', 'Gardening', 'Travelling', 'Event', 'Sick']
export const SPORTS = ['Strength', 'Cardio', 'Mobility']
export const PALS: [number, string][] = [[1.2, 'rest'], [1.375, 'light'], [1.55, 'moderate'], [1.725, 'very active'], [1.9, 'extreme']]
export const SLEEPQ: [number, string][] = [[1, 'very poor'], [2, 'poor'], [3, 'fair'], [4, 'good'], [5, 'very good']]
/** decimals needed to print an activity factor exactly (1.375 and 1.725 need three) */
export const palDigits = (f: number) => (f === 1.375 || f === 1.725 ? 3 : f === 1.55 ? 2 : 1)

// engine value key -> stored metric key
export const VALUE_KEY_MAP: Record<string, string> = {
  waist: 'waist_cm', chest: 'chest_cm', thigh: 'thigh_cm', biceps: 'biceps_r_cm', calf: 'calf_r_cm', neck: 'neck_cm',
  bp_sys: 'bp_systolic', bp_dia: 'bp_diastolic', bg: 'bg_average', insulin: 'insulin_total',
  rhr: 'resting_hr_night', hrv: 'hrv', hrv_avg: 'hrv_average', rhr_avg: 'resting_hr_average', steps: 'steps', activation: 'activation', valence: 'valence',
}
// engine event id -> stored metric key
export const EVENT_KEY_MAP: Record<string, string> = {
  caffeine: 'caffeine', bowel: 'bowel_movement', nicotine: 'nicotine', ketones: 'ketones',
  cold: 'cold_exposure', thermal: 'thermal_sensation',
}
