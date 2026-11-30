import { describe, expect, it } from 'vitest'
import { bounceExitDate, bounceSessionsHeld, bounceSignalDate, listingWarning, lockInDate, parseListingDates } from '@/lib/positional/listings'
import { nextActions } from '@/lib/signals/actions'
import { listingGuide } from '@/lib/signals/price-guide'

/** Weekdays from a date, as stand-in sessions. */
const weekdays = (from: string, count: number): string[] => {
  const out: string[] = [], d = new Date(from + 'T00:00:00Z')
  while (out.length < count) { if (d.getUTCDay() % 6 !== 0) out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1) }
  return out
}

describe("NSE's list of shares", () => {
  it('gives each listing date, even when the name holds a comma', () => {
    const dates = parseListingDates([
      'SYMBOL,NAME OF COMPANY, SERIES, DATE OF LISTING, PAID UP VALUE, MARKET LOT, ISIN NUMBER, FACE VALUE',
      '20MICRONS,20 Microns Limited,EQ,06-OCT-2008,5,1,INE144J01027,5',
      'NEWCO,New Co, India Limited,EQ,02-NOV-2026,5,1,INE528L01027,5',
      'BROKEN,No Date Limited,EQ,,5,1,INE000000000,5',
    ].join('\n'))
    expect(dates.get('20MICRONS')).toBe('2008-10-06')
    expect(dates.get('NEWCO')).toBe('2026-11-02')
    expect(dates.has('BROKEN')).toBe(false)
  })
})

describe('lock-in dates', () => {
  it('is the first weekday 30 days or more after listing', () => {
    expect(lockInDate('2026-11-02', 30)).toBe('2026-12-02')   // a Wednesday
    expect(lockInDate('2026-11-05', 30)).toBe('2026-12-07')   // 5 Dec is a Saturday
  })

  it('warns in the 5 sessions before a date and not after it', () => {
    // Listed Mon 2 Nov 2026: the 30-day date is Wed 2 Dec
    expect(listingWarning('2026-11-02', '2026-11-23')).toMatchObject({ days: 30, phase: 'soon' })
    expect(listingWarning('2026-11-02', '2026-11-24')).toMatchObject({ days: 30, phase: 'now', lockDate: '2026-12-02' })
    expect(listingWarning('2026-11-02', '2026-12-01')).toMatchObject({ days: 30, phase: 'now' })
    expect(listingWarning('2026-11-02', '2026-12-02')).toBeNull()
    expect(listingWarning('2026-11-02', '2026-11-10')).toBeNull()
  })

  it('warns again before the 90-day date', () => {
    // 90 days after 2 Nov 2026 is Sun 31 Jan 2027, so Mon 1 Feb
    expect(listingWarning('2026-11-02', '2027-01-27')).toMatchObject({ days: 90, phase: 'now', lockDate: '2027-02-01' })
    expect(listingWarning('2026-11-02', '2027-02-01')).toBeNull()
  })
})

describe('the bounce after the 30-day date', () => {
  const sessions = weekdays('2026-11-02', 60)

  it('signals two sessions after the first session on or past the date, so the buy is the third', () => {
    expect(bounceSignalDate(sessions, '2026-11-02')).toBe('2026-12-04')
    expect(bounceSignalDate(sessions.filter(d => d <= '2026-12-03'), '2026-11-02')).toBeNull()
  })

  it('sells 20 sessions after the buy', () => {
    expect(bounceExitDate(sessions, '2026-12-07')).toBe('2027-01-04')
    expect(bounceSessionsHeld(sessions, '2026-12-07', '2026-12-07')).toBe(0)
    expect(bounceSessionsHeld(sessions, '2026-12-07', '2027-01-01')).toBe(19)
    expect(bounceExitDate(sessions.filter(d => d <= '2027-01-01'), '2026-12-07')).toBeNull()
  })

  it('gives prices from past trades', () => {
    const g = listingGuide(100)!
    expect(g.bad).toBeLessThan(100)
    expect(g.good).toBeGreaterThan(g.typical)
  })
})

describe('new listings in the list of actions', () => {
  const row = { symbol: 'NEWCO', name: 'New Co', status: 'new', signalDate: '2026-12-04', listedOn: '2026-11-02', lockDate: '2026-12-02', signalClose: 200, entryDate: null, entryPrice: null, lastPrice: 200, movePct: null, sessionsHeld: null, sellAbout: '2027-01-04', exitDate: null, exitPrice: null, netPct: null }
  const base = { today: '2026-12-04', dayTrades: [], positional: null, splits: null, monthly: null, perStock: 100000, perDayTrade: 50000 }
  const view = { asOf: '2026-12-04', holdSessions: 20, avoid: [], closed: [], tally: { trades: 0, wins: 0, avgNetPct: 0 } }

  it('lists the paper buy with shares and no stop', () => {
    const [a] = nextActions({ ...base, listings: { ...view, fresh: [row], open: [] } })
    expect(a).toMatchObject({ side: 'BUY', symbol: 'NEWCO', rule: 'New listing buy', paper: true, shares: 500, stop: null })
    expect(a.guide).not.toBeNull()
  })

  it('lists the sell only when the 20 sessions are nearly up', () => {
    const open = { ...row, status: 'open', entryDate: '2026-12-07', entryPrice: 200 }
    expect(nextActions({ ...base, listings: { ...view, fresh: [], open: [{ ...open, sessionsHeld: 10 }] } })).toHaveLength(0)
    expect(nextActions({ ...base, listings: { ...view, fresh: [], open: [{ ...open, sessionsHeld: 19 }] } })[0]).toMatchObject({ side: 'SELL', symbol: 'NEWCO' })
  })
})
