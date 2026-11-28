// Food → Recipes: ingredients with grams and an optional final weight.
import { useEffect, useState } from 'react'
import { NumInput } from '../../components/ui'
import { toast, useConfirm } from '../../components/Sheet'
import { useFoodWriter, useFoods, useRecipes, recipeToFood, recipeRaw, recipeWeight, type Recipe } from '../../data/foodStore'
import { kcalOf, macroTxt, snapshot, sumItems, type FoodItem } from '../../food/nutrition'
import { fmt } from '../../lib/dates'
import { randomId } from '../../data/uuid'
import { Per100 } from './parts'
import { FoodSearch } from './AddFood'

// ---------------------------------------------------------------- recipes
/** Recipes: ingredients with grams, optionally the weighed final weight. In the diary a recipe is added like a food. */
export function Recipes({ openId, onOpened, onBack }: { openId?: string | null; onOpened?: () => void; onBack?: () => void }) {
  const recipes = useRecipes()
  const [edit, setEdit] = useState<{ r: Recipe | null; back?: boolean } | null>(null)
  useEffect(() => {
    if (!openId) return
    const r = recipes.find((x) => x.id === openId)
    if (r) { setEdit({ r, back: true }); onOpened?.() }
  }, [openId, recipes, onOpened])

  if (edit) return <RecipeEdit r={edit.r} onClose={() => { const b = edit.back; setEdit(null); window.scrollTo(0, 0); if (b) onBack?.() }} />
  return (
    <>
      <div className="note">A recipe adds up its ingredients and gives values per 100 g of the finished dish. In the Day view it appears in the search like a food; enter the grams you eat. Entries already logged keep their values when you change a recipe.</div>
      <div className="toolbar"><button className="btn" onClick={() => setEdit({ r: null })}>+ New recipe</button></div>
      <div className="sheet">
        {recipes.length ? recipes.map((r) => {
          const f = recipeToFood(r), raw = recipeRaw(r)
          return (
            <div key={r.id} className="srow">
              <button aria-label={`Edit ${r.name}`} onClick={() => setEdit({ r })}>
                <b>{r.name}</b>
                <small>{fmt(f.kcal_per_100g)} kcal   P {fmt(f.protein_per_100g, 1)}  C {fmt(f.carbs_per_100g, 1)}  F {fmt(f.fat_per_100g, 1)}   per 100 g</small>
                <small>{r.items.length} ingredient{r.items.length === 1 ? '' : 's'}, {fmt(raw)} g raw{r.final_weight_g ? `, ${fmt(r.final_weight_g)} g finished` : ''}</small>
              </button>
              <span />
            </div>
          )
        }) : <div className="empty" style={{ paddingTop: 12 }}>No recipes yet.</div>}
      </div>
    </>
  )
}

function RecipeEdit({ r, onClose }: { r: Recipe | null; onClose: () => void }) {
  const w = useFoodWriter()
  const confirm = useConfirm()
  const foods = useFoods()
  const [name, setName] = useState(r?.name ?? '')
  const [items, setItems] = useState<FoodItem[]>(r?.items ?? [])
  const [fin, setFin] = useState<number | null>(r?.final_weight_g ?? null)
  const [add, setAdd] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const raw = recipeRaw({ items })
  const used = recipeWeight({ items, final_weight_g: fin })
  const per = recipeToFood({ id: '', name, items, final_weight_g: fin, default_portion_g: 100, use_count: 0, created: 0 })
  const tot = sumItems(items)
  const change = fin && raw ? Math.round((fin / raw - 1) * 100) : null

  async function save() {
    if (!name.trim()) { setErr('Give the recipe a name.'); return }
    if (!items.length) { setErr('Add at least one ingredient.'); return }
    await w.saveRecipe({
      id: r?.id, name: name.trim(), items, final_weight_g: fin && fin > 0 ? fin : null,
      default_portion_g: r?.default_portion_g ?? 100, use_count: r?.use_count ?? 0, is_favourite: r?.is_favourite ?? false, created: r?.created ?? Date.now(),
    })
    toast(`Recipe “${name.trim()}” saved.`)
    onClose()
  }

  return (
    <>
      <div className="toolbar"><button className="btn ghost" onClick={onClose}>‹ Back to recipes</button></div>
      <section className="sec">
        <div className="sec-h">{r ? 'Change recipe' : 'New recipe'}</div>
        <div className="sheet">
          <div className="block">
            <span className="lab" style={{ marginTop: 0 }}>Name</span>
            <input type="text" value={name} maxLength={80} placeholder="e.g. Dinkelbrei" aria-label="Recipe name" onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="meal-h"><span>Ingredients{items.length ? <small>{fmt(raw)} g   {fmt(tot.k)} kcal</small> : null}</span>
            <button className="plus" aria-label="Add ingredient" onClick={() => setAdd(true)}>+</button></div>
          {items.length ? items.map((e) => (
            <div key={e.id} className="fi">
              <span />
              <span className="fi-c"><span>{e.label}</span><small>{macroTxt(e)}</small></span>
              <span className="row-r"><NumInput step="1" label={`Grams of ${e.label}`} value={e.amount_g}
                onCommit={(v) => { if (v && v > 0) setItems(items.map((x) => (x.id === e.id ? { ...x, amount_g: v } : x))) }} /><small>g</small></span>
              <span>{fmt(kcalOf(e))} kcal<button aria-label={`Remove ${e.label}`} onClick={() => setItems(items.filter((x) => x.id !== e.id))}>×</button></span>
            </div>
          )) : <div className="empty">No ingredients yet. Tap + to add one (water counts too).</div>}
          <label className="row">
            <span className="row-l">Final weight<small className="sub">optional: the finished dish weighed without the pot; empty = sum of the ingredients ({fmt(raw)} g)</small></span>
            <span className="row-r"><NumInput step="1" min="1" label="Final weight in grams" placeholder={raw ? fmt(raw) : '–'} value={fin} onCommit={(v) => setFin(v && v > 0 ? v : null)} /><span className="unit">g</span></span>
          </label>
          {change != null && <div className="note">{change < 0 ? `${-change} % lighter than the raw ingredients (water lost while cooking)` : change > 0 ? `${change} % heavier than the raw ingredients (liquid absorbed)` : 'Same as the raw ingredients.'}</div>}
          <div className="block">
            <span className="lab" style={{ marginTop: 0 }}>Per 100 g of the finished dish{used ? ` (from ${fmt(used)} g)` : ''}</span>
            <Per100 f={per} />
          </div>
          {err && <div className="note err" role="alert">{err}</div>}
          <div className="block" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" onClick={save}>Save recipe</button>
            <button className="btn ghost" onClick={onClose}>Cancel</button>
            {r && <button className="btn danger" onClick={() => confirm({ title: `Delete recipe “${r.name}”?`, detail: 'Entries already logged keep their values. The recipe disappears from the search.', yes: async () => { await w.deleteFood(r.id); onClose() } })}>Delete recipe</button>}
          </div>
        </div>
      </section>
      {add && (
        <FoodSearch title="Recipe" foods={foods} onClose={() => setAdd(false)}
          onAddFood={(f, g) => { setItems([...items, snapshot(randomId(), f, g, null)]); w.updateFood(f.id, { default_portion_g: g }) }} />
      )}
    </>
  )
}
