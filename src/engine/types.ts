// The engine's in-memory state: a compact, per-day view of the synced records, built by ./state.ts.
// Short field names keep the per-day maps small; the record payloads (data/*) keep the stored column names.

export interface Profile { sex: 'm' | 'f'; birth: string; height: number; age?: number; hidden?: string[] }

/** one event (caffeine, nicotine, thermal, custom, ...) */
export interface Ev {
  id?: string
  n: number                       // sequence within the day
  t: string | null                // time HH:MM
  l: number | null                // level (dots 1-3, ASHRAE -3..3, EHS ...)
  o: string | null                // option / choice (e.g. 'Pouch', 'Shower')
  d: number | null                // duration in minutes
  a?: number | null               // amount (mg, mmol/L, custom unit)
  pr?: number | null              // thermal preference
  cl?: number | null              // cold level
  temp?: number | null
  comment?: string | null
  bg?: number | null              // blood glucose at the time of the entry (mmol/L), ketones
  dn?: string | null              // custom event: definition name at the time
  ll?: string | null              // custom event: level label
  u?: string | null               // custom event: unit
  mg?: number | null              // caffeine: milligrams
  bev?: string | null             // caffeine: food id of the drink
  bevName?: string | null
  ml?: number | null
  est?: boolean
  link?: string                   // caffeine: linked food_log id
}

export interface Sleep { bed: string | null; wake: string | null; bedDate: string | null; wakeDate: string | null; q: number | null }

export interface BfSkin { method: 'skinfold'; a: number | null; c: number | null; t: number | null }
export interface BfScale { method: 'scale'; manual: number | null }
export type Bf = BfSkin | BfScale

export interface Day {
  weight?: number | null
  pal?: number | null
  palManual?: boolean
  comment?: string
  values: Record<string, number | string | null>
  events: Record<string, Ev[]>
  tags: string[]
  sport: string[]
  sportAuto?: string[]
  sleep?: Sleep
  bf?: Bf
  bfRaw?: { ch: number | null; ab: number | null; cr: number | null; tr: number | null; th: number | null; scale: number | null }
  bfSk?: { a: number | null; c: number | null; t: number | null }
  insulin?: Record<string, number>
  mealBg?: Record<string, number>
}

/** a logged food: per-100 g values as they were at the time of logging */
export interface LogItem {
  id?: string; meal: string; food?: string | null; label?: string; g: number
  k: number; p: number; c: number; f: number; fb?: number; sa?: number; caf?: number; ev?: string; _o?: number
}

export interface SessItem {
  id?: string; ex?: string; name?: string; sets?: number | null; reps?: number | null; repsMode?: string | null; kg?: number | null
  rest?: number | null; hold?: number | null; min?: number | null; km?: number | null; hr?: number | null; hrmax?: number | null; kcal?: number | null; note?: string | null
}
export interface Session { id?: string; created?: number; time?: string | null; kind: string; title?: string; dur?: number | null; rpe?: number | null; items: SessItem[]; comment?: string | null }
export interface SessTemplate { id: string; created?: number; kind: string; title: string; items: SessItem[] }

export interface Nut { k?: number | null; p?: number | null; c?: number | null; f?: number | null; sa?: number | null }
export interface SuppIntake {
  id?: string; slot?: string; supp?: string; name: string; cat?: string; form?: string; dose: number; unit: string
  n: number; nut?: Nut | null; plan?: boolean; status?: 'taken' | 'skipped' | 'planned' | null; t?: string | null
}
export interface Supp {
  id: string; name: string; cat?: string; form?: string; dose: number; unit: string; n?: number; used?: number; sel?: boolean; gpu?: number | null
  slots?: string[]; days?: 'daily' | number[]; cycle?: { on: number; off: number; start: string } | null; nut?: Nut | null
}

export interface Food {
  id: string; name: string; k: number; p: number; c: number; f: number; fb?: number | null; sa?: number | null; caf?: number | null
  bev?: boolean; portion?: number | null; fav?: boolean; used?: number; src?: string; ref?: string | null
}
export interface FoodTplItem { meal?: string | null; food?: string | null; label: string; g: number; k: number; p: number; c: number; f: number }
export interface FoodTpl { id: string; created?: number; name: string; items: FoodTplItem[] }
export interface Exercise { id: string; name: string; kind: string; used?: number }

export type SprintKind = 'loss' | 'gain' | 'maintain'
export interface Sprint {
  id: string; name: string; kind: SprintKind; created: number; start: string
  startWeight: number; goalMode: 'weight' | 'bf'; targetWeight: number | null
  startBf: number | null; goalBf: number | null; leanShare: number; weeks: number; pal: number; kcalPerKg: number
}

export interface BloodItem { id?: string; marker: string; unit?: string | null; value?: number | null; lo?: number | null; hi?: number | null }
export interface Bloodwork { id: string; created?: number; date: string; time?: string | null; title?: string; lab?: string; note?: string; items: BloodItem[] }
export interface BloodTpl { id: string; created?: number; name: string; preset: boolean; items: BloodItem[] }
export interface BloodMarker { id: string; name: string; unit: string; lo: number | null; hi: number | null }

export interface CustomDef { id: string; name: string; measure: 'count' | 'amount' | 'dots'; unit?: string; labels?: string[]; duration?: boolean; text?: boolean; archived?: boolean; created?: number }
export interface RecipeItem { label: string; amount_g: number; kcal_per_100g: number; protein_per_100g: number; carbs_per_100g: number; fat_per_100g: number; fibre_per_100g?: number; salt_per_100g?: number; caffeine_per_100g?: number }
export interface Recipe { id: string; name: string; final_weight_g?: number | null; items?: RecipeItem[] }
export interface Consent { version?: string; accepted_at?: string }

export interface EngineState {
  profile: Profile
  days: Record<string, Day>
  log: Record<string, LogItem[]>
  sessions: Record<string, Session[]>
  suppLog: Record<string, SuppIntake[]>
  blood: Bloodwork[]
  bloodTpls: BloodTpl[]
  bloodMarkers: BloodMarker[]
  sprints: Sprint[]
  customTags: string[]
  customDefs: CustomDef[]
  recipes: Recipe[]
  foods: Food[]
  supps: Supp[]
  exercises: Exercise[]
  templates: SessTemplate[]
  mealTpls: FoodTpl[]
  dayTpls: FoodTpl[]
  consent?: Consent
}

export const emptyState = (): EngineState => ({
  profile: { sex: 'm', birth: '1990-01-01', height: 175 }, days: {}, log: {}, sessions: {}, suppLog: {},
  blood: [], bloodTpls: [], bloodMarkers: [], sprints: [], customTags: [], customDefs: [], recipes: [], foods: [], supps: [], exercises: [], templates: [], mealTpls: [], dayTpls: [],
})

/** totals of a list of logged foods or of a day */
export type { Totals } from '../food/nutrition'
