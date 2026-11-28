import { useRef, useState, type ReactNode } from 'react'
import { MONTHS, WD, addDays, longDate, parse, today } from '../lib/dates'
import { useDate } from '../state/DateContext'
import { useDatesWithData } from '../data/dayStore'
import { Sheet } from './Sheet'
import { SyncBadge } from './SyncBadge'

/** Horizontal swipe detection; calls onSwipe(+1) for a left swipe (forward), -1 for right. */
function useSwipe(onSwipe: (dir: 1 | -1) => void) {
  const s = useRef<{ x: number; y: number; t: number } | null>(null)
  const swiped = useRef(0)
  return {
    onPointerDown: (e: React.PointerEvent) => { s.current = { x: e.clientX, y: e.clientY, t: Date.now() } },
    onPointerUp: (e: React.PointerEvent) => {
      const st = s.current
      s.current = null
      if (!st) return
      const dx = e.clientX - st.x, dy = e.clientY - st.y
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) && Date.now() - st.t < 1200) {
        swiped.current = Date.now()
        onSwipe(dx < 0 ? 1 : -1)
      }
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (Date.now() - swiped.current < 500) { e.stopPropagation(); e.preventDefault() }
    },
    style: { touchAction: 'pan-y' as const },
  }
}

export function Ruler({ title }: { title?: ReactNode }) {
  const { date, setDate } = useDate()
  const has = useDatesWithData()
  const [cal, setCal] = useState<string | null>(null)
  const swipe = useSwipe((n) => setDate(addDays(date, 7 * n)))

  if (title) {
    return (
      <header className="ruler">
        <div className="ruler-head"><div className="ruler-date">{title}</div><SyncBadge /></div>
      </header>
    )
  }
  return (
    <header className="ruler">
      <div className="ruler-head">
        <button className="ruler-date" aria-label="Open the calendar" onClick={() => setCal(date.slice(0, 7))}>
          {longDate(date)}
          <span aria-hidden="true">▾</span>
        </button>
        <div className="ruler-side">
          {date !== today() && <button className="ruler-today" onClick={() => setDate(today())}>Today</button>}
          <SyncBadge />
        </div>
      </div>
      <div className="ticks" aria-hidden="true" />
      <div className="days" {...swipe}>
        <button className="wkarr" aria-label="Previous week" onClick={() => setDate(addDays(date, -7))}>‹</button>
        {[-3, -2, -1, 0, 1, 2, 3].map((o) => {
          const s = addDays(date, o), x = parse(s)
          const cls = ['dayb', o === 0 && 'sel', has.has(s) && 'has', s === today() && 'tdy'].filter(Boolean).join(' ')
          return (
            <button key={s} className={cls} aria-label={s} onClick={() => setDate(s)}>
              {WD[x.getDay()]}<b>{x.getDate()}</b><i />
            </button>
          )
        })}
        <button className="wkarr" aria-label="Next week" onClick={() => setDate(addDays(date, 7))}>›</button>
      </div>
      {cal && <Calendar month={cal} setMonth={setCal} has={has} onPick={(s) => { setDate(s); setCal(null) }} onClose={() => setCal(null)} />}
    </header>
  )
}

function Calendar({ month, setMonth, has, onPick, onClose }: {
  month: string; setMonth: (m: string) => void; has: Set<string>; onPick: (d: string) => void; onClose: () => void
}) {
  const { date } = useDate()
  const [Y, M] = month.split('-').map(Number)
  const lead = (new Date(Y, M - 1, 1).getDay() + 6) % 7
  const days = new Date(Y, M, 0).getDate()
  const shift = (n: number) => {
    const x = new Date(Y, M - 1 + n, 1)
    setMonth(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`)
  }
  const swipe = useSwipe((n) => shift(n))
  return (
    <Sheet onClose={onClose} className="cal" title="">
      <div className="cal-h">
        <button className="cal-a" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
        <b>{MONTHS[M - 1]} {Y}</b>
        <button className="cal-a" aria-label="Next month" onClick={() => shift(1)}>›</button>
      </div>
      <div className="cal-g" {...swipe}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => <span key={w} className="cal-w">{w}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const s = `${month}-${String(i + 1).padStart(2, '0')}`
          const cls = ['cal-d', s === date && 'sel', s === today() && 'tdy', has.has(s) && 'has'].filter(Boolean).join(' ')
          return <button key={s} className={cls} aria-label={s} onClick={() => onPick(s)}>{i + 1}<i /></button>
        })}
      </div>
      <div className="note" style={{ padding: '8px 0 0', textAlign: 'center' }}>Swipe left or right to change the month. A dot marks days with entries.</div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 10 }}>
        <button className="btn ghost" onClick={() => onPick(today())}>Today</button>
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>
    </Sheet>
  )
}
