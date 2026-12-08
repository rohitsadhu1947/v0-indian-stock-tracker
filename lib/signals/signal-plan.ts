/**
 * The plan shown on a results buy: a price to sell at, a price to get out
 * at, and a last day. Pure functions.
 *
 * The percentages are not guesses. They are one tested row of
 * research/results/stops-targets.json (sell 15% up, get out 15% down, else
 * sell on session 60), and the counts beside them come from the same row.
 * The same file shows that holding every trade to session 60 with no sell
 * price made more a year with much deeper falls, and the page says so.
 */
import tested from '@/research/results/stops-targets.json'

interface TestedRow { key: string; cagrPct: number; maxDrawdownPct: number; trades: number; hitTargetPct: number; stoppedPct: number }
const rows = tested.rows as unknown as TestedRow[]
const rowFor = (key: string) => rows.find(r => r.key === key)!
const used = rowFor('stop 15, target 15')
const held = rowFor('stop none, target none')

export const RESULTS_PLAN = {
  targetPct: 15,
  stopPct: 15,
  /** Of 100 past trades: how many reached the sell price, fell to the get-out price, or were sold on the last day. */
  reachedOf100: Math.round(used.hitTargetPct),
  fellOf100: Math.round(used.stoppedPct),
  timedOutOf100: 100 - Math.round(used.hitTargetPct) - Math.round(used.stoppedPct),
  trades: used.trades,
  yearlyPct: used.cagrPct,
  biggestDropPct: Math.abs(used.maxDrawdownPct),
  /** The same signals held to the last day with no sell or get-out price. */
  heldYearlyPct: held.cagrPct,
  heldBiggestDropPct: Math.abs(held.maxDrawdownPct),
} as const

const round2 = (x: number) => Math.round(x * 100) / 100

export interface SignalPrices { target: number; stop: number }

/** The sell price and the get-out price for a buy price. Null without a price. */
export function signalPrices(buyPrice: number | null | undefined): SignalPrices | null {
  if (!buyPrice || !(buyPrice > 0)) return null
  return { target: round2(buyPrice * (1 + RESULTS_PLAN.targetPct / 100)), stop: round2(buyPrice * (1 - RESULTS_PLAN.stopPct / 100)) }
}

export type SignalState = 'at sell price' | 'at get-out price' | 'running'

/** Where the price is now against the plan. It looks at the latest price only, not at every day since. */
export function signalState(buyPrice: number | null | undefined, now: number | null | undefined): SignalState {
  const prices = signalPrices(buyPrice)
  if (!prices || now == null) return 'running'
  return now >= prices.target ? 'at sell price' : now <= prices.stop ? 'at get-out price' : 'running'
}

/** A stock's 12-month strength in plain words. Empty when it is not known. */
export function strengthWords(rank: number | null | undefined): string {
  if (rank == null) return ''
  const ahead = Math.round(rank * 100)
  return ahead >= 80 ? `Over 12 months it has done better than ${ahead} of 100 big stocks` : ahead >= 40 ? `Over 12 months it is ahead of ${ahead} of 100 big stocks` : `Over 12 months it has been weaker than most big stocks`
}
