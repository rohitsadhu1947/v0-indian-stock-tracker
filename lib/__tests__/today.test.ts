import { describe, expect, it } from 'vitest'
import { actionDay, bookSnapshot, headline, ideaGroups, todayActions, topNews } from '../today/core'
import { TESTED_RULES, countByStatus } from '../evidence/rules'
import type { Action } from '../signals/actions'

const action = (over: Partial<Action>): Action => ({
  key: 'k', side: 'BUY', symbol: 'ABC', rule: 'Results buy', paper: false, optional: false, when: '', shares: 1, price: 100, priceNote: '',
  stop: null, stopNote: '', target: '', guide: null, exit: '', why: '', ...over,
})
const monthly = (over: object = {}) => ({
  modeLabel: 'Growth', asOf: '2026-11-30', bookExists: true, kind: 'rebalance', prices: 'last close' as const, blocked: null, exitRank: 60, cautions: {},
  orders: [
    { symbol: 'A', side: 'SELL' as const, qty: 10, price: 100, value: 1000, why: '' },
    { symbol: 'B', side: 'BUY' as const, qty: 5, price: 300, value: 1500, why: '' },
    { symbol: 'C', side: 'BUY' as const, qty: 5, price: 100, value: 500, why: '' },
  ], ...over,
})

describe('todayActions', () => {
  it('counts the plan as one thing and keeps optional items apart', () => {
    const t = todayActions([
      action({ key: 'p1', rule: 'Monthly Plan (Growth)', symbol: 'A', side: 'SELL' }),
      action({ key: 'r1' }),
      action({ key: 'o1', optional: true, side: 'SELL' }),
    ], monthly())
    expect(t.plan).toMatchObject({ buys: 2, sells: 1, buyValue: 2000, sellValue: 1000, modeLabel: 'Growth' })
    expect(t.items.map(a => a.key)).toEqual(['r1'])
    expect(t.optional.map(a => a.key)).toEqual(['o1'])
    expect(t.count).toBe(2)
  })
  it('shows no plan item when the orders are blocked, and says why', () => {
    const t = todayActions([], monthly({ blocked: 'Prices are stale' }))
    expect(t.plan).toBeNull()
    expect(t.planBlocked).toBe('Prices are stale')
    expect(t.count).toBe(0)
  })
  it('handles no plan at all', () => {
    expect(todayActions([], null)).toMatchObject({ plan: null, planBlocked: null, count: 0 })
  })
})

describe('bookSnapshot', () => {
  const book = { startingCapital: 1000, points: [{ date: '2026-11-12', value: 1000 }, { date: '2026-11-20', value: 1200 }, { date: '2026-11-27', value: 1080 }] }
  const index = [{ date: '2026-11-11', value: 99 }, { date: '2026-11-12', value: 100 }, { date: '2026-11-27', value: 105 }, { date: '2026-11-30', value: 150 }]
  it('measures the book against its start, its high and the index over the same dates', () => {
    const s = bookSnapshot(book, index)!
    expect(s.sinceStartPct).toBeCloseTo(8)
    expect(s.againstIndexPct).toBeCloseTo(3)
    expect(s.fromHighPct).toBeCloseTo(-10)
    expect(s.startedOn).toBe('2026-11-12')
  })
  it('uses the live value when given, and is never above its high', () => {
    const s = bookSnapshot(book, index, 1300)!
    expect(s.value).toBe(1300)
    expect(s.fromHighPct).toBe(0)
  })
  it('is null without history and leaves the index out when it has no dates', () => {
    expect(bookSnapshot(null, index)).toBeNull()
    expect(bookSnapshot(book, [])!.againstIndexPct).toBeNull()
  })
})

