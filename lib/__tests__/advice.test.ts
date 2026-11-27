import { describe, expect, it } from 'vitest'
import { earningsAdvice, heldFromRows, marketAdvice, monthlyAdvice } from '../advice/core'

const BUDGET = 15000
const none = new Map<string, number>()

describe('heldFromRows', () => {
  it('keeps stocks bought and not yet sold, with their quantity', () => {
    const held = heldFromRows([
      { stock: 'A', action: 'BUY', quantity: 3 },
      { stock: 'B', action: 'BUY', quantity: 50 },
      { stock: 'B', action: 'SELL', quantity: 50 },
    ])
    expect([...held]).toEqual([['A', 3]])
  })
})

describe('monthlyAdvice', () => {
  it('buys every pick in the first month, budget over price rounded down', () => {
    const { rows } = monthlyAdvice('monthly_balanced', [{ date: '2026-10-30', picks: ['A', 'B'], prices: { A: 1000, B: 400 } }], none, BUDGET)
    expect(rows).toEqual([
      { adviceDate: '2026-10-30', source: 'monthly_balanced', stock: 'A', action: 'BUY', quantity: 15, price: 1000, targetPrice: null },
      { adviceDate: '2026-10-30', source: 'monthly_balanced', stock: 'B', action: 'BUY', quantity: 37, price: 400, targetPrice: null },
    ])
  })

  it('starts from saved holdings: sells what left with the saved quantity, buys what joined, nothing for the rest', () => {
    const held = new Map([['A', 15], ['B', 37]])
    const { rows } = monthlyAdvice('monthly_growth', [{ date: '2026-11-30', picks: ['A', 'C'], prices: { A: 1100, B: 380, C: 500 } }], held, BUDGET)
    expect(rows.map(r => [r.stock, r.action, r.quantity, r.price])).toEqual([
      ['B', 'SELL', 37, 380],
      ['C', 'BUY', 30, 500],
    ])
  })

  it('does not change the holdings it was given', () => {
    const held = new Map([['B', 37]])
    monthlyAdvice('monthly_growth', [{ date: '2026-11-30', picks: [], prices: { B: 380 } }], held, BUDGET)
    expect([...held]).toEqual([['B', 37]])
  })

  it('keeps a stock with no price to sell, reports it, and sells it in the next month that has a price', () => {
    const held = new Map([['B', 37]])
    const { rows, unpriced } = monthlyAdvice('monthly_growth', [
      { date: '2026-11-30', picks: [], prices: {} },
      { date: '2026-12-31', picks: [], prices: { B: 390 } },
    ], held, BUDGET)
    expect(unpriced).toEqual([{ date: '2026-11-30', stock: 'B' }])
    expect(rows.map(r => [r.adviceDate, r.stock, r.action, r.quantity])).toEqual([['2026-12-31', 'B', 'SELL', 37]])
  })

  it('skips a pick that costs more than the budget or has no price', () => {
    const { rows } = monthlyAdvice('monthly_growth', [{ date: '2026-10-30', picks: ['DEAR', 'NOPRICE', 'A'], prices: { DEAR: 16000, A: 100 } }], none, BUDGET)
    expect(rows.map(r => r.stock)).toEqual(['A'])
  })
})

describe('marketAdvice', () => {
  it('saves buy, sell and short calls and drops WATCH', () => {
    const rows = marketAdvice([
      { symbol: 'A', signal: 'STRONG_BUY', current: 10 },
      { symbol: 'B', signal: 'MOMENTUM_BUY', current: 20 },
      { symbol: 'C', signal: 'SHORT', current: 30 },
      { symbol: 'D', signal: 'WATCH', current: 40 },
    ], '2026-11-27')
    expect(rows.map(r => [r.stock, r.action, r.price, r.source])).toEqual([
      ['A', 'BUY', 10, 'market'],
      ['B', 'BUY', 20, 'market'],
      ['C', 'SHORT', 30, 'market'],
    ])
  })
})

describe('earningsAdvice', () => {
  it('saves a long as BUY with the entry and first target', () => {
    expect(earningsAdvice('INFY', { action: 'LONG', entry: 1885, target1: 1950 }, '2026-11-27')).toEqual([
      { adviceDate: '2026-11-27', source: 'earnings', stock: 'INFY', action: 'BUY', quantity: null, price: 1885, targetPrice: 1950 },
    ])
  })

  it('saves a short as SHORT', () => {
    expect(earningsAdvice('X', { action: 'SHORT', entry: 100, target1: 95 }, '2026-11-27')[0].action).toBe('SHORT')
  })

  it('saves nothing for WAIT or a missing plan', () => {
    expect(earningsAdvice('X', { action: 'WAIT' }, '2026-11-27')).toEqual([])
    expect(earningsAdvice('X', null, '2026-11-27')).toEqual([])
  })
})
