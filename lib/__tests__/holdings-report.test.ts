import { describe, expect, it } from 'vitest'
import { holdingsToPositions } from '../portfolio/holdings-report'

const h = (over: object = {}) => ({ symbol: 'ABC', exchange: 'NSE', quantity: 10, averagePrice: 100, lastPrice: 110, previousClose: 108, ...over })

describe('holdingsToPositions', () => {
  it('maps a holding to a report row with its gain', () => {
    const [p] = holdingsToPositions([h()], new Date('2026-11-30T00:00:00Z'))
    expect(p).toMatchObject({ id: 1, symbol: 'ABC', exchange: 'NSE', entryPrice: 100, currentPrice: 110, quantity: 10, positionType: 'BUY', stopLoss: null, target: null, pnl: 100, status: 'open' })
    expect(p.pnlPercent).toBeCloseTo(10)
  })
  it('leaves out rows with no shares or no buy price', () => {
    expect(holdingsToPositions([h({ quantity: 0 }), h({ averagePrice: 0 }), h({ symbol: 'OK' })]).map(p => p.symbol)).toEqual(['OK'])
  })
  it('keeps a holding with no price, without a gain', () => {
    const [p] = holdingsToPositions([h({ lastPrice: 0, exchange: '' })])
    expect(p).toMatchObject({ currentPrice: null, pnl: null, pnlPercent: null, exchange: 'NSE' })
  })
  it('is empty for no holdings', () => { expect(holdingsToPositions([])).toEqual([]) })
})
