/**
 * Bonuses and splits in the practice account.
 *
 * After a 1:1 bonus the price halves and each share becomes two. The price
 * table is rescaled for that, so the account's share counts and buy prices
 * must be too, or a held stock looks like it lost half its value overnight.
 * Pure functions: the reading and saving are in service.ts.
 */
import type { Holding } from './rebalance'

export interface ShareChange { symbol: string; exDate: string; shareFactor: number }
/** One saved step of the account's history, oldest first when in a list. */
export interface PastEvent { date: string; type: string; holdings: Record<string, unknown> | null; details?: unknown }

/** The date the account's present holding of a stock began. Null when no saved step shows it. */
export function heldSince(symbol: string, events: readonly PastEvent[]): string | null {
  let since: string | null = null
  for (let i = events.length - 1; i >= 0; i--) {
    if (!events[i].holdings || !(symbol in events[i].holdings!)) break
    since = events[i].date
  }
  return since
}

const applied = (events: readonly PastEvent[]) => new Set(
  events.filter(e => e.type === 'adjustment').map(e => { const d = (e.details ?? {}) as Record<string, unknown>; return `${d.symbol}|${d.exDate}` }),
)

/**
 * Share changes still to apply: on a stock the account holds, dated after the
 * holding began (one bought on the day itself was bought at the new price), and not applied before.
 */
export function dueShareChanges(holdings: Record<string, Holding>, events: readonly PastEvent[], changes: readonly ShareChange[]): ShareChange[] {
  const done = applied(events)
  return changes
    .filter(c => c.shareFactor > 0 && c.shareFactor !== 1 && holdings[c.symbol] && !done.has(`${c.symbol}|${c.exDate}`))
    .filter(c => { const since = heldSince(c.symbol, events); return since != null && c.exDate > since })
    .sort((a, b) => a.exDate.localeCompare(b.exDate))
}

/** The holdings after the changes: more shares at a lower buy price, the same money put in. */
export function applyShareChanges(holdings: Record<string, Holding>, due: readonly ShareChange[]): Record<string, Holding> {
  const next: Record<string, Holding> = Object.fromEntries(Object.entries(holdings).map(([s, h]) => [s, { ...h }]))
  for (const c of due) {
    const h = next[c.symbol]
    if (!h) continue
    const qty = Math.round(h.qty / c.shareFactor)
    if (qty <= 0) continue
    next[c.symbol] = { ...h, avgPrice: h.avgPrice * h.qty / qty, qty }
  }
  return next
}
