// Food → Template days and Template meals.
import { useRef, useState } from 'react'
import { reveal } from '../../lib/reveal'
import { Ruler } from '../../components/Ruler'
import { FoldAllBtn, SortBar, useUi, type Sort } from '../../components/ui'
import { Sheet, toast, useConfirm } from '../../components/Sheet'
import { useDragSort } from '../../components/useDrag'
import { useDate } from '../../state/DateContext'
import { useAllFoods, useFoodWriter, useLoggedDays, useTemplates, type Template } from '../../data/foodStore'
import { MEALS } from '../../food/config'
import { macroLine, mealMacro, snapshot, sumItems, type FoodItem } from '../../food/nutrition'
import { MON, fmt, longDate, parse, shortDate, today } from '../../lib/dates'
import { randomId } from '../../data/uuid'
import { FoodItemSheet, FoodRow } from './parts'
import { FoodSearch } from './AddFood'

// ---------------------------------------------------------------- templates
export function Templates({ isDay, sw, onUsed }: { isDay: boolean; sw: React.ReactNode; onUsed: () => void }) {
  const { date } = useDate()
  const list = useTemplates(isDay ? 'day' : 'meal')
  const w = useFoodWriter()
  const [sort, setS] = useUi<Sort>('tplSort', { by: 'date', dir: 'desc' })
  const [closed, setC] = useUi<Record<string, boolean>>('tplClosed', {})
  const [pick, setPick] = useState(false)
  const m = sort.dir === 'asc' ? 1 : -1
  const rows = list.slice().sort((a, b) => m * (sort.by === 'name' ? a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.created - b.created : a.created - b.created))
  return (
    <>
      <Ruler title={isDay ? 'Template days' : 'Template meals'} />
      {sw}
      <div className="note">
        {isDay ? <>“Use” adds a template to <b style={{ color: 'var(--ink)' }}>{shortDate(date)}</b>, the day selected in the Day view. It is added to what is already logged.</>
          : 'Build meals here. They appear at the top of the list whenever you tap + to add food.'}
      </div>
      {rows.length > 1 && <SortBar sort={sort} setSort={setS} />}
      {rows.map((t) => (
        <div key={t.id} data-rid={t.id}>
          <TemplateBlock t={t} isDay={isDay} closed={!!closed[t.id]} toggle={() => setC({ ...closed, [t.id]: !closed[t.id] })}
            onUse={() => { w.addItems(date, t.items); toast(`${t.name} added to ${shortDate(date)}.`); onUsed(); window.scrollTo(0, 0) }}
            onDuplicate={async () => reveal(await w.createTemplate(isDay ? 'day' : 'meal', `${t.name} (copy)`, t.items.map((i) => ({ ...i, id: randomId() }))))} />
        </div>
      ))}
      <div className="toolbar">
        <button className="btn" onClick={async () => reveal(await w.createTemplate(isDay ? 'day' : 'meal', isDay ? 'New day' : 'New meal'))}>{isDay ? '+ New template day' : '+ New template meal'}</button>
        {isDay && <button className="btn ghost" onClick={() => setPick(true)}>Save a logged day as a template</button>}
        <FoldAllBtn ids={list.map((t) => t.id)} closed={closed} setClosed={setC} />
      </div>
      {pick && <SavePick onClose={() => setPick(false)} />}
    </>
  )
}

