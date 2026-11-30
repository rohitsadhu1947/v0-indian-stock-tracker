'use client'

import React, { useState } from 'react'
import EventCalendar from './EventCalendar'
import FinancialsUpload from './FinancialsUpload'
import FinancialsViewer from './FinancialsViewer'
import EarningsAnalyzer from './EarningsAnalyzer'

/**
 * Dates: company dates coming up, plus three small tools that work on
 * company numbers the reader adds: look at them, add them, and a check of
 * a stock before its results.
 */
const SECTIONS = [
  { id: 'calendar', label: 'Dates' },
  { id: 'analyzer', label: 'Check before results' },
  { id: 'view', label: 'Company numbers' },
  { id: 'upload', label: 'Add numbers' },
] as const

export default function DataTab() {
  const [activeSection, setActiveSection] = useState<'calendar' | 'upload' | 'view' | 'analyzer'>('calendar')

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Dates</h1>
        <div className="vt-soft">Company dates coming up: results, dividends, splits.</div>
        <div className="vt-muted vt-small">Info only. Do not trade on this.</div>
      </section>

      <div className="vt-chips" role="group" aria-label="Choose what to see">
        {SECTIONS.map(s => (
          <button key={s.id} className="vt-chip" aria-pressed={activeSection === s.id} onClick={() => setActiveSection(s.id)}>{s.label}</button>
        ))}
      </div>

      {activeSection === 'calendar' && <EventCalendar />}
      {activeSection === 'upload' && <FinancialsUpload />}
      {activeSection === 'view' && <FinancialsViewer />}
      {activeSection === 'analyzer' && <EarningsAnalyzer />}
    </div>
  )
}