describe('topNews', () => {
  it('puts held stocks first, then the most traded', () => {
    const f = (symbol: string, held: boolean, rank: number | null) => ({ symbol, held, rank, category: 'c', text: 't', url: '', publishedAt: '2026-11-30T10:00' })
    const news = topNews({ filings: [f('BIG', false, 3), f('MINE', true, 400), f('SMALL', false, 300), f('UNRANKED', false, null)] }, 3)
    expect(news.map(n => n.symbol)).toEqual(['MINE', 'BIG', 'SMALL'])
  })
  it('is empty without a brief', () => { expect(topNews(null)).toEqual([]) })
})

describe('ideaGroups', () => {
  it('lists the next stocks in line, holdings near the exit and busy stocks, and marks what is not tested', () => {
    const groups = ideaGroups({
      ranking: [
        { symbol: 'HELD', rank: 1, selected: true, held: true, momentumPct: 90 },
        { symbol: 'NEXT', rank: 2, selected: false, held: false, momentumPct: 81.4 },
        { symbol: 'PICK', rank: 3, selected: true, held: false, momentumPct: 70 },
      ],
      modeLabel: 'Growth', exitRank: 60,
      holdings: [{ symbol: 'SAFE', rank: 5, keep: true, note: '' }, { symbol: 'EDGE', rank: 50, keep: true, note: '' }, { symbol: 'OUT', rank: 80, keep: false, note: 'Below rank 60' }],
      brief: { heavyVolume: [{ symbol: 'BUSY', sector: '', dayPct: 4.26, weekPct: null, close: 10, volumeRatio: 5.04 }] },
    })
    expect(groups.map(g => g.tested)).toEqual([true, true, false])
    expect(groups[0].ideas).toEqual([{ symbol: 'NEXT', note: 'Rank 2, up 81% in 12 months' }])
    expect(groups[1].ideas.map(i => i.symbol)).toEqual(['OUT', 'EDGE'])
    expect(groups[1].ideas[0].note).toBe('Below rank 60')
    expect(groups[2].ideas[0].note).toBe('+4.3% on 5.0 times its usual volume')
  })
  it('is empty when there is nothing to show', () => { expect(ideaGroups({})).toEqual([]) })
})

describe('headline and actionDay', () => {
  it('words the count', () => {
    expect(headline(0, 'today')).toBe('Nothing to do today')
    expect(headline(1, 'today')).toBe('1 thing to do today')
    expect(headline(4, 'on Mon 30 Nov')).toBe('4 things to do on Mon 30 Nov')
  })
  it('is today until the close on a weekday, then the next weekday', () => {
    expect(actionDay('2026-11-30', 10 * 60)).toEqual({ date: '2026-11-30', isToday: true, marketOpen: true })
    expect(actionDay('2026-11-30', 8 * 60)).toEqual({ date: '2026-11-30', isToday: true, marketOpen: false })
    expect(actionDay('2026-11-30', 16 * 60)).toEqual({ date: '2026-12-01', isToday: false, marketOpen: false })
    expect(actionDay('2026-11-27', 16 * 60).date).toBe('2026-11-30')
    expect(actionDay('2026-11-28', 11 * 60)).toEqual({ date: '2026-11-30', isToday: false, marketOpen: false })
  })
})

describe('tested rules', () => {
  it('has unique ids, a verdict and a source for every rule', () => {
    expect(new Set(TESTED_RULES.map(r => r.id)).size).toBe(TESTED_RULES.length)
    for (const r of TESTED_RULES) {
      expect(r.verdict.length).toBeGreaterThan(20)
      expect(r.source).toMatch(/\.json/)
      expect(r.metrics.length).toBeGreaterThan(0)
    }
  })
  it('counts by status', () => {
    const c = countByStatus()
    expect(c.live + c.paper + c.rejected).toBe(c.all)
    expect(c.live).toBeGreaterThan(0)
  })
})

import { moneySummary, plainStep, plainWords, stepHeadline } from '../today/plain'

