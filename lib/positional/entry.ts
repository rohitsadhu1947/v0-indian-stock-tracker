/**
 * A trade's buy price as it stands today.
 *
 * The buy price is saved on the day of the trade. When the company later
 * gives bonus shares or splits its shares, the price table is rescaled but
 * the saved price is not, so a stock that halved on paper looks like a 50%
 * loss. The same rescaling is applied to the saved price here.
 */
import { db } from '@/db'
import { corporateActions } from '@/db/schema'
import { and, gt, inArray } from 'drizzle-orm'
import type { Bought, PriceChange } from './core'

export { entryNow, factorSince, type Bought, type PriceChange } from './core'

/** Bonuses, splits and the like already applied to the price table since the earliest buy. Empty when they cannot be read. */
export async function priceChanges(trades: readonly Bought[]): Promise<PriceChange[]> {
  const bought = trades.filter(t => t.entryDate && t.entryPrice != null)
  if (!bought.length) return []
  try {
    const earliest = bought.map(t => t.entryDate!).sort()[0]
    const rows = await db.select({ symbol: corporateActions.symbol, exDate: corporateActions.exDate, priceFactor: corporateActions.priceFactor }).from(corporateActions)
      .where(and(inArray(corporateActions.symbol, [...new Set(bought.map(t => t.symbol))]), inArray(corporateActions.status, ['confirmed', 'inferred']), gt(corporateActions.exDate, earliest)))
    return rows.map(r => ({ symbol: r.symbol, exDate: String(r.exDate), priceFactor: r.priceFactor }))
  } catch {
    return []
  }
}
