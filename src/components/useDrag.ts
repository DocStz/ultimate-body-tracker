import { useRef, useState, type RefObject } from 'react'

export interface DropTarget { meal: string | null; beforeId: string | null }

/** Drag rows by their grip, within a meal to reorder or across meal headings to move.
 *  Rows need data-id (and data-meal when grouped); headings need class meal-h and data-meal. */
export function useDragSort(scope: RefObject<HTMLElement | null>, onDrop: (id: string, t: DropTarget) => void, rowSel = '.fi[data-id]') {
  const [dragId, setDragId] = useState<string | null>(null)
  const [target, setTarget] = useState<DropTarget | null>(null)
  const tgt = useRef<DropTarget | null>(null)

  const start = (e: React.PointerEvent, id: string) => {
    if (e.button > 0) return
    e.preventDefault()
    setDragId(id)
    tgt.current = null
    const compute = (y: number) => {
      const root = scope.current
      if (!root) return
      const heads = [...root.querySelectorAll<HTMLElement>('.meal-h[data-meal]')]
      let m: string | null = null
      if (heads.length) {
        let h = heads[0]
        for (const x of heads) if (x.getBoundingClientRect().top <= y) h = x
        m = h.dataset.meal ?? null
      }
      const rows = [...root.querySelectorAll<HTMLElement>(rowSel)].filter((r) => r.dataset.id !== id && (m == null || r.dataset.meal === m))
      let before: string | null = null
      for (const r of rows) {
        const b = r.getBoundingClientRect()
        if (y < b.top + b.height / 2) { before = r.dataset.id ?? null; break }
      }
      const t = { meal: m, beforeId: before }
      tgt.current = t
      setTarget(t)
      if (y < 90) window.scrollBy(0, -14)
      else if (y > window.innerHeight - 110) window.scrollBy(0, 14)
    }
    const move = (ev: PointerEvent) => { ev.preventDefault(); compute(ev.clientY) }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      const t = tgt.current
      setDragId(null)
      setTarget(null)
      if (t) onDrop(id, t)
    }
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  return { dragId, target, start }
}
