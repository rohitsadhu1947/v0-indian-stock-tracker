'use client'

import { useState, useEffect } from 'react'
import { plainWords } from '@/lib/today/plain'
import { Table } from './vt'

interface CorporateEvent {
  id: string
  symbol: string
  companyName: string
  eventType: string
  eventDate: string
  details: any
  impact: string
  source: string
  emoji?: string
  color?: string
}

interface EventData {
  success: boolean
  today: CorporateEvent[]
  thisWeek: CorporateEvent[]
  nextWeek: CorporateEvent[]
  thisMonth: CorporateEvent[]
  upcomingEarnings: CorporateEvent[]
  upcomingDividends: CorporateEvent[]
  upcomingActions: CorporateEvent[]
  todayAlerts: CorporateEvent[]
  stats: {
    totalEvents: number
    earningsThisWeek: number
    dividendsThisMonth: number
  }
  dataSource: string
  cached: boolean
}

export default function EventCalendar() {
  const [data, setData] = useState<EventData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'week' | 'earnings' | 'dividends' | 'actions'>('week')

  const fetchEvents = async () => {
    try {
      setLoading(true)
      setError(null)
      
      const response = await fetch('/api/market/events')
      const result = await response.json()
      
      if (result.success) {
        setData(result)
      } else {
        setError(result.error || 'Could not load the dates. Please try again.')
      }
    } catch (err: any) {
      setError(err.message || 'Could not load the dates. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchEvents()
  }, [])

  /** The kind of event in everyday words. */
  const eventWord = (type: string): string => {
    const words: Record<string, string> = {
      'EARNINGS': 'Results',
      'DIVIDEND': 'Dividend',
      'SPLIT': 'Share split',
      'BONUS': 'Bonus shares',
      'AGM': 'Yearly meeting',
      'EGM': 'Special meeting',
      'RIGHTS': 'Rights issue',
      'BUYBACK': 'Buyback',
      'BOARD_MEETING': 'Board meeting'
    }
    return words[type] || type.replace(/_/g, ' ').toLowerCase()
  }

  const formatDate = (dateStr: string): string => {
    const date = new Date(dateStr)
    const today = new Date()
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000)
    
    if (date.toDateString() === today.toDateString()) return 'Today'
    if (date.toDateString() === tomorrow.toDateString()) return 'Tomorrow'
    
    return date.toLocaleDateString('en-IN', { 
      weekday: 'short', 
      day: 'numeric', 
      month: 'short' 
    })
  }

  if (loading && !data) return <div className="loading">Loading…</div>
  if (error) return <div className="error">{error}</div>
  if (!data) return null

  const renderEventList = (events: CorporateEvent[]) => {
    if (events.length === 0) return <div className="vt-muted">Nothing coming up here.</div>
    return (
      <Table
        head={['Date', 'Company', 'What', 'Detail']}
        keys={events.map(e => e.id)}
        limit={10}
        rows={events.map(event => [
          <span key="d" style={{ fontWeight: formatDate(event.eventDate) === 'Today' ? 700 : undefined }}>{formatDate(event.eventDate)}</span>,
          <span key="c"><b>{event.symbol}</b>{event.companyName && event.companyName !== event.symbol && <div className="vt-muted" style={{ fontSize: 12, whiteSpace: 'normal' }}>{event.companyName}</div>}</span>,
          eventWord(event.eventType),
          <span key="x" className="vt-soft" style={{ display: 'inline-block', minWidth: 160, maxWidth: 360, whiteSpace: 'normal' }}>{event.details?.description ? plainWords(event.details.description) : ''}</span>,
        ])}
      />
    )
  }

  const tabs = [
    { id: 'week', label: 'This week', count: data.thisWeek.length },
    { id: 'earnings', label: 'Results', count: data.upcomingEarnings.length },
    { id: 'dividends', label: 'Dividends', count: data.upcomingDividends.length },
    { id: 'actions', label: 'Splits and bonuses', count: data.upcomingActions.length },
  ]

  return (
    <div className="vt-stack">
      {data.todayAlerts.length > 0 && (
        <div className="vt-note vt-stack" style={{ gap: 4 }}>
          <div style={{ fontWeight: 600 }}>Today</div>
          {data.todayAlerts.map(event => (
            <div key={event.id}><b>{event.symbol}</b> <span className="vt-soft">{event.details?.description ? plainWords(event.details.description) : eventWord(event.eventType)}</span></div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="vt-chips" role="group" aria-label="Choose the kind of date">
          {tabs.map(tab => (
            <button key={tab.id} className="vt-chip" aria-pressed={activeTab === tab.id} onClick={() => setActiveTab(tab.id as any)}>
              {tab.label}<span className="vt-count">{tab.count}</span>
            </button>
          ))}
        </div>
        <button className="vt-btn" onClick={fetchEvents} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
      </div>

      <section className="vt-card vt-stack" style={{ gap: 10 }}>
        {activeTab === 'week' && renderEventList(data.thisWeek)}
        {activeTab === 'earnings' && renderEventList(data.upcomingEarnings)}
        {activeTab === 'dividends' && renderEventList(data.upcomingDividends)}
        {activeTab === 'actions' && renderEventList(data.upcomingActions)}
        {/^Unavailable/i.test(data.dataSource)
          ? <div className="vt-note">We could not get dates from NSE right now. Try Refresh later.</div>
          : <div className="vt-muted vt-small">From {data.dataSource}.</div>}
      </section>
    </div>
  )
}
