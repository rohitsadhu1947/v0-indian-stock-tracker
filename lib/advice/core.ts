import type { StockSpotlight } from '@/lib/market-dashboard'

export type AdviceAction = 'BUY' | 'SELL' | 'SHORT'

export interface AdviceRow {
  adviceDate: string
  source: string
  stock: string
  action: AdviceAction
  quantity: number | null
  price: number
  targetPrice: number | null
}

export interface MonthPicks {
  date: string
  picks: string[]
  prices: Record<string, number>
}

export function heldFromRows(rows: Pick<AdviceRow, 'stock' | 'action' | 'quantity'>[]): Map<string, number> {
  const held = new Map<string, number>()
  for (const r of rows) {
    const qty = (held.get(r.stock) ?? 0) + (r.action === 'BUY' ? 1 : -1) * (r.quantity ?? 0)
    if (qty > 0) held.set(r.stock, qty)
    else held.delete(r.stock)
  }
  return held
}

export function monthlyAdvice(
  source: string,
  months: MonthPicks[],
  startHeld: Map<string, number>,
  budget: number,
): { rows: AdviceRow[]; unpriced: Array<{ date: string; stock: string }> } {
  const held = new Map(startHeld)
  const rows: AdviceRow[] = []
  const unpriced: Array<{ date: string; stock: string }> = []
  for (const m of months) {
    for (const [stock, quantity] of held) {
      if (m.picks.includes(stock)) continue
      const price = m.prices[stock]
      if (!(price > 0)) {
        unpriced.push({ date: m.date, stock })
        continue
      }
      held.delete(stock)
      rows.push({ adviceDate: m.date, source, stock, action: 'SELL', quantity, price, targetPrice: null })
    }
    for (const stock of m.picks) {
      const price = m.prices[stock]
      if (held.has(stock) || !(price > 0)) continue
      const quantity = Math.floor(budget / price)
      if (quantity === 0) continue
      held.set(stock, quantity)
      rows.push({ adviceDate: m.date, source, stock, action: 'BUY', quantity, price, targetPrice: null })
    }
  }
  return { rows, unpriced }
}

const SPOTLIGHT_ACTION: Partial<Record<StockSpotlight['signal'], AdviceAction>> = {
  STRONG_BUY: 'BUY', MOMENTUM_BUY: 'BUY', BUY: 'BUY', SELL: 'SELL', SHORT: 'SHORT',
}

export function marketAdvice(spotlight: Pick<StockSpotlight, 'symbol' | 'signal' | 'current'>[], date: string): AdviceRow[] {
  return spotlight.flatMap(s => {
    const action = SPOTLIGHT_ACTION[s.signal]
    return action && s.current > 0
      ? [{ adviceDate: date, source: 'market', stock: s.symbol, action, quantity: null, price: s.current, targetPrice: null }]
      : []
  })
}

export interface EarningsTradePlan {
  action?: string
  entry?: number
  target1?: number
}

const EARNINGS_ACTION: Record<string, AdviceAction> = { LONG: 'BUY', SHORT: 'SHORT' }

export function earningsAdvice(stock: string, plan: EarningsTradePlan | null | undefined, date: string): AdviceRow[] {
  const action = plan?.action ? EARNINGS_ACTION[plan.action] : undefined
  if (!action || !plan?.entry) return []
  return [{ adviceDate: date, source: 'earnings', stock, action, quantity: null, price: plan.entry, targetPrice: plan.target1 ?? null }]
}
