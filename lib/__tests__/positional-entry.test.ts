import { describe, expect, it } from 'vitest'
import { entryNow, factorSince } from '../positional/core'

describe('the buy price after a bonus or split', () => {
  const trade = { symbol: 'TECHM', entryDate: '2026-10-19', entryPrice: 1775.51 }
  const bonus = { symbol: 'TECHM', exDate: '2026-11-30', priceFactor: 0.5 }

  it('halves the saved price after a 1:1 bonus', () => {
    const price = entryNow(trade, [bonus])!
    expect(price).toBeCloseTo(887.755, 3)
    // 906.5 today is a small gain, not a 49% loss
    expect((906.5 / price - 1) * 100).toBeCloseTo(2.1, 1)
  })

  it('ignores other companies, and actions on or before the buy date', () => {
    expect(factorSince(trade, [{ ...bonus, symbol: 'ITC' }])).toBe(1)
    expect(factorSince(trade, [{ ...bonus, exDate: '2026-10-19' }])).toBe(1)
    expect(factorSince(trade, [{ ...bonus, exDate: '2026-09-01' }])).toBe(1)
  })

  it('multiplies when there is more than one', () => {
    expect(factorSince(trade, [bonus, { symbol: 'TECHM', exDate: '2026-12-15', priceFactor: 0.2 }])).toBeCloseTo(0.1)
  })

  it('leaves a trade that is not bought yet alone', () => {
    expect(entryNow({ symbol: 'ABC', entryDate: null, entryPrice: null }, [bonus])).toBeNull()
    expect(entryNow(trade, [])).toBe(1775.51)
  })
})
