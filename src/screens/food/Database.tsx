// Food → Food database: the list of own foods.
import { useEffect, useState } from 'react'
import { useUi } from '../../components/ui'
import { toast, useConfirm } from '../../components/Sheet'
import { ciqualCodes, useFoodUsage, useFoodWriter, useFoods, type FoodRec } from '../../data/foodStore'
import { CIQ_CREDIT } from '../../food/config'
import { ciqualCount, ciqualFailed } from '../../food/ciqual'
import { fmt } from '../../lib/dates'
import { FoodEdit, useCiqual } from './AddFood'

// ---------------------------------------------------------------- food database
export function FoodDb({ openId, onOpened, onBack }: { openId?: string | null; onOpened?: () => void; onBack?: () => void } = {}) {
  const foods = useFoods()
  const usage = useFoodUsage(true)
  const w = useFoodWriter()
  const confirm = useConfirm()
  const [q, setQuery] = useUi('dbQ', '')
  const [edit, setEdit] = useState<{ item?: FoodRec; back?: boolean } | null>(null)
  const hits = useCiqual(q)
  useEffect(() => {
    if (!openId) return
    const f = foods.find((x) => x.id === openId)
    if (f) { setEdit({ item: f, back: true }); onOpened?.() }
  }, [openId, foods, onOpened])
  const ql = q.toLowerCase().trim()
  const list = foods.filter((f) => !ql || f.name.toLowerCase().includes(ql)).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
  const have = ciqualCodes(foods)
  return (
    <>
      <div className="note">Every food you can log lives here. Editing a food changes future entries only; what you already logged keeps the values it had on that day.</div>
      <div className="toolbar">
        <input type="search" placeholder="Search your foods and the Ciqual database" value={q} aria-label="Search foods" style={{ flex: 1, minWidth: 0 }} onChange={(e) => setQuery(e.target.value)} />
        <button className="btn" onClick={() => setEdit({})}>+ New food</button>
      </div>
      <div className="sec-h" style={{ paddingTop: 14 }}>Your foods<small>{list.length}{ql ? ` of ${foods.length}` : ''}</small></div>
      <div className="sheet">
        {list.length ? list.slice(0, 200).map((f) => {
          const u = usage.get(f.id), used = !!u && u.n + u.m > 0
          const useTxt = used ? `logged on ${u!.n} day${u!.n === 1 ? '' : 's'}${u!.m ? `, in ${u!.m} template${u!.m === 1 ? '' : 's'}` : ''}` : 'unused'
          return (
            <div key={f.id} className="srow">
              <button aria-label={`Edit ${f.name}`} onClick={() => setEdit({ item: f })}>
                <b>{f.name}{f.source === 'ciqual' ? <span className="med">Ciqual</span> : null}</b>
                <small>{fmt(f.kcal_per_100g)} kcal   P {fmt(f.protein_per_100g, 1)}  C {fmt(f.carbs_per_100g, 1)}  F {fmt(f.fat_per_100g, 1)}  fibre {fmt(f.fibre_per_100g || 0, 1)}  salt {fmt(f.salt_per_100g || 0, 2)} g{(f.caffeine_per_100g || 0) > 0 ? `  caffeine ${fmt(f.caffeine_per_100g)} mg` : ''}   per 100 g</small>
                <small>{useTxt}</small>
              </button>
              <span />
              <button className="xbtn" aria-label={`Delete ${f.name}`}
                onClick={() => confirm({ title: `Delete “${f.name}”?`, detail: used ? `It is ${useTxt}. Those entries keep their values. The food only disappears from the list of choices.` : 'It has never been logged.', yes: () => w.deleteFood(f.id) })}>×</button>
            </div>
          )
        }) : (
          <div className="empty" style={{ paddingTop: 12 }}>
            {ql ? 'None of your foods matches.' : 'Your food list is empty.'}
          </div>
        )}
        {!ql && foods.every((f) => f.is_caffeine_drink) && (
          <div className="empty" style={{ paddingTop: 12 }}>
            {foods.length ? 'Only the caffeine drinks so far. ' : null}<button className="btn ghost" style={{ marginTop: 8 }} onClick={() => w.seedFoods()}>Add starter foods</button>
          </div>
        )}
      </div>
      <div className="sec-h" style={{ paddingTop: 18 }}>Ciqual database<small>{ql.length >= 2 ? `${hits.length}${hits.length === 25 ? '+' : ''} matches` : `${fmt(ciqualCount() || 2603)} generic foods`}</small></div>
      <div className="sheet">
        {ql.length < 2 ? <div className="empty" style={{ paddingTop: 12 }}>Type two letters or more to search it.</div>
          : hits.length ? hits.map((x) => (
            <div key={x.code} className="srow">
              <span><b>{x.n}</b><small>{fmt(x.k)} kcal   P {fmt(x.p, 1)}  C {fmt(x.c, 1)}  F {fmt(x.f, 1)}  fibre {fmt(x.fb, 1)}  salt {fmt(x.sa || 0, 2)} g   per 100 g</small></span>
              <span />
              {have.has(x.code) ? <span className="kind" style={{ marginRight: 8 }}>in your list</span>
                : <button className="mini yes" style={{ marginRight: 6 }} aria-label={`Add ${x.n} to your foods`} onClick={() => { w.importCiqual(x, foods); toast(`${x.n} added to your foods.`) }}>Add</button>}
            </div>
          )) : <div className="empty" style={{ paddingTop: 12 }}>{ciqualFailed() ? 'The Ciqual table could not be loaded; check the connection and reload the page.' : 'No match in the Ciqual database.'}</div>}
        <div className="note" style={{ fontSize: 12 }}>{CIQ_CREDIT}</div>
      </div>
      {edit && <FoodEdit item={edit.item} initial={{ name: q.trim() }} foods={foods} onClose={() => { const b = edit.back; setEdit(null); if (b) onBack?.() }} />}
    </>
  )
}
