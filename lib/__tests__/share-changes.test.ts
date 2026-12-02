import { describe, expect, it } from 'vitest'
import { applyShareChanges, dueShareChanges, heldSince } from '../portfolio/share-changes'

const h = (qty: number, avgPrice: number) => ({ qty, avgPrice })
const bonus = { symbol: 'TECHM', exDate: '2026-11-30', shareFactor: 0.5 }

describe('bonuses and splits in the practice account', () => {
  const events = [
    { date: '2026-11-12', type: 'rebalance', holdings: { TECHM: h(10, 1800), ITC: h(50, 300) } },
    { date: '2026-11-13', type: 'snapshot', holdings: { TECHM: h(10, 1800), ITC: h(50, 300) } },
  ]
  const holdings = { TECHM: h(10, 1800), ITC: h(50, 300) }

  it('doubles the shares and halves the buy price after a 1:1 bonus', () => {
    const due = dueShareChanges(holdings, events, [bonus])
    expect(due).toEqual([bonus])
    const next = applyShareChanges(holdings, due)
    expect(next.TECHM).toEqual({ qty: 20, avgPrice: 900 })
    expect(next.ITC).toEqual(holdings.ITC)
    expect(holdings.TECHM.qty).toBe(10)
  })

  it('does not apply the same change twice', () => {
    const after = [...events, { date: '2026-11-30', type: 'adjustment', holdings: { TECHM: h(20, 900) }, details: { symbol: 'TECHM', exDate: '2026-11-30' } }]
    expect(dueShareChanges({ TECHM: h(20, 900) }, after, [bonus])).toEqual([])
  })

  it('skips a stock bought on or after the day of the change, and stocks not held', () => {
    const late = [{ date: '2026-11-30', type: 'trade', holdings: { TECHM: h(10, 900) } }]
    expect(dueShareChanges({ TECHM: h(10, 900) }, late, [bonus])).toEqual([])
    expect(dueShareChanges({ ITC: h(50, 300) }, events, [bonus])).toEqual([])
    expect(dueShareChanges(holdings, events, [{ ...bonus, shareFactor: 1 }])).toEqual([])
  })

  it('dates a holding from when it was last bought back', () => {
    const history = [
      { date: '2026-10-01', type: 'rebalance', holdings: { TECHM: h(10, 1700) } },
      { date: '2026-11-02', type: 'rebalance', holdings: { ITC: h(50, 300) } },
      { date: '2026-12-01', type: 'rebalance', holdings: { TECHM: h(20, 900) } },
    ]
    expect(heldSince('TECHM', history)).toBe('2026-12-01')
    expect(heldSince('SBIN', history)).toBeNull()
    expect(dueShareChanges({ TECHM: h(20, 900) }, history, [bonus])).toEqual([])
  })

  it('handles a 1:5 split', () => {
    const next = applyShareChanges({ ABC: h(7, 1000) }, [{ symbol: 'ABC', exDate: '2026-12-10', shareFactor: 0.2 }])
    expect(next.ABC.qty).toBe(35)
    expect(next.ABC.avgPrice).toBeCloseTo(200)
  })
})
