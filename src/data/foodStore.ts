// Food database, food log, templates, insulin per meal and caffeine drinks.
import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import type { LocalDb } from './localDb'
import type { TrackedRecord } from './types'
import { deleteRecord, patchRecord, saveMany, saveRecord } from './repo'
import { randomId, stableId } from './uuid'
import { MEALS, SEED, BEV_ORDER, mealFor, needsEntry, seedPayload } from '../food/config'
import { snapshot, sumItems, type Food, type FoodItem } from '../food/nutrition'
import { addDays } from '../lib/dates'

export type FoodRec = Food & { id: string }
export type LogItem = FoodItem & { date: string; n?: number }
export interface Template { id: string; kind: 'meal' | 'day'; name: string; created: number; items: FoodItem[] }
/** A recipe (record type dish): ingredients with grams; optionally the weighed final weight after cooking. */
export interface Recipe { id: string; name: string; items: FoodItem[]; final_weight_g: number | null; default_portion_g: number; use_count: number; is_favourite?: boolean; created: number }

/** raw weight of all ingredients */
export const recipeRaw = (r: Pick<Recipe, 'items'>) => r.items.reduce((t, i) => t + (i.amount_g || 0), 0)
/** weight the per-100 g values refer to: the weighed final weight, otherwise the raw sum */
export const recipeWeight = (r: Pick<Recipe, 'items' | 'final_weight_g'>) => (r.final_weight_g && r.final_weight_g > 0 ? r.final_weight_g : recipeRaw(r))

/** A recipe as a food: values per 100 g of the finished dish. Logging it works exactly like a food. */
export function recipeToFood(r: Recipe): FoodRec {
  const w = recipeWeight(r), t = sumItems(r.items), k = w > 0 ? 100 / w : 0
  return {
    id: r.id, name: r.name, kcal_per_100g: t.k * k, protein_per_100g: t.p * k, carbs_per_100g: t.c * k, fat_per_100g: t.f * k,
    fibre_per_100g: t.fb * k, salt_per_100g: t.sa * k, caffeine_per_100g: t.caf * k, is_caffeine_drink: false,
    default_portion_g: r.default_portion_g || 100, is_favourite: !!r.is_favourite, use_count: r.use_count || 0, source: 'recipe',
  }
}

export function useRecipes(): Recipe[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return []
    const all = await db.records.where('type').equals('dish').toArray()
    return all.filter(live).map((r) => ({ ...(r.payload as unknown as Recipe), id: r.id }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
  }, [db]) ?? []
}

const live = (r: TrackedRecord) => !r.deleted
const mealIdx = (m?: string | null) => { const i = MEALS.findIndex((x) => x[0] === m); return i < 0 ? 99 : i }

export function useFoods(): FoodRec[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return []
    const all = await db.records.where('type').equals('food').toArray()
    return all.filter(live).map((r) => ({ ...(r.payload as unknown as Food), id: r.id }))
  }, [db]) ?? []
}

/** foods and recipes together, as the search and the day screen offer them */
export function useAllFoods(): FoodRec[] {
  const foods = useFoods(), recipes = useRecipes()
  return useMemo(() => [...foods, ...recipes.map(recipeToFood)], [foods, recipes])
}

/** Ciqual codes already present in the food database (so the search does not offer them twice) */
export const ciqualCodes = (foods: FoodRec[]) => new Set(foods.filter((z) => z.source === 'ciqual').map((z) => z.source_ref))

export function useFoodLog(date: string): LogItem[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return []
    const all = await db.records.where('[type+date]').equals(['food_log', date]).toArray()
    return all.filter(live).map((r) => ({ ...(r.payload as unknown as LogItem), id: r.id }))
      .sort((a, b) => mealIdx(a.meal) - mealIdx(b.meal) || (a.sort_order ?? 0) - (b.sort_order ?? 0) || (a.n ?? 0) - (b.n ?? 0))
  }, [db, date]) ?? []
}

export function useTemplates(kind: 'meal' | 'day'): Template[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return []
    const all = await db.records.where('type').equals('food_template').toArray()
    return all.filter((r) => live(r) && r.payload.kind === kind).map((r) => ({ ...(r.payload as unknown as Template), id: r.id }))
  }, [db, kind]) ?? []
}