function TemplateBlock({ t, isDay, closed, toggle, onUse, onDuplicate }: { t: Template; isDay: boolean; closed: boolean; toggle: () => void; onUse: () => void; onDuplicate: () => void }) {
  const w = useFoodWriter()
  const confirm = useConfirm()
  const foods = useAllFoods()
  const [add, setAdd] = useState<{ meal?: string; label: string } | null>(null)
  const [item, setItem] = useState<FoodItem | null>(null)
  const scope = useRef<HTMLDivElement>(null)
  const saveItems = (items: FoodItem[]) => w.saveTemplate({ ...t, items })
  const drag = useDragSort(scope, (id, tg) => {
    const it = t.items.find((x) => x.id === id)
    if (!it) return
    const rest = t.items.filter((x) => x.id !== id)
    const moved = { ...it, meal: isDay ? tg.meal : it.meal }
    let i = tg.beforeId ? rest.findIndex((x) => x.id === tg.beforeId) : -1
    if (i < 0) {
      const lastOfMeal = isDay ? rest.map((x, k) => (x.meal === tg.meal ? k : -1)).filter((k) => k >= 0).pop() : undefined
      i = lastOfMeal != null ? lastOfMeal + 1 : rest.length
    }
    rest.splice(i, 0, moved)
    saveItems(rest)
  })
  const head = (
    <div className="sess-h">
      <button className="xbtn tog" aria-label={closed ? 'Expand' : 'Minimise'} aria-expanded={!closed} onClick={toggle}>{closed ? '▸' : '▾'}</button>
      {closed ? (
        <button className="sess-t" onClick={toggle}><b>{t.name}</b><small>{t.items.length ? macroLine(sumItems(t.items)) : 'empty'}</small></button>
      ) : (
        <input type="text" defaultValue={t.name} aria-label="Name" onBlur={(e) => e.target.value !== t.name && w.saveTemplate({ ...t, name: e.target.value })} />
      )}
      {isDay && t.items.length > 0 && <button className="btn use" aria-label={`Add ${t.name}`} onClick={onUse}>Use</button>}
      <button className="xbtn dup" aria-label={`Duplicate ${t.name}`} title="Duplicate" onClick={onDuplicate}>⧉</button>
      {!closed && <button className="xbtn" aria-label="Delete template" onClick={() => confirm({ title: isDay ? 'Delete this template day?' : 'Delete this template meal?', detail: t.name, yes: () => w.deleteTemplate(t.id) })}>×</button>}
    </div>
  )
  const row = (e: FoodItem) => (
    <FoodRow key={e.id} e={e} drag={drag} onOpen={isDay ? () => setItem(e) : undefined}
      gramsEdit={(g) => saveItems(t.items.map((x) => (x.id === e.id ? { ...x, amount_g: g } : x)))}
      onDelete={() => confirm({ title: `Remove “${e.label}” from this template?`, detail: `${fmt(e.amount_g)} g`, label: 'Remove', yes: () => saveItems(t.items.filter((x) => x.id !== e.id)) })} />
  )
  return (
    <section className="sec" style={{ marginTop: 8 }}>
      <div className="sheet" ref={scope}>
        {head}
        {!closed && (
          <>
            {isDay ? MEALS.map(([m, label]) => {
              const it = t.items.filter((e) => e.meal === m)
              return (
                <div key={m}>
                  <div className="meal-h" data-meal={m} style={{ borderTop: '1px solid var(--line)' }}>
                    <span>{label}{it.length ? <small>{fmt(sumItems(it).k)} kcal</small> : null}{it.length ? <small className="meal-m">{mealMacro(it)}</small> : null}</span>
                    <button className="plus" aria-label={`${label}: add food`} onClick={() => setAdd({ meal: m, label: `${t.name}, ${label}` })}>+</button>
                  </div>
                  {it.map(row)}
                  {drag.target?.meal === m && drag.target.beforeId == null && drag.dragId && <div className="drop-line" />}
                </div>
              )
            }) : (
              <>
                {t.items.map(row)}
                {drag.target && drag.target.beforeId == null && drag.dragId && <div className="drop-line" />}
                <div className="block" style={{ borderTop: '1px solid var(--line)' }}><button className="btn ghost" onClick={() => setAdd({ label: t.name })}>+ Add food</button></div>
              </>
            )}
            <div className="note" style={{ borderTop: '1px solid var(--line)' }}>{t.items.length ? macroLine(sumItems(t.items)) : 'Nothing in here yet.'}</div>
          </>
        )}
      </div>
      {add && (
        <FoodSearch title={add.label} foods={foods} excludeTpl={t.id} onClose={() => setAdd(null)}
          onAddFood={(f, g) => { saveItems([...t.items, snapshot(randomId(), f, g, add.meal ?? null)]); w.updateFood(f.id, { use_count: (f.use_count || 0) + 1, default_portion_g: g }) }}
          onAddTemplate={(tp) => saveItems([...t.items, ...tp.items.map((i) => ({ ...i, id: randomId(), meal: add.meal ?? i.meal ?? null }))])} />
      )}
      {item && <FoodItemSheet tpl e={item} onClose={() => setItem(null)}
        onMeal={(m) => saveItems([...t.items.filter((x) => x.id !== item.id), { ...item, meal: m }])}
        onAmount={(g) => saveItems(t.items.map((x) => (x.id === item.id ? { ...x, amount_g: g } : x)))}
        onDelete={() => saveItems(t.items.filter((x) => x.id !== item.id))} />}
    </section>
  )
}

function SavePick({ onClose }: { onClose: () => void }) {
  const days = useLoggedDays(true)
  const w = useFoodWriter()
  return (
    <Sheet title="Save which day as a template?" onClose={onClose}>
      {days.slice(0, 60).map(({ date: k, items }) => {
        const x = parse(k)
        return (
          <button key={k} className="res" onClick={() => {
            w.createTemplate('day', `Day of ${x.getDate()} ${MON[x.getMonth()]} ${x.getFullYear()}`, items.map((i) => ({ ...i, id: randomId(), event_id: null })))
            onClose()
          }}>
            <span>{longDate(k)}{k === today() ? '   today' : ''}</span>
            <small>{items.length} food{items.length === 1 ? '' : 's'}   {fmt(sumItems(items).k)} kcal</small>
          </button>
        )
      })}
      {!days.length && <div className="empty">No logged days yet.</div>}
      <div style={{ marginTop: 12 }}><button className="btn ghost" onClick={onClose}>Close</button></div>
    </Sheet>
  )
}
