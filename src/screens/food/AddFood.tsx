// Adding a food: search (own foods, recipes, template meals, Ciqual), amount, and the editor of a food.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { ciqualCodes, useFoodWriter, useTemplates, type FoodRec, type Template } from '../../data/foodStore'
import { CIQ_CREDIT } from '../../food/config'
import { ciqSearch, ciqualFailed, loadCiqual, type Ciq } from '../../food/ciqual'
import { sumItems, type Food as FoodT } from '../../food/nutrition'
import { fmt } from '../../lib/dates'

// ---------------------------------------------------------------- add food: search, amount, new food
export function useCiqual(q: string) {
  const [list, setList] = useState<Ciq[]>([])
  useEffect(() => { loadCiqual().then(setList) }, [])
  return useMemo(() => (q.trim().length >= 2 ? ciqSearch(list, q, 25) : []), [list, q])
}

export function FoodSearch({ title, foods, onClose, onAddFood, onAddTemplate, excludeTpl }: {
  title: string; foods: FoodRec[]; onClose: () => void
  onAddFood: (f: FoodRec, g: number) => void; onAddTemplate?: (t: Template) => void; excludeTpl?: string
}) {
  const w = useFoodWriter()
  const tpls = useTemplates('meal')
  const [q, setQ] = useState('')
  const [step, setStep] = useState<{ s: 'search' } | { s: 'amount'; f: FoodRec } | { s: 'new'; name: string }>({ s: 'search' })
  const hits = useCiqual(q)
  const ql = q.toLowerCase().trim()
  if (step.s === 'amount') return <AmountStep f={step.f} title={title} onBack={() => setStep({ s: 'search' })} onClose={onClose} onAdd={(g) => { onAddFood(step.f, g); onClose() }} />
  if (step.s === 'new') return <FoodEdit initial={{ name: step.name }} onClose={() => setStep({ s: 'search' })} foods={foods} saveLabel="Save and continue" onSaved={(f) => setStep({ s: 'amount', f })} />

  const mt = onAddTemplate ? tpls.filter((t) => t.items.length && t.id !== excludeTpl && (!ql || t.name.toLowerCase().includes(ql))) : []
  const list = foods.filter((f) => !ql || f.name.toLowerCase().includes(ql))
    .sort((a, b) => Number(b.is_favourite) - Number(a.is_favourite) || (b.use_count || 0) - (a.use_count || 0) || a.name.localeCompare(b.name, 'en')).slice(0, 40)
  const have = ciqualCodes(foods)
  const ciq = hits.filter((x) => !have.has(x.code))
  return (
    <Sheet title={`${title}: add food`} onClose={onClose}>
      <input type="search" placeholder="Search" value={q} autoFocus onChange={(e) => setQ(e.target.value)} aria-label="Search foods" />
      {mt.length > 0 && (
        <>
          <div className="grp">Template meals</div>
          {mt.map((t) => (
            <button key={t.id} className="res" onClick={() => { onAddTemplate!(t); onClose() }}>
              <span>{t.name}</span><small>{t.items.length} foods   {fmt(sumItems(t.items).k)} kcal</small>
            </button>
          ))}
          <div className="grp">Foods</div>
        </>
      )}
      {list.map((f) => (
        <div key={f.id} className="res">
          <button className={f.is_favourite ? 'star on' : 'star'} aria-label="Favourite" onClick={() => w.updateFood(f.id, { is_favourite: !f.is_favourite })}>{f.is_favourite ? '★' : '☆'}</button>
          <button style={{ flex: 1, display: 'flex', gap: 8, textAlign: 'left', alignItems: 'baseline' }} onClick={() => setStep({ s: 'amount', f })}>
            <span>{f.name}{f.source === 'recipe' ? <span className="med">Recipe</span> : null}</span><small>{fmt(f.kcal_per_100g)} kcal/100 g</small>
          </button>
        </div>
      ))}
      {!list.length && !ql && <div className="empty" style={{ padding: '12px 0' }}>Your food list is empty.</div>}
      {ql && !foods.some((f) => f.name.toLowerCase() === ql && f.source !== 'recipe') && (
        <button className="res" onClick={() => setStep({ s: 'new', name: q.trim() })}><span>Create food “{q.trim()}”</span><small>enter its values per 100 g</small></button>
      )}
      {ql.length >= 2 ? (
        ciq.length ? (
          <>
            <div className="grp">From the Ciqual database</div>
            {ciq.map((x) => (
              <button key={x.code} className="res" onClick={async () => setStep({ s: 'amount', f: await w.importCiqual(x, foods) })}>
                <span>{x.n}</span><small>{fmt(x.k)} kcal/100 g</small>
              </button>
            ))}
            <div className="note" style={{ padding: '10px 0 0', fontSize: 12 }}>{CIQ_CREDIT}</div>
          </>
        ) : <div className="empty" style={{ padding: '12px 0' }}>{ciqualFailed() ? 'The Ciqual table could not be loaded; check the connection and reopen this search.' : 'Nothing in the Ciqual database either. Create it as a new food.'}</div>
      ) : <div className="note" style={{ padding: '10px 0 0' }}>Type two letters or more to search the Ciqual database as well.</div>}
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn ghost" onClick={() => setStep({ s: 'new', name: q.trim() })}>New food</button>
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>
    </Sheet>
  )
}

