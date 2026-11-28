// Food tab: the chips and the view they select. The views live in ./food/.
import { useState } from 'react'
import { Ruler } from '../components/Ruler'
import { Chip, useUi } from '../components/ui'
import { useRecipes } from '../data/foodStore'
import { CopyDayPick, DayFood } from './food/DayView'
import { FoodDb } from './food/Database'
import { Templates } from './food/Templates'
import { Recipes } from './food/Recipes'

type View = 'day' | 'meals' | 'days' | 'recipes' | 'db'
const VIEWS: [View, string][] = [['day', 'Day'], ['days', 'Template days'], ['meals', 'Template meals'], ['recipes', 'Recipes'], ['db', 'Food database']]

export function Food() {
  const [view, pick] = useUi<View>('foodView', 'day')
  // a tap on "Edit food" in a log entry opens that food in the database; closing the editor returns to the day
  const [openFood, setOpenFood] = useState<string | null>(null)
  const [openRecipe, setOpenRecipe] = useState<string | null>(null)
  const recipes = useRecipes()
  const editFood = (id: string) => {
    if (recipes.some((r) => r.id === id)) { setOpenRecipe(id); pick('recipes') } else { setOpenFood(id); pick('db') }
    window.scrollTo(0, 0)
  }
  const sw = (
    <div className="toolbar">
      <div className="chips">
        {VIEWS.map(([k, l]) => (
          <span key={k} style={{ display: 'contents' }}>
            <Chip on={view === k} onClick={() => pick(k)}>{l}</Chip>
            {k === 'day' && view === 'day' && <CopyDayPick />}
          </span>
        ))}
      </div>
    </div>
  )
  if (view === 'db') return <><Ruler title="Food database" />{sw}<FoodDb openId={openFood} onOpened={() => setOpenFood(null)} onBack={() => pick('day')} /></>
  if (view === 'recipes') return <><Ruler title="Recipes" />{sw}<Recipes openId={openRecipe} onOpened={() => setOpenRecipe(null)} onBack={() => pick('day')} /></>
  if (view === 'meals' || view === 'days') return <Templates isDay={view === 'days'} sw={sw} onUsed={() => pick('day')} />
  return <DayFood sw={sw} onEditFood={editFood} />
}