export function useInsulin(date: string): Record<string, number> {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return {}
    const all = await db.records.where('[type+date]').equals(['meal_insulin', date]).toArray()
    const o: Record<string, number> = {}
    for (const r of all.filter(live)) if (typeof r.payload.units === 'number') o[String(r.payload.meal)] = r.payload.units
    return o
  }, [db, date]) ?? {}
}

/** blood glucose before each meal (mmol/L) */
export function useMealGlucose(date: string): Record<string, number> {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return {}
    const all = await db.records.where('[type+date]').equals(['meal_glucose', date]).toArray()
    const o: Record<string, number> = {}
    for (const r of all.filter(live)) if (typeof r.payload.mmol === 'number') o[String(r.payload.meal)] = r.payload.mmol
    return o
  }, [db, date]) ?? {}
}

/** how often each food is used: days in the log, templates */
export function useFoodUsage(enabled: boolean): Map<string, { n: number; m: number }> {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    const out = new Map<string, { n: number; m: number }>()
    if (!db || !enabled) return out
    const days = new Map<string, Set<string>>()
    await db.records.where('type').equals('food_log').each((r) => {
      if (r.deleted || !r.payload.food_id) return
      const id = String(r.payload.food_id)
      if (!days.has(id)) days.set(id, new Set())
      days.get(id)!.add(String(r.payload.date))
    })
    for (const [id, s] of days) out.set(id, { n: s.size, m: 0 })
    await db.records.where('type').equals('food_template').each((r) => {
      if (r.deleted) return
      const ids = new Set(((r.payload.items as FoodItem[]) || []).map((i) => i.food_id).filter(Boolean) as string[])
      for (const id of ids) { const u = out.get(id) || { n: 0, m: 0 }; u.m++; out.set(id, u) }
    })
    return out
  }, [db, enabled]) ?? new Map()
}

/** days with logged food, newest first (for "save a logged day as a template") */
export function useLoggedDays(enabled: boolean): { date: string; items: FoodItem[] }[] {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db || !enabled) return []
    const m = new Map<string, FoodItem[]>()
    await db.records.where('type').equals('food_log').each((r) => {
      if (r.deleted) return
      const d = String(r.payload.date)
      if (!m.has(d)) m.set(d, [])
      m.get(d)!.push({ ...(r.payload as unknown as FoodItem), id: r.id })
    })
    return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([date, items]) => ({ date, items }))
  }, [db, enabled]) ?? []
}

/** last logged weights for the energy band (90 days back) */
export function useRecentWeights(date: string) {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return []
    const all = await db.records.where('[type+date]').between(['day_log', addDays(date, -89)], ['day_log', date], true, true).toArray()
    return all.filter((r) => live(r) && typeof r.payload.weight_kg === 'number')
      .map((r) => ({ date: String(r.payload.date), w: r.payload.weight_kg as number }))
      .sort((a, b) => (a.date < b.date ? 1 : -1))
  }, [db, date]) ?? []
}

export const bevList = (foods: FoodRec[]) => {
  const o = (n: string) => { const i = BEV_ORDER.indexOf(n); return i < 0 ? 99 : i }
  return foods.filter((f) => f.is_caffeine_drink).sort((a, b) => o(a.name) - o(b.name) || a.name.localeCompare(b.name, 'en'))
}

async function nextOrder(db: LocalDb, date: string, meal: string) {
  const all = await db.records.where('[type+date]').equals(['food_log', date]).toArray()
  const same = all.filter((r) => live(r) && r.payload.meal === meal)
  return same.reduce((mx, r) => Math.max(mx, Number(r.payload.sort_order ?? 0)), 0) + 1
}

