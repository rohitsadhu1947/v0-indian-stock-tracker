"use client"

/**
 * The frame around every page: a slim header with four sections, a row of
 * pages inside the open section, and one line saying what the page is for.
 */
import React, { useEffect, useRef, useState } from 'react'
import { useUIStore, type ActiveTab } from '@/lib/stores/ui-store'

interface Page { id: ActiveTab; label: string; hint: string }
interface Section { id: string; label: string; pages: Page[] }

export const SECTIONS: Section[] = [
  { id: 'today', label: 'Today', pages: [
    { id: 'today', label: 'Today', hint: '' },
  ] },
  { id: 'book', label: 'My stocks', pages: [
    { id: 'plan', label: 'Monthly list', hint: '' },
    { id: 'signals', label: 'Buy and sell list', hint: '' },
    { id: 'portfolio', label: 'Holdings report', hint: '' },
  ] },
  { id: 'evidence', label: 'Does it work?', pages: [
    { id: 'evidence', label: 'What we tested', hint: '' },
    { id: 'fowatch', label: 'Day-trade practice', hint: '' },
    { id: 'papertrades', label: 'Old practice trades', hint: 'Trades from a tool we removed. They stay here until they close.' },
  ] },
  { id: 'lookup', label: 'Look up', pages: [
    { id: 'stockcheck', label: 'Check a stock', hint: '' },
    { id: 'brief', label: 'Morning news', hint: '' },
    { id: 'market', label: 'Market', hint: '' },
    { id: 'screen', label: 'Find stocks', hint: '' },
    { id: 'fundamentals', label: 'Company numbers', hint: '' },
    { id: 'research', label: 'Analyst reports', hint: 'Reports you have saved.' },
    { id: 'data', label: 'Dates', hint: 'Results dates, dividends and other company events.' },
  ] },
]

const sectionOf = (tab: ActiveTab): Section | undefined => SECTIONS.find(s => s.pages.some(p => p.id === tab))

export default function AppShell(props: {
  userId: string
  isAdmin: boolean
  brokerExpired: boolean
  error: string | null
  onLogout: () => void
  children: React.ReactNode
}) {
  const activeTab = useUIStore(s => s.activeTab)
  const setActiveTab = useUIStore(s => s.setActiveTab)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const section = sectionOf(activeTab)
  const page = section?.pages.find(p => p.id === activeTab)

  useEffect(() => {
    if (!menuOpen) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [menuOpen])

  const go = (tab: ActiveTab) => { setActiveTab(tab); setMenuOpen(false); window.scrollTo({ top: 0 }) }

  return (
    <div>
      <header className="vt-header">
        <div className="vt-header-row">
          <div className="vt-brand">Vibe Trades</div>
          <nav aria-label="Main" className="vt-nav">
            {SECTIONS.map(s => (
              <button key={s.id} aria-current={section?.id === s.id ? 'page' : undefined} onClick={() => go(s.pages[0].id)}>{s.label}</button>
            ))}
          </nav>
          <div ref={menuRef} style={{ position: 'relative' }}>
            <button className="vt-avatar" aria-label="Account and settings" aria-expanded={menuOpen} onClick={() => setMenuOpen(o => !o)}>
              {props.userId.slice(0, 2).toUpperCase() || 'ME'}
            </button>
            {menuOpen && (
              <div className="vt-menu" role="menu">
                <div className="vt-menu-note">Signed in as {props.userId}</div>
                <button role="menuitem" onClick={() => go('settings')}>Settings</button>
                {props.isAdmin && <button role="menuitem" onClick={() => go('admin')}>Admin and Zerodha</button>}
                <button role="menuitem" onClick={props.onLogout}>Sign out</button>
              </div>
            )}
          </div>
        </div>
      </header>

      {section && section.pages.length > 1 && (
        <div className="vt-subnav-row">
          <nav aria-label={section.label} className="vt-subnav">
            {section.pages.map(p => (
              <button key={p.id} aria-current={p.id === activeTab ? 'page' : undefined} onClick={() => go(p.id)}>{p.label}</button>
            ))}
          </nav>
        </div>
      )}

      {props.error && (
        <div className="vt-banner"><div><span><strong>Something went wrong.</strong> {props.error}</span></div></div>
      )}
      {props.brokerExpired && (
        <div className="vt-banner">
          <div>
            <span>
              <strong>Zerodha is not connected today.</strong>{' '}
              <span className="vt-soft">Prices are from the last close, not right now.</span>
            </span>
            {props.isAdmin && <button onClick={() => go('admin')}>Reconnect</button>}
          </div>
        </div>
      )}

      <main className="vt-main">
        {page?.hint && <p className="vt-muted" style={{ marginBottom: 16 }}>{page.hint}</p>}
        {props.children}
      </main>
    </div>
  )
}