function AmountStep({ f, title, onBack, onClose, onAdd }: { f: FoodRec; title: string; onBack: () => void; onClose: () => void; onAdd: (g: number) => void }) {
  const [g, setG] = useState(String(f.default_portion_g || 100))
  const v = parseFloat(g.replace(',', '.')) || 0
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current?.select() }, [])
  const ok = () => { if (v > 0) onAdd(v); else ref.current?.focus() }
  return (
    <Sheet title={f.name} onClose={onClose}>
      <div className="row" style={{ padding: '6px 0' }}>
        <span className="row-l">Amount</span>
        <span className="row-r">
          <input ref={ref} type="number" inputMode="decimal" step="1" value={g} aria-label="Amount in grams" onChange={(e) => setG(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') ok() }} />
          <span className="unit">g</span>
        </span>
      </div>
      <div className="note" style={{ padding: '8px 0' }}>
        {fmt(f.kcal_per_100g * v / 100)} kcal   {fmt(f.protein_per_100g * v / 100, 1)} g protein   {fmt(f.carbs_per_100g * v / 100, 1)} g carbs   {fmt(f.fat_per_100g * v / 100, 1)} g fat   {fmt((f.fibre_per_100g || 0) * v / 100, 1)} g fibre   {fmt((f.salt_per_100g || 0) * v / 100, 2)} g salt
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button className="btn" onClick={ok}>Add to {title}</button>
        <button className="btn ghost" onClick={onBack}>Back</button>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------- new / edit food
const FIELDS: [keyof FoodT, string][] = [
  ['kcal_per_100g', 'kcal per 100 g'], ['default_portion_g', 'Usual portion g'], ['protein_per_100g', 'Protein g'],
  ['carbs_per_100g', 'Carbs g (without fibre)'], ['fat_per_100g', 'Fat g'], ['fibre_per_100g', 'Fibre g'], ['salt_per_100g', 'Salt g'], ['caffeine_per_100g', 'Caffeine mg'],
]
export function FoodEdit({ item, initial, onClose, foods, onSaved, saveLabel }: {
  item?: FoodRec; initial?: { name: string }; onClose: () => void; foods: FoodRec[]; onSaved?: (f: FoodRec) => void; saveLabel?: string
}) {
  const w = useFoodWriter()
  const [f, setF] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = { name: item?.name ?? initial?.name ?? '' }
    for (const [k] of FIELDS) o[k] = item ? String(item[k] ?? '') : k === 'default_portion_g' ? '100' : ''
    return o
  })
  const [bev, setBev] = useState(!!item?.is_caffeine_drink)
  const [err, setErr] = useState('')
  const num = (k: string) => { const v = parseFloat(String(f[k]).replace(',', '.')); return isNaN(v) ? null : v }
  const save = async () => {
    const name = f.name.trim(), k = num('kcal_per_100g')
    if (!name) { setErr('Enter a name.'); return }
    if (k == null || k < 0 || k > 900) { setErr('Enter the kcal per 100 g, between 0 and 900.'); return }
    if (foods.some((z) => z.id !== item?.id && z.name.toLowerCase() === name.toLowerCase())) { setErr(`“${name}” already exists.`); return }
    const v: FoodT = {
      name, kcal_per_100g: k, protein_per_100g: num('protein_per_100g') || 0, carbs_per_100g: num('carbs_per_100g') || 0, fat_per_100g: num('fat_per_100g') || 0,
      fibre_per_100g: num('fibre_per_100g') || 0, salt_per_100g: num('salt_per_100g') || 0, caffeine_per_100g: num('caffeine_per_100g') || 0,
      is_caffeine_drink: bev && (num('caffeine_per_100g') || 0) > 0, default_portion_g: (num('default_portion_g') || 0) > 0 ? num('default_portion_g')! : 100,
      is_favourite: item?.is_favourite ?? false, use_count: item?.use_count ?? 0, source: item?.source ?? 'manual', source_ref: item?.source_ref ?? null,
    }
    if (v.protein_per_100g + v.carbs_per_100g + v.fat_per_100g + v.fibre_per_100g > 100.5) { setErr('Protein, carbs, fat and fibre add up to more than 100 g per 100 g.'); return }
    if (item) { await w.updateFood(item.id, v); onSaved?.({ ...v, id: item.id }); onClose() }
    else { const created = await w.addFood(v); onSaved ? onSaved(created) : onClose() }
  }
  return (
    <Sheet title={item ? 'Edit food' : 'New food'} onClose={onClose}>
      {item?.source === 'ciqual' && <div className="note" style={{ padding: '0 0 4px' }}>Pulled from the Ciqual database. Your changes apply to your copy only.</div>}
      <div className="form2">
        <label className="wide">Name<input type="text" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        {FIELDS.map(([k, l]) => (
          <label key={k}>{l}<input type="number" inputMode="decimal" step="0.1" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
        ))}
      </div>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, margin: '4px 0 0' }}>
        <input type="checkbox" checked={bev} onChange={(e) => setBev(e.target.checked)} aria-label="Offer as a caffeine drink" />
        Offer as a caffeine drink in Events (needs caffeine above 0)
      </label>
      <div className="err-line" aria-live="polite">{err}</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <button className="btn" onClick={save}>{saveLabel ?? 'Save'}</button>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  )
}
