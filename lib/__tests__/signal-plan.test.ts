import { describe, expect, it } from 'vitest'
import { RESULTS_PLAN, signalPrices, signalState, strengthWords } from '@/lib/signals/signal-plan'

describe('signal plan', () => {
  it('reads its counts from the tested row', () => {
    expect(RESULTS_PLAN.reachedOf100).toBe(55)
    expect(RESULTS_PLAN.fellOf100).toBe(29)
    expect(RESULTS_PLAN.reachedOf100 + RESULTS_PLAN.fellOf100 + RESULTS_PLAN.timedOutOf100).toBe(100)
    expect(RESULTS_PLAN.yearlyPct).toBe(16.5)
    expect(RESULTS_PLAN.heldYearlyPct).toBe(30.2)
  })
  it('sets the sell price 15% up and the get-out price 15% down', () => {
    expect(signalPrices(500)).toEqual({ target: 575, stop: 425 })
    expect(signalPrices(null)).toBeNull()
    expect(signalPrices(0)).toBeNull()
  })
  it('says where the price is now', () => {
    expect(signalState(500, 575)).toBe('at sell price')
    expect(signalState(500, 600)).toBe('at sell price')
    expect(signalState(500, 425)).toBe('at get-out price')
    expect(signalState(500, 520)).toBe('running')
    expect(signalState(500, null)).toBe('running')
  })
  it('puts strength in plain words', () => {
    expect(strengthWords(0.92)).toContain('better than 92 of 100')
    expect(strengthWords(0.5)).toContain('ahead of 50 of 100')
    expect(strengthWords(null)).toBe('')
  })
})

import { plainStep } from '@/lib/today/plain'
import type { Action } from '@/lib/signals/actions'

describe('a results buy on the dashboard', () => {
  const buy: Action = {
    key: 'k', side: 'BUY', symbol: 'ABC', rule: 'Results buy', paper: false, optional: false, when: 'Next session, after 3 pm', shares: 10, price: 500, priceNote: '',
    stop: 425, stopNote: '', target: '', sellAt: 575, guide: null, exit: 'Sell on session 60, about Tue, 9 Feb', why: 'Up 9% around results on 3 times its usual turnover',
  }
  it('says the sell price, the get-out price and the last day', () => {
    expect(plainStep(buy, 'Tue, 8 Dec').then).toBe('Sell at ₹575, or get out at ₹425. If neither comes, sell around Tue, 9 Feb')
  })
  it('keeps the old wording for a buy with no sell price', () => {
    expect(plainStep({ ...buy, sellAt: null }, 'Tue, 8 Dec').then).toBe('Sell around Tue, 9 Feb')
  })
})

import { DIVIDEND_PLAN, LISTING_PLAN, SPLIT_PLAN, eventPrices } from '@/lib/signals/signal-plan'

describe('practice signal plans', () => {
  it('read a tested pair and keep the plain rule beside it', () => {
    for (const plan of [SPLIT_PLAN, DIVIDEND_PLAN, LISTING_PLAN]) {
      expect(plan.reachedOf100 + plan.fellOf100 + plan.soldOnDayOf100).toBe(100)
      // No pair beat selling on the sell day, and each cut the worst loss
      expect(plan.avgPct).toBeLessThan(plan.plainAvgPct)
      expect(plan.worstPct).toBeGreaterThan(plan.plainWorstPct)
    }
    expect(LISTING_PLAN.targetPct).toBe(20)
    expect(LISTING_PLAN.stopPct).toBe(12)
  })
  it('turn a buy price into the two prices', () => {
    expect(eventPrices(500, LISTING_PLAN)).toEqual({ target: 600, stop: 440 })
    expect(eventPrices(null, SPLIT_PLAN)).toBeNull()
  })
})