describe('plain steps', () => {
  it('writes a buy as a short step', () => {
    const s = plainStep(action({ side: 'BUY', symbol: 'XYZ', shares: 97, price: 1284.5, when: 'Next session, after 3 pm', exit: 'Sell on session 60, about Fri, 26 Feb', why: 'Up 11.2% around results on 4.1 times its usual turnover' }), 'Today')
    expect(s).toMatchObject({ verb: 'Buy', howMany: '97 shares, about ₹1,24,597', when: 'Today, after 3 pm', then: 'Sell around Fri, 26 Feb', why: 'It jumped 11.2% after its results, with 4.1 times the usual trading', realMoney: true })
  })
  it('writes a sell and a practice trade', () => {
    const s = plainStep(action({ side: 'SELL', shares: null, paper: true, when: 'Next session, spread through the day', why: 'Its 60 sessions are up' }), 'Tue, 1 Dec')
    expect(s).toMatchObject({ verb: 'Sell', howMany: 'All your shares', when: 'Tue, 1 Dec, any time', then: '', why: 'You have held it for the planned time', realMoney: false })
  })
  it('keeps a dated sell and words a day trade', () => {
    expect(plainStep(action({ side: 'BUY', exit: 'Sell Thu, 3 Dec, after 3 pm, before the dividend date', why: 'Dividend of Rs 12 a share, 3% of the price' }), 'Today')).toMatchObject({ then: 'Sell on Thu, 3 Dec, after 3 pm', why: 'Dividend of ₹12 a share, 3% of the price' })
    expect(plainStep(action({ side: 'SHORT', when: 'Today, 09:20', exit: 'Buy back at 15:15 the same day' }), 'Today')).toMatchObject({ verb: 'Sell short', when: 'Today, 9:20 am', then: 'Buy back at 3:15 pm the same day' })
  })
  it('swaps the app\'s terms for everyday words', () => {
    expect(plainWords('Held 20 sessions on high turnover in testing')).toBe('Held 20 trading days on high trading in the past')
  })
})

describe('stepHeadline and moneySummary', () => {
  it('counts what is left', () => {
    expect(stepHeadline(0, 0, 'today')).toBe('Nothing to do today')
    expect(stepHeadline(3, 0, 'today')).toBe('3 things to do today')
    expect(stepHeadline(3, 2, 'today')).toBe('1 thing left today')
    expect(stepHeadline(2, 2, 'on Tue, 1 Dec')).toBe('All done for Tue, 1 Dec')
  })
  it('adds up a holdings list', () => {
    const m = moneySummary([{ value: 110, cost: 100, pnl: 10, dayChangePct: 10 }, { value: 90, cost: 100, pnl: -10, dayChangePct: null }])
    expect(m.value).toBe(200)
    expect(m.today).toBeCloseTo(10)
    expect(m.overall).toBe(0)
    expect(m.overallPct).toBeCloseTo(0)
    expect(moneySummary([]).overallPct).toBeNull()
  })
})

import { monthlyWhat, plainCaution, plainText } from '../today/plain'

describe('plain words for the buy and sell list', () => {
  it('renames what the pages no longer say', () => {
    expect(plainText('Fell to rank 72 in the Monthly Plan after 20 sessions')).toBe('Fell to number 72 on the list in the monthly list after 20 trading days')
    expect(plainText('Not due: the paper book had its rebalance')).toBe('Not due: the practice account had its monthly update')
  })
  it('keeps the split and bonus warning short', () => {
    expect(plainCaution({ kind: 'split', exDate: '2026-12-03', phase: 'before', until: '2026-12-31' })).toBe('Share split on 3 Dec. Shares often lag for about a month after one.')
    expect(plainCaution({ kind: 'bonus', exDate: '2026-11-20', phase: 'after', until: '2026-12-18' })).toBe('Bonus shares on 20 Nov. Shares often lag after one, until about 18 Dec.')
  })
  it('words the monthly update', () => {
    expect(monthlyWhat(3, 2)).toBe('Sell 3, buy 2 stocks')
    expect(monthlyWhat(0, 1)).toBe('Buy 1 stock')
    expect(monthlyWhat(1, 0)).toBe('Sell 1 stock')
  })
})
