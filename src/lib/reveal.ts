/** Scroll to a newly created entry once it is on screen, and flash it briefly.
 *  Entries are found by data-id or data-rid. */
export function reveal(id: string | null | undefined, opts: { block?: ScrollLogicalPosition } = {}) {
  if (!id) return
  const t0 = Date.now()
  const sel = `[data-id="${CSS.escape(id)}"], [data-rid="${CSS.escape(id)}"]`
  const tick = () => {
    const el = document.querySelector<HTMLElement>(sel)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: opts.block ?? 'center' })
      el.classList.add('flash')
      window.setTimeout(() => el.classList.remove('flash'), 1600)
      return
    }
    if (Date.now() - t0 < 3000) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
