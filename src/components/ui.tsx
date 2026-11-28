import { useEffect, useRef, useState, type ReactNode } from 'react'
import { uiGet, uiSet } from '../data/dayStore'

/** Per-device UI state (view, sort, fold), remembered in browser storage under the given key. */
export function useUi<T>(key: string, init: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => uiGet(key, init))
  return [v, (x: T) => { setV(x); uiSet(key, x) }]
}

export type Sort = { by: 'date' | 'name'; dir: 'asc' | 'desc' }

/** Sort by date or name, ascending or descending. */
export function SortBar({ sort, setSort }: { sort: Sort; setSort: (s: Sort) => void }) {
  return (
    <div className="sortbar">Sort by
      <div className="chips">
        <Chip on={sort.by === 'date'} onClick={() => setSort({ ...sort, by: 'date' })}>Date</Chip>
        <Chip on={sort.by === 'name'} onClick={() => setSort({ ...sort, by: 'name' })}>Name</Chip>
        <button className="chip" aria-label="Sort direction" onClick={() => setSort({ ...sort, dir: sort.dir === 'asc' ? 'desc' : 'asc' })}>{sort.dir === 'asc' ? 'Ascending' : 'Descending'}</button>
      </div>
    </div>
  )
}

/** "Minimise all / Expand all" for a list of foldable blocks whose closed state lives in a per-id map. */
export function FoldAllBtn({ ids, closed, setClosed }: { ids: string[]; closed: Record<string, boolean>; setClosed: (c: Record<string, boolean>) => void }) {
  if (!ids.length) return null
  const anyOpen = ids.some((id) => !closed[id])
  return <button className="btn ghost" onClick={() => setClosed({ ...closed, ...Object.fromEntries(ids.map((id) => [id, anyOpen])) })}>{anyOpen ? 'Minimise all' : 'Expand all'}</button>
}

/** A titled section. With `fold`, the title folds it open and closed; the state is kept per device. */
export function Section({ title, aside, children, fold, summary }: { title: ReactNode; aside?: ReactNode; children: ReactNode; fold?: string; summary?: ReactNode }) {
  const [closed, setClosed] = useState<boolean>(() => (fold ? uiGet<boolean>(`fold.${fold}`, false) === true : false))
  if (!fold) return (
    <section className="sec">
      <div className="sec-h">{title}{aside ? <small>{aside}</small> : null}</div>
      <div className="sheet">{children}</div>
    </section>
  )
  const toggle = () => { const n = !closed; setClosed(n); uiSet(`fold.${fold}`, n) }
  return (
    <section className="sec">
      <button className="sec-h sec-fold" aria-expanded={!closed} onClick={toggle}>
        <span><span className="fold-ic" aria-hidden="true">{closed ? '▸' : '▾'}</span>{title}</span>
        {closed ? (summary != null ? <small className="fold-sum">{summary}</small> : null) : aside ? <small>{aside}</small> : null}
      </button>
      {!closed && <div className="sheet">{children}</div>}
    </section>
  )
}

/** Number field that commits on blur or Enter, and follows remote changes while not being edited. */
export function NumInput({ value, onCommit, step = '0.1', placeholder = '–', label, width, min, max }: {
  value: number | null | undefined
  onCommit: (v: number | null) => void
  step?: string
  placeholder?: string
  label?: string
  width?: number
  min?: string
  max?: string
}) {
  const [text, setText] = useState(value == null ? '' : String(value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(value == null ? '' : String(value))
  }, [value])
  const commit = () => {
    const t = text.trim().replace(',', '.')
    const v = t === '' ? null : parseFloat(t)
    const next = v == null || isNaN(v) ? null : v
    if (next !== (value ?? null)) onCommit(next)
    if (v != null && isNaN(v)) setText(value == null ? '' : String(value))
  }
  return (
    <input
      type="number"
      inputMode="decimal"
      step={step}
      min={min}
      max={max}
      placeholder={placeholder}
      aria-label={label}
      value={text}
      style={width ? { width } : undefined}
      onFocus={() => { focused.current = true }}
      onBlur={() => { focused.current = false; commit() }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
      onChange={(e) => setText(e.target.value)}
    />
  )
}

export function NumRow({ label, unit, value, onCommit, step }: {
  label: ReactNode; unit?: string; value: number | null | undefined; onCommit: (v: number | null) => void; step?: string
}) {
  return (
    <label className="row">
      <span className="row-l">{label}</span>
      <span className="row-r">
        <NumInput value={value} onCommit={onCommit} step={step} label={typeof label === 'string' ? label : undefined} />
        <span className="unit">{unit ?? ''}</span>
      </span>
    </label>
  )
}

/** Text area / text input committing on blur. */
export function TextCommit({ value, onCommit, multiline, label, placeholder }: {
  value: string; onCommit: (v: string) => void; multiline?: boolean; label: string; placeholder?: string
}) {
  const [text, setText] = useState(value)
  const focused = useRef(false)
  useEffect(() => { if (!focused.current) setText(value) }, [value])
  const common = {
    'aria-label': label,
    placeholder,
    value: text,
    onFocus: () => { focused.current = true },
    onBlur: () => { focused.current = false; if (text !== value) onCommit(text) },
    onChange: (e: { target: { value: string } }) => setText(e.target.value),
  }
  return multiline ? <textarea {...common} /> : <input type="text" {...common} />
}

export function Chip({ on, onClick, children, expanded }: {
  on?: boolean; onClick: () => void; children: ReactNode; expanded?: boolean
}) {
  return (
    <button type="button" className={on ? 'chip on' : 'chip'} onClick={onClick}
      aria-pressed={expanded === undefined ? !!on : undefined} aria-expanded={expanded}>
      {children}
    </button>
  )
}
