// Food → Day: the meals of the day shown, and copying a logged day into it.
import { useRef, useState } from 'react'
import { reveal } from '../../lib/reveal'
import { Ruler } from '../../components/Ruler'
import { Band, MacroBand, useEnergy } from '../../components/Band'
import { NumInput } from '../../components/ui'
import { toast, useConfirm } from '../../components/Sheet'
import { useDragSort, type DropTarget } from '../../components/useDrag'
import { useDate } from '../../state/DateContext'
import { useAllFoods, useFoodLog, useFoodWriter, useInsulin, useMealGlucose, useLoggedDays, type LogItem } from '../../data/foodStore'
import { MEALS } from '../../food/config'
import { kcalOf, mealMacro, sumItems } from '../../food/nutrition'
import { fmt, longDate, shortDate } from '../../lib/dates'
import { randomId } from '../../data/uuid'
import { FoodItemSheet, FoodRow } from './parts'
import { FoodSearch } from './AddFood'
import { useInsulinShown, useMealBgShown } from '../../day/visibility'

/** Next to the Day chip: pick a logged day and add its foods to the day shown (meals kept). */
export function CopyDayPick() {
  const { date } = useDate()
  const days = useLoggedDays(true).filter((d) => d.date !== date)
  const cur = useFoodLog(date)
  const w = useFoodWriter()
  const confirm = useConfirm()
  const pickDay = (k: string) => {
    const src = days.find((d) => d.date === k)
    if (!src) return
    confirm({
      title: `Add the foods of ${longDate(k)}?`,
      label: `Add ${src.items.length} food${src.items.length === 1 ? '' : 's'}`,
      detail: `${src.items.length} food${src.items.length === 1 ? '' : 's'}, ${fmt(sumItems(src.items).k)} kcal, each into its original meal.` +
        (cur.length ? ` This day already has ${cur.length} food${cur.length === 1 ? '' : 's'}; they stay, the copied ones are added.` : '') +
        ' Caffeine drinks are copied as food only, without a caffeine event.',
      yes: async () => {
        const ids = await w.addItems(date, src.items.map((i) => ({ ...i, id: randomId(), event_id: null })))
        toast(`${ids.length} food${ids.length === 1 ? '' : 's'} added from ${shortDate(k)}.`)
        if (ids[0]) reveal(ids[0])
      },
    })
  }
  return (
    <select className="copy-day" aria-label="Copy the foods of a logged day into this day" value="" onChange={(e) => { if (e.target.value) pickDay(e.target.value) }}>
      <option value="">Copy from day…</option>
      {days.slice(0, 120).map(({ date: k, items }) => (
        <option key={k} value={k}>{longDate(k)} · {items.length} · {fmt(sumItems(items).k)} kcal</option>
      ))}
    </select>
  )
}

// ---------------------------------------------------------------- day view
export function DayFood({ sw, onEditFood }: { sw: React.ReactNode; onEditFood: (id: string) => void }) {
  const { date } = useDate()
  const log = useFoodLog(date)
  const ins = useInsulin(date)
  const insOn = useInsulinShown()
  const bgOn = useMealBgShown()
  const bgPre = useMealGlucose(date)
  const w = useFoodWriter()
  const confirm = useConfirm()
  const [add, setAdd] = useState<{ meal: string; label: string } | null>(null)
  const [item, setItem] = useState<LogItem | null>(null)
  const scope = useRef<HTMLDivElement>(null)
  const drag = useDragSort(scope, (id, t: DropTarget) => { if (t.meal) w.moveLog(date, id, t.meal, t.beforeId, log) })
  const foods = useAllFoods()
  const { totals: t, supp } = useEnergy(date)

  return (
    <>
      <Ruler />
      <Band date={date} />
      <MacroBand t={t} />
      {supp.n > 0 && (
        <div className="note" style={{ padding: '6px 16px 0' }}>
          incl. supplements: {[supp.sa ? `${fmt(supp.sa, 1)} g salt` : null, supp.k ? `${fmt(supp.k)} kcal` : null, supp.p ? `${fmt(supp.p, 1)} g protein` : null, supp.f ? `${fmt(supp.f, 1)} g fat` : null, supp.c ? `${fmt(supp.c, 1)} g carbs` : null].filter(Boolean).join(', ')}
        </div>
      )}
      {sw}
      <div ref={scope}>
        {MEALS.map(([m, label]) => {
          const items = log.filter((e) => e.meal === m)
          const k = items.reduce((s, e) => s + kcalOf(e), 0)
          return (
            <section key={m} className="sec">
              <div className="sheet">
                <div className="meal-h" data-meal={m}>
                  <span>{label}{items.length ? <small>{fmt(k)} kcal</small> : null}{items.length ? <small className="meal-m">{mealMacro(items)}</small> : null}</span>
                  <button className="plus" aria-label={`${label}: add food`} onClick={() => setAdd({ meal: m, label })}>+</button>
                </div>
                {(bgOn || insOn) && <div className="ins-row">
                  {bgOn && <label><span>BG before</span>
                    <NumInput step="0.1" min="0" label={`Blood glucose before ${label}`} width={72} value={bgPre[m] ?? null} onCommit={(v) => w.setMealGlucose(date, m, v)} />
                    <span className="unit">mmol/L</span></label>}
                  {insOn && <label><span>Insulin</span>
                    <NumInput step="0.5" min="0" label={`Insulin units for ${label}`} width={72} value={ins[m] ?? null} onCommit={(v) => w.setInsulin(date, m, v)} />
                    <span className="unit">U</span></label>}
                </div>}
                {items.length ? items.map((e) => (
                  <FoodRow key={e.id} e={e} drag={drag}
                    onOpen={() => setItem(e)}
                    onDelete={() => confirm({ title: `Delete “${e.label}”?`, detail: `${fmt(e.amount_g)} g, ${fmt(kcalOf(e))} kcal${e.event_id ? '. The matching caffeine entry is removed too.' : ''}`, yes: () => w.deleteLog(e) })} />
                )) : <div className="empty">Nothing logged yet.</div>}
                {drag.target?.meal === m && drag.target.beforeId == null && drag.dragId && <div className="drop-line" />}
              </div>
            </section>
          )
        })}
      </div>
      {add && (
        <FoodSearch title={add.label} foods={foods} onClose={() => setAdd(null)}
          onAddFood={async (f, g) => reveal(await w.addLog(date, add.meal, f, g))}
          onAddTemplate={async (tp) => reveal((await w.addItems(date, tp.items, add.meal))[0])} />
      )}
      {item && <FoodItemSheet e={item} onClose={() => setItem(null)}
        food={foods.find((f) => f.id === item.food_id) ?? null}
        onEditFood={(id) => { setItem(null); onEditFood(id) }}
        onMeal={(m) => w.moveLog(date, item.id, m, null, log)}
        onAmount={(g) => w.updateLog(item, { amount_g: g })}
        onDelete={() => w.deleteLog(item)} />}
    </>
  )
}
