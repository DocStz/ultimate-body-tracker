import { useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Sheet } from './Sheet'

const TABS: [string, string][] = [['/', 'Day'], ['/food', 'Food'], ['/events', 'Events'], ['/sport', 'Sport'], ['/supps', 'Supps'], ['/diet', 'Diet']]
const MORE: [string, string, string][] = [
  ['/analysis', 'Analysis', 'Charts and correlations across everything you track'],
  ['/blood', 'Blood', 'Bloodwork results, markers and templates'],
  ['/overview', 'Overview', 'All your days as a table, for the PC: columns, filters, views, CSV'],
  ['/settings', 'Settings', 'Account, encryption, sync, export, backup import'],
]

export function AppShell() {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const [more, setMore] = useState(false)
  const go = (p: string) => { if (p !== pathname) { nav(p); window.scrollTo(0, 0) } }
  const moreHit = MORE.find(([p]) => p === pathname)
  return (
    <>
      <main id="app" className={pathname === '/overview' ? 'wide' : undefined}>
        <Outlet />
        <div className="note" style={{ textAlign: 'center', paddingTop: 20 }}>Ultimate Body Tracker</div>
      </main>
      <nav>
        <div>
          {TABS.map(([p, l]) => <button key={p} className={pathname === p ? 'on' : ''} onClick={() => go(p)}>{l}</button>)}
          <button className={moreHit ? 'on' : ''} aria-label="More: Analysis, Blood, Overview and Settings" aria-haspopup="dialog" onClick={() => setMore(true)}>
            {moreHit ? moreHit[1] : '⋯ More'}
          </button>
        </div>
      </nav>
      {more && (
        <Sheet title="More" onClose={() => setMore(false)}>
          {MORE.map(([p, l, d]) => (
            <button key={p} className="res" onClick={() => { setMore(false); go(p) }}>
              <span><b style={{ display: 'block', fontWeight: 600 }}>{l}</b><small style={{ display: 'block' }}>{d}</small></span>
            </button>
          ))}
          <div style={{ marginTop: 12 }}><button className="btn ghost" onClick={() => setMore(false)}>Close</button></div>
        </Sheet>
      )}
    </>
  )
}