export function useFoodWriter() {
  const { db, session } = useAuth()
  const uid = session?.user.id ?? 'none'
  const need = () => { if (!db) throw new Error('Not signed in'); return db }

  const w = {
    async addFood(f: Food): Promise<FoodRec> {
      const id = randomId()
      await saveRecord(need(), id, 'food', { ...f })
      return { ...f, id }
    },
    async updateFood(id: string, patch: Partial<Food>) {
      const d = need()
      const r = await d.records.get(id)
      await patchRecord(d, id, r?.type === 'dish' ? 'dish' : 'food', patch)   // the favourite star also works on recipes
    },
    async saveRecipe(r: Omit<Recipe, 'id'> & { id?: string }) {
      const id = r.id ?? randomId()
      const { id: _drop, ...payload } = { ...r, id }
      void _drop
      await saveRecord(need(), id, 'dish', payload as unknown as Record<string, unknown>)
      return id
    },
    async deleteFood(id: string) { await deleteRecord(need(), id) },
    /** adds the starter foods the list does not hold yet (by name), so the caffeine drinks are never doubled */
    async seedFoods() {
      const d = need()
      const have = new Set((await d.records.where('type').equals('food').toArray()).filter(live).map((r) => String(r.payload.name ?? '').trim().toLowerCase()))
      await saveMany(d, SEED.filter((row) => !have.has(row[0].toLowerCase())).map((row) => ({ id: randomId(), type: 'food' as const, payload: seedPayload(row) })))
    },
    /** pulling a Ciqual entry copies it into the user's own list; from then on it is theirs to edit */
    async importCiqual(x: { n: string; k: number; p: number; c: number; f: number; fb: number; sa: number; code: string }, foods: FoodRec[]): Promise<FoodRec> {
      const hit = foods.find((z) => z.source === 'ciqual' && z.source_ref === x.code)
      if (hit) return hit
      return w.addFood({ name: x.n, kcal_per_100g: x.k, protein_per_100g: x.p, carbs_per_100g: x.c, fat_per_100g: x.f, fibre_per_100g: x.fb,
        salt_per_100g: x.sa || 0, caffeine_per_100g: 0, is_caffeine_drink: false, default_portion_g: 100, is_favourite: false, use_count: 0, source: 'ciqual', source_ref: x.code })
    },
    async addLog(date: string, meal: string, f: FoodRec, amount: number) {
      const d = need()
      const item = snapshot(randomId(), f, amount, meal)
      await saveRecord(d, item.id, 'food_log', { ...item, date, n: Date.now(), sort_order: await nextOrder(d, date, meal) })
      // remembers the amount for next time; a recipe keeps it on the recipe itself
      await patchRecord(d, f.id, f.source === 'recipe' ? 'dish' : 'food', { use_count: (f.use_count || 0) + 1, default_portion_g: amount })
      return item.id
    },
    async addItems(date: string, items: FoodItem[], meal?: string) {
      const d = need()
      const base: Record<string, number> = {}
      const out = []
      for (const i of items) {
        const m = meal ?? i.meal ?? 'snack'
        base[m] = base[m] ?? (await nextOrder(d, date, m))
        const id = randomId()
        out.push({ id, type: 'food_log' as const, payload: { ...i, id, meal: m, date, n: Date.now(), sort_order: base[m]++, event_id: null } })
      }
      await saveMany(d, out)
      return out.map((o) => o.id)
    },
    async updateLog(item: LogItem, patch: Partial<LogItem>) {
      const { id, ...rest } = item
      await saveRecord(need(), id, 'food_log', { ...rest, ...patch })
    },
    /** deleting a food entry that belongs to a caffeine drink removes the drink event too */
    async deleteLog(item: LogItem) {
      const d = need()
      await deleteRecord(d, item.id)
      if (item.event_id) await deleteRecord(d, item.event_id)
    },
    /** move an entry within or across meals; beforeId = the entry it should precede (null = end of meal) */
    async moveLog(date: string, id: string, meal: string, beforeId: string | null, list: LogItem[]) {
      const d = need()
      const item = list.find((x) => x.id === id)
      if (!item) return
      const others = list.filter((x) => x.meal === meal && x.id !== id)
      const i = beforeId ? others.findIndex((x) => x.id === beforeId) : others.length
      const prev = i > 0 ? others[i - 1].sort_order ?? 0 : null
      const next = i >= 0 && i < others.length ? others[i].sort_order ?? 0 : null
      const order = prev == null && next == null ? 1 : prev == null ? next! - 1 : next == null ? prev + 1 : (prev + next) / 2
      await w.updateLog(item, { meal, sort_order: order, date })
      void d
    },
    async setInsulin(date: string, meal: string, units: number | null) {
      const d = need()
      const id = await stableId(`${uid}:meal_insulin:${date}:${meal}`)
      if (units == null || units < 0) await deleteRecord(d, id)
      else await saveRecord(d, id, 'meal_insulin', { date, meal, units })
    },
    async setMealGlucose(date: string, meal: string, mmol: number | null) {
      const d = need()
      const id = await stableId(`${uid}:meal_glucose:${date}:${meal}`)
      if (mmol == null || mmol <= 0) await deleteRecord(d, id)
      else await saveRecord(d, id, 'meal_glucose', { date, meal, mmol })
    },
    // ---------- templates ----------
    async createTemplate(kind: 'meal' | 'day', name: string, items: FoodItem[] = []) {
      const id = randomId()
      await saveRecord(need(), id, 'food_template', { kind, name, created: Date.now(), items })
      return id
    },
    async saveTemplate(t: Template) {
      const { id, ...rest } = t
      await saveRecord(need(), id, 'food_template', rest as unknown as Record<string, unknown>)
    },
    async deleteTemplate(id: string) { await deleteRecord(need(), id) },
    // ---------- caffeine drinks: an event (timing) linked to a food entry (energy, caffeine) ----------
    async addCaffeine(date: string, f: FoodRec, ml: number, time: string | null) {
      const d = need()
      const evId = randomId()
      let logId: string | null = null
      if (needsEntry(f.kcal_per_100g, ml)) {
        logId = randomId()
        const meal = mealFor(time)
        await saveRecord(d, logId, 'food_log', { ...snapshot(logId, f, ml, meal), date, n: Date.now(), sort_order: await nextOrder(d, date, meal), event_id: evId })
      }
      await saveRecord(d, evId, 'metric_event', {
        metric_key: 'caffeine', date, n: Date.now(), time: time || null, food_id: f.id, bev_name: f.name, volume_ml: ml,
        amount: Math.round((f.caffeine_per_100g || 0) * ml / 100), is_estimate: false, food_log_id: logId,
      })
      await patchRecord(d, f.id, 'food', { use_count: (f.use_count || 0) + 1 })
    },
    async updateCaffeine(ev: TrackedRecord, date: string, time: string | null, f: FoodRec | null, ml: number | null) {
      const d = need()
      const p: Record<string, unknown> = { ...ev.payload, date, time: time || null }
      const oldLog = p.food_log_id ? await d.records.get(String(p.food_log_id)) : undefined
      if (f && ml && ml > 0) {
        Object.assign(p, { food_id: f.id, bev_name: f.name, volume_ml: ml, amount: Math.round((f.caffeine_per_100g || 0) * ml / 100), is_estimate: false })
        if (needsEntry(f.kcal_per_100g, ml)) {
          const logId = (oldLog && !oldLog.deleted ? oldLog.id : null) ?? randomId()
          const meal = mealFor(time)
          await saveRecord(d, logId, 'food_log', { ...snapshot(logId, f, ml, meal), date, n: Date.now(), sort_order: await nextOrder(d, date, meal), event_id: ev.id })
          p.food_log_id = logId
        } else {
          if (oldLog) await deleteRecord(d, oldLog.id)
          p.food_log_id = null
        }
      } else if (oldLog && !oldLog.deleted) {
        await saveRecord(d, oldLog.id, 'food_log', { ...oldLog.payload, date })
      }
      await saveRecord(d, ev.id, 'metric_event', p)
    },
    async deleteCaffeine(ev: TrackedRecord) {
      const d = need()
      await deleteRecord(d, ev.id)
      if (ev.payload.food_log_id) await deleteRecord(d, String(ev.payload.food_log_id))
    },
  }
  return w
}

/** caffeine of a day: from food entries, plus drinks without a food entry */
export function caffeineTotal(log: LogItem[], events: TrackedRecord[] | undefined) {
  const food = log.reduce((t, e) => t + (e.caffeine_per_100g || 0) * e.amount_g / 100, 0)
  const loose = (events || []).filter((e) => !e.payload.food_log_id).reduce((t, e) => t + (Number(e.payload.amount) || 0), 0)
  return food + loose
}
