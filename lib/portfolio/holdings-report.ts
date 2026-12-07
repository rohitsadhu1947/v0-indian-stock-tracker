/**
 * Turns the shares held at the broker into the rows the holdings report
 * reads. Pure: no broker or database calls.
 */
import type { BrokerHolding } from '@/lib/broker/types'
import type { PortfolioPosition } from '@/lib/portfolio-analyst'

export function holdingsToPositions(held: readonly BrokerHolding[], now: Date = new Date()): PortfolioPosition[] {
  return held
    .filter(h => h.quantity > 0 && h.averagePrice > 0)
    .map((h, i) => {
      const price = h.lastPrice > 0 ? h.lastPrice : null
      const pnl = price == null ? null : (price - h.averagePrice) * h.quantity
      return {
        id: i + 1,
        symbol: h.symbol,
        exchange: h.exchange || 'NSE',
        entryPrice: h.averagePrice,
        currentPrice: price,
        quantity: h.quantity,
        positionType: 'BUY' as const,
        // Shares held for the long run have no stop or target set
        stopLoss: null,
        target: null,
        pnl,
        pnlPercent: price == null ? null : (price / h.averagePrice - 1) * 100,
        status: 'open',
        // The broker does not say when a holding was bought
        entryTime: now,
        strategy: null,
      }
    })
}
