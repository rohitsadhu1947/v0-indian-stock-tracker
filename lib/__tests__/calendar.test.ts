import { describe, expect, it } from 'vitest'
import { actionEvent, meetingEvent, meetingNames, upcomingEvents } from '../calendar/core'

const now = new Date('2026-11-30T00:00:00Z')

describe('actionEvent', () => {
  it('reads a split, a bonus, a rights issue and a dividend', () => {
    expect(actionEvent({ symbol: 'A', exDate: '2026-12-10', purpose: 'FVSPLT FRM RS 10 TO RS 2' }, 'A Ltd', now)).toMatchObject({ eventType: 'SPLIT', companyName: 'A Ltd', eventDate: '2026-12-10', details: { ratio: '₹10 to ₹2 face value', description: 'Each share becomes 5' } })
    expect(actionEvent({ symbol: 'B', exDate: '2026-12-01', purpose: 'BONUS 1:1' }, undefined, now)).toMatchObject({ eventType: 'BONUS', companyName: 'B', details: { ratio: '1:1' } })
    expect(actionEvent({ symbol: 'C', exDate: '2026-12-01', purpose: 'RIGHTS 1:4 @ PREMIUM RS 90' }, undefined, now)).toMatchObject({ eventType: 'RIGHTS', details: { ratio: '1:4' } })
    expect(actionEvent({ symbol: 'D', exDate: '2026-12-01', purpose: 'DIV - RE 0.75 PER SH' }, undefined, now)).toMatchObject({ eventType: 'DIVIDEND', details: { dividendAmount: 0.75, description: '₹0.75 a share' } })
  })
  it('skips rows that are not about shares', () => {
    expect(actionEvent({ symbol: 'N', exDate: '2026-12-01', purpose: 'INTEREST PAYMENT' }, undefined, now)).toBeNull()
  })
})

describe('meetingEvent', () => {
  it('marks a results meeting', () => {
    expect(meetingEvent({ symbol: 'A', date: '2026-12-03', results: true }, undefined, now)).toMatchObject({ eventType: 'EARNINGS', impact: 'HIGH' })
    expect(meetingEvent({ symbol: 'A', date: '2026-12-03', results: false }, undefined, now)).toMatchObject({ eventType: 'BOARD_MEETING' })
  })
})

describe('upcomingEvents', () => {
  it('keeps dates from today to the limit, once each, earliest first', () => {
    const events = upcomingEvents({
      today: '2026-11-30', daysAhead: 30, now,
      actions: [
        { symbol: 'OLD', exDate: '2026-11-27', purpose: 'BONUS 1:1' },
        { symbol: 'B', exDate: '2026-12-10', purpose: 'BONUS 1:1' },
        { symbol: 'B', exDate: '2026-12-10', purpose: 'BONUS 1:1' },
        { symbol: 'FAR', exDate: '2027-03-01', purpose: 'BONUS 1:1' },
        { symbol: 'A', exDate: '2026-11-30', purpose: 'DIV - RS 2 PER SH' },
      ],
      meetings: [
        { symbol: 'M', date: '2026-12-03', results: false },
        { symbol: 'M', date: '2026-12-03', results: true },
        { symbol: 'Z', date: '2026-12-03', results: true },
        { symbol: 'Z', date: '2026-12-03', results: false },
      ],
      names: new Map([['A', 'Alpha Ltd']]),
    })
    expect(events.map(e => `${e.eventDate} ${e.symbol} ${e.eventType}`)).toEqual([
      '2026-11-30 A DIVIDEND', '2026-12-03 M EARNINGS', '2026-12-03 Z EARNINGS', '2026-12-10 B BONUS',
    ])
    expect(events[0].companyName).toBe('Alpha Ltd')
  })
  it('is empty with nothing to show', () => {
    expect(upcomingEvents({ actions: [], meetings: [], today: '2026-11-30' })).toEqual([])
  })
})

describe('meetingNames', () => {
  it('reads company names and skips the heading', () => {
    const names = meetingNames('COMPANY NAME    SYMBOL     : BM DATE    : BM PURPOSE\nJ.K.Shah Commerce Education Limited JKSHAH : 03-DEC-2026 : Financial Results\nnot a row')
    expect([...names]).toEqual([['JKSHAH', 'J.K.Shah Commerce Education Limited']])
  })
})
