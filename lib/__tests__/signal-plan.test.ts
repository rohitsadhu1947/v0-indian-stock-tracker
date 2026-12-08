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
