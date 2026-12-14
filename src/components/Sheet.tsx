import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

/** Bottom sheet with a dimmed backdrop; a tap on the backdrop closes it. */
export function Sheet({ title, onClose, children, className }: { title?: string; onClose: () => void; children: ReactNode; className?: string }) {
  return (
    <div className="scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={`bs ${className ?? ''}`} role="dialog" aria-modal="true" aria-label={title}>
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </div>
  )
}

// ---------- confirmation dialog, usable from anywhere ----------
interface Ask { title: string; detail?: string; label?: string; yes: () => void }
const ConfirmCtx = createContext<(a: Ask) => void>(() => {})

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<Ask | null>(null)
  const open = useCallback((a: Ask) => setAsk(a), [])
  return (
    <ConfirmCtx.Provider value={open}>
      {children}
      {ask && (
        <Sheet title={ask.title} onClose={() => setAsk(null)}>
          {ask.detail && <div className="note" style={{ padding: '0 0 12px' }}>{ask.detail}</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn danger" onClick={() => { const y = ask.yes; setAsk(null); y() }}>{ask.label ?? 'Delete'}</button>
            <button className="btn ghost" onClick={() => setAsk(null)}>Cancel</button>
          </div>
        </Sheet>
      )}
    </ConfirmCtx.Provider>
  )
}
export const useConfirm = () => useContext(ConfirmCtx)

// ---------- toast ----------
let toastTimer: number | undefined
export function toast(msg: string) {
  let t = document.getElementById('toast')
  if (!t) {
    t = document.createElement('div')
    t.id = 'toast'
    t.setAttribute('role', 'status')
    document.body.append(t)
  }
  t.textContent = msg
  t.className = 'show'
  window.clearTimeout(toastTimer)
  // long messages stay long enough to be read
  toastTimer = window.setTimeout(() => { t!.className = '' }, Math.max(3500, msg.length * 70))
}
