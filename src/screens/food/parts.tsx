// Pieces shared by the food views: values per 100 g, a food row, the sheet of a logged entry.
import { useState } from 'react'
import { Chip, NumInput } from '../../components/ui'
import { Sheet, useConfirm } from '../../components/Sheet'
import { useDragSort } from '../../components/useDrag'
import { type FoodRec } from '../../data/foodStore'
import { MEALS } from '../../food/config'
import { kcalOf, macroTxt, type FoodItem } from '../../food/nutrition'
import { fmt } from '../../lib/dates'

/** nutrient values per 100 g, for a food, a logged entry or a recipe */
export function Per100({ f }: { f: { kcal_per_100g: number; protein_per_100g: number; carbs_per_100g: number; fat_per_100g: number; fibre_per_100g?: number | null; salt_per_100g?: number | null; caffeine_per_100g?: number | null } }) {
  return (
    <div className="per100">
      <div><span>kcal</span><b>{fmt(f.kcal_per_100g)}</b></div>
      <div><span>Protein</span><b>{fmt(f.protein_per_100g, 1)} g</b></div>
      <div><span>Carbs</span><b>{fmt(f.carbs_per_100g, 1)} g</b></div>
      <div><span>Fat</span><b>{fmt(f.fat_per_100g, 1)} g</b></div>
      <div><span>Fibre</span><b>{fmt(f.fibre_per_100g || 0, 1)} g</b></div>
      <div><span>Salt</span><b>{fmt(f.salt_per_100g || 0, 2)} g</b></div>
      {(f.caffeine_per_100g || 0) > 0 && <div><span>Caffeine</span><b>{fmt(f.caffeine_per_100g!)} mg</b></div>}
    </div>
  )
}

export function FoodRow({ e, drag, onOpen, onDelete, gramsEdit }: {
  e: FoodItem; drag: ReturnType<typeof useDragSort>; onOpen?: () => void; onDelete: () => void; gramsEdit?: (g: number) => void
}) {
  const cls = ['fi', drag.dragId === e.id && 'drag', drag.target?.beforeId === e.id && drag.dragId && 'drop-before'].filter(Boolean).join(' ')
  return (
    <div className={cls} data-id={e.id} data-meal={e.meal ?? undefined}>
      <button className="grip" aria-label={`Drag ${e.label} to another position or meal`} title="Drag to move"
        onPointerDown={(ev) => drag.start(ev, e.id)}>≡</button>
      <span className="fi-c">
        {onOpen ? <button className="fi-n" aria-label={`Move or change ${e.label}`} onClick={onOpen}>{e.label}</button> : <span>{e.label}</span>}
        <small>{macroTxt(e)}</small>
      </span>
      {gramsEdit ? (
        <span className="row-r"><NumInput step="1" label={`Grams of ${e.label}`} value={e.amount_g} onCommit={(v) => v && v > 0 && gramsEdit(v)} /><small>g</small></span>
      ) : <small>{fmt(e.amount_g)} g</small>}
      <span>{fmt(kcalOf(e))} kcal<button aria-label={`Delete ${e.label}`} onClick={onDelete}>×</button></span>
    </div>
  )
}

export function FoodItemSheet({ e, onClose, onMeal, onAmount, onDelete, tpl, food, onEditFood }: {
  e: FoodItem; onClose: () => void; onMeal: (m: string) => void; onAmount: (g: number) => void; onDelete: () => void; tpl?: boolean
  food?: FoodRec | null; onEditFood?: (id: string) => void
}) {
  const confirm = useConfirm()
  const [g, setG] = useState(String(e.amount_g))
  const ok = () => { const v = parseFloat(g.replace(',', '.')); if (!(v > 0)) return; onAmount(v); onClose() }
  return (
    <Sheet title={e.label} onClose={onClose}>
      <span className="lab" style={{ marginTop: 0 }}>Move to</span>
      <div className="chips" role="group" aria-label="Meal">
        {MEALS.map(([m, l]) => <Chip key={m} on={e.meal === m} onClick={() => { if (e.meal !== m) onMeal(m); onClose() }}>{l}</Chip>)}
      </div>
      <span className="lab">Per 100 g{tpl ? '' : ' (as logged)'}</span>
      <Per100 f={e} />
      {food && Math.abs((food.kcal_per_100g ?? 0) - e.kcal_per_100g) > 0.5 && (
        <div className="note" style={{ padding: '4px 0 0' }}>The food database now says {fmt(food.kcal_per_100g)} kcal per 100 g; this entry keeps the values of the day it was logged.</div>
      )}
      <span className="lab">Amount</span>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="number" inputMode="decimal" step="1" value={g} aria-label="Amount in grams" onChange={(ev) => setG(ev.target.value)} onKeyDown={(ev) => { if (ev.key === 'Enter') ok() }} />
        <span className="unit">g</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
        <button className="btn" onClick={ok}>Save amount</button>
        <button className="btn danger" onClick={() => { onClose(); confirm({ title: tpl ? `Remove “${e.label}” from this template?` : `Delete “${e.label}”?`, detail: `${fmt(e.amount_g)} g`, label: tpl ? 'Remove' : 'Delete', yes: onDelete }) }}>
          {tpl ? 'Remove from template' : 'Delete entry'}
        </button>
        {onEditFood && (food
          ? <button className="btn ghost" onClick={() => onEditFood(food.id)}>Edit food</button>
          : <button className="btn ghost" disabled title="This entry has no food in the database (deleted or imported without one)">Edit food</button>)}
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>
    </Sheet>
  )
}
