import { fmt } from '../lib/dates'

/** A logged or templated food: snapshot of the values per 100 g plus the amount. */
export interface FoodItem {
  id: string
  meal?: string | null
  food_id?: string | null
  label: string
  amount_g: number
  kcal_per_100g: number
  protein_per_100g: number
  carbs_per_100g: number
  fat_per_100g: number
  fibre_per_100g?: number | null
  salt_per_100g?: number | null
  caffeine_per_100g?: number | null
  event_id?: string | null
  sort_order?: number
}
export interface Totals { k: number; p: number; c: number; f: number; fb: number; sa: number; caf: number }

/** adds grams of a food with the given values per 100 g to the totals */
export function addPer100(t: Totals, grams: number, k: number, p: number, c: number, f: number, fb?: number | null, sa?: number | null, caf?: number | null) {
  const q = (grams || 0) / 100
  t.k += (k || 0) * q; t.p += (p || 0) * q; t.c += (c || 0) * q; t.f += (f || 0) * q
  t.fb += (fb || 0) * q; t.sa += (sa || 0) * q; t.caf += (caf || 0) * q
}
export const zeroTotals = (): Totals => ({ k: 0, p: 0, c: 0, f: 0, fb: 0, sa: 0, caf: 0 })

export function sumItems(a: FoodItem[] | undefined): Totals {
  const t = zeroTotals()
  for (const e of a || []) addPer100(t, e.amount_g, e.kcal_per_100g, e.protein_per_100g, e.carbs_per_100g, e.fat_per_100g, e.fibre_per_100g, e.salt_per_100g, e.caffeine_per_100g)
  return t
}
export const kcalOf = (e: FoodItem) => (e.kcal_per_100g || 0) * (e.amount_g || 0) / 100
export const mealMacro = (a: FoodItem[]) => { const t = sumItems(a); return `P ${fmt(t.p)}   C ${fmt(t.c)}   F ${fmt(t.f)} g` }
export const macroTxt = (e: FoodItem) => {
  const q = e.amount_g / 100
  const n = (v: number) => fmt(v * q, v * q < 10 && v * q > 0 ? 1 : 0)
  return `P ${n(e.protein_per_100g)}   C ${n(e.carbs_per_100g)}   F ${n(e.fat_per_100g)} g`
}
export function macroLine(t: Totals) {
  const kc = [t.p * 4, t.c * 4, t.f * 9], sum = kc[0] + kc[1] + kc[2]
  const pc = (i: number) => (sum ? ` (${fmt(kc[i] / sum * 100)} %)` : '')
  return `${fmt(t.k)} kcal    P ${fmt(t.p)} g${pc(0)}    C ${fmt(t.c)} g${pc(1)}    F ${fmt(t.f)} g${pc(2)}    fibre ${fmt(t.fb, 1)} g    salt ${fmt(t.sa, 1)} g`
}

/** Food database entry (payload of record type "food"). */
export interface Food {
  name: string
  kcal_per_100g: number
  protein_per_100g: number
  carbs_per_100g: number
  fat_per_100g: number
  fibre_per_100g: number
  salt_per_100g: number
  caffeine_per_100g: number
  is_caffeine_drink: boolean
  default_portion_g: number
  is_favourite: boolean
  use_count: number
  source: string
  source_ref?: string | null
}
export const snapshot = (id: string, f: Food & { id: string }, amount: number, meal?: string | null): FoodItem => ({
  id, meal: meal ?? null, food_id: f.id, label: f.name, amount_g: amount,
  kcal_per_100g: f.kcal_per_100g, protein_per_100g: f.protein_per_100g, carbs_per_100g: f.carbs_per_100g, fat_per_100g: f.fat_per_100g,
  fibre_per_100g: f.fibre_per_100g || 0, salt_per_100g: f.salt_per_100g || 0, caffeine_per_100g: f.caffeine_per_100g || 0,
})
