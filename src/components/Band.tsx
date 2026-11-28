import { useDay, useProfile } from '../data/dayStore'
import { useFoodLog, useRecentWeights } from '../data/foodStore'
import { suppNut, useIntakes } from '../data/suppStore'
import { useSprints } from '../data/planStore'
import { fmt, today } from '../lib/dates'
import { sumItems, type Totals } from '../food/nutrition'
import { ageOn } from '../day/calc'
import { bmrOf, planOf } from '../engine/energy'
import type { Sprint } from '../engine/types'

export function useEnergy(date: string) {
  const log = useFoodLog(date)
  const x = useDay(date)
  const profile = useProfile()
  const weights = useRecentWeights(date)
  const food = sumItems(log)
  const supp = suppNut(useIntakes(date))
  const t: Totals = { ...food, k: food.k + supp.k, p: food.p + supp.p, c: food.c + supp.c, f: food.f + supp.f, sa: food.sa + supp.sa }
  const plan = planOf(useSprints() as Sprint[], date)
  const w = weights[0]?.w ?? plan.startWeight
  const pal = typeof x.dayLog.activity_factor === 'number' ? (x.dayLog.activity_factor as number) : plan.pal
  const bmr = bmrOf(w, profile.height_cm, ageOn(profile), profile.sex === 'male')
  const out = bmr * pal
  const tomorrow = t.k > 0 ? w + (t.k - out) / (plan.kcalPerKg || 7700) : null
  const dv = x.values.kcal_device?.value_number
  const device = typeof dv === 'number' ? dv : null
  return { totals: t, supp, pal: plan.pal, intake: t.k, out, balance: t.k - out, tomorrow, ownWeight: typeof x.dayLog.weight_kg === 'number', device, bmr }
}

/** Intake, expenditure, balance and the weight expected tomorrow morning. */
export function Band({ date }: { date: string }) {
  const e = useEnergy(date)
  return (
    <div className="band">
      <div><span>Intake</span><b>{fmt(e.intake)}</b></div>
      <div><span>Expenditure</span><b>{fmt(e.out)}</b>{e.device != null && <small className="band-dev" title="Calories burned according to Health Connect (information only)">{date === today() ? 'device so far' : 'device'} {fmt(e.device)}</small>}</div>
      <div><span>Balance</span><b className={e.intake > 0 ? (e.balance < 0 ? 'neg' : 'pos') : ''}>{e.intake > 0 ? (e.balance > 0 ? '+' : '') + fmt(e.balance) : '–'}</b></div>
      <div title={`Weight expected tomorrow morning: ${e.ownWeight ? "today's weight" : 'the last logged weight'} plus balance divided by kcal per kg`}>
        <span>Tomorrow</span><b>{e.tomorrow != null ? fmt(e.tomorrow, 2) : '–'}</b>
      </div>
    </div>
  )
}

export function MacroBand({ t }: { t: Totals }) {
  const kc = [t.p * 4, t.c * 4, t.f * 9], sum = kc[0] + kc[1] + kc[2], pc = kc.map((v) => (sum ? v / sum * 100 : 0))
  const col = ['var(--blue)', 'var(--red)', 'var(--ink)']
  return (
    <div>
      <div className="macro">
        {([['Protein', t.p], ['Carbs', t.c], ['Fat', t.f]] as [string, number][]).map(([l, g], i) => (
          <div key={l}><span><i style={{ background: col[i] }} />{l}</span><b>{fmt(g)} g</b><small>{sum ? `${fmt(pc[i])} %   ${fmt(kc[i])} kcal` : '–'}</small></div>
        ))}
        <div><span>Fibre</span><b>{fmt(t.fb, 1)} g</b><small>{t.k ? `${fmt(t.fb / t.k * 1000, 1)} g per 1,000 kcal` : '–'}</small></div>
        <div><span>Salt</span><b>{fmt(t.sa, 1)} g</b><small>{fmt(t.sa * 0.4, 1)} g sodium</small></div>
      </div>
      {sum > 0 && (
        <div className="split" role="img" aria-label={`Share of calories: protein ${fmt(pc[0])} %, carbs ${fmt(pc[1])} %, fat ${fmt(pc[2])} %`}>
          {pc.map((v, i) => <i key={i} style={{ width: `${v}%`, background: col[i] }} />)}
        </div>
      )}
    </div>
  )
}
