import { db } from '@/db'
import { adviceLog, dailyBars, monthlySignals, paperDayTrades, positionalTrades } from '@/db/schema'
import { and, asc, eq, gte, inArray, like, ne } from 'drizzle-orm'
import logger from '@/lib/logger'
import { PORTFOLIO_RULES } from '@/lib/portfolio/config'
import { istDate } from '@/lib/portfolio/data'
import { DEFAULT_CAPITAL } from '@/lib/portfolio/service'
import { heldFromRows, monthlyAdvice, type AdviceRow } from './core'

const SIGNAL_LOOKBACK_DAYS = 30

export async function logAdvice(rows: AdviceRow[]): Promise<number> {
  let added = 0
  try {
    for (let i = 0; i < rows.length; i += 1000) {
      const inserted = await db.insert(adviceLog).values(rows.slice(i, i + 1000)).onConflictDoNothing().returning({ id: adviceLog.id })
      added += inserted.length
    }
    return added
  } catch (err: any) {
    logger.error('Saving advice failed', { error: err.message })
    return added
  }
}

export async function recordAdvice(): Promise<number> {
  try {
    const rows = [...await monthlyRows(), ...await signalRows()]
    return await logAdvice(rows)
  } catch (err: any) {
    logger.error('Recording advice failed', { error: err.message })
    return 0
  }
}

async function monthlyRows(): Promise<AdviceRow[]> {
  const [signals, saved] = await Promise.all([
    db.select().from(monthlySignals).orderBy(asc(monthlySignals.signalDate)),
    db.select({ source: adviceLog.source, stock: adviceLog.stock, action: adviceLog.action, quantity: adviceLog.quantity, adviceDate: adviceLog.adviceDate })
      .from(adviceLog).where(like(adviceLog.source, 'monthly_%')).orderBy(asc(adviceLog.adviceDate)),
  ])
  const budget = DEFAULT_CAPITAL / PORTFOLIO_RULES.topN
  const rows: AdviceRow[] = []

  for (const mode of new Set(signals.map(s => s.mode))) {
    const source = `monthly_${mode}`
    const savedRows = saved.filter(r => r.source === source) as Array<Pick<AdviceRow, 'stock' | 'action' | 'quantity'> & { adviceDate: string }>
    const lastSaved = savedRows.length ? String(savedRows[savedRows.length - 1].adviceDate) : ''
    const newSignals = signals.filter(s => s.mode === mode && String(s.signalDate) > lastSaved)
    if (!newSignals.length) continue

    const held = heldFromRows(savedRows)
    const dates = newSignals.map(s => String(s.signalDate))
    const stocks = [...held.keys(), ...newSignals.flatMap(s => s.picks.map(p => p.symbol))]
    const close = await officialCloses(stocks, dates)

    const months = newSignals.map(s => {
      const date = String(s.signalDate)
      const frozen = Object.fromEntries(s.picks.map(p => [p.symbol, p.close]))
      const prices = Object.fromEntries([...new Set(stocks)].map(stock => [stock, frozen[stock] ?? close.get(`${date}|${stock}`) ?? 0]))
      return { date, picks: s.picks.map(p => p.symbol), prices }
    })
    const result = monthlyAdvice(source, months, held, budget)
    for (const u of result.unpriced) logger.warn('No official price to sell', { source, ...u })
    rows.push(...result.rows)
  }
  return rows
}

async function signalRows(): Promise<AdviceRow[]> {
  const since = daysBefore(istDate(), SIGNAL_LOOKBACK_DAYS)
  const [dayTrades, positional] = await Promise.all([
    db.select({ stock: paperDayTrades.symbol, date: paperDayTrades.signalDate }).from(paperDayTrades)
      .where(gte(paperDayTrades.signalDate, since)),
    db.select({ stock: positionalTrades.symbol, date: positionalTrades.signalDate }).from(positionalTrades)
      .where(and(gte(positionalTrades.signalDate, since), ne(positionalTrades.status, 'skipped'))),
  ])
  const all = [
    ...dayTrades.map(t => ({ ...t, source: 'day_trade', action: 'SHORT' as const })),
    ...positional.map(t => ({ ...t, source: 'positional', action: 'BUY' as const })),
  ]
  const close = await officialCloses(all.map(t => t.stock), all.map(t => String(t.date)))
  return all.flatMap(t => {
    const date = String(t.date)
    const price = close.get(`${date}|${t.stock}`)
    return price ? [{ adviceDate: date, source: t.source, stock: t.stock, action: t.action, quantity: null, price, targetPrice: null }] : []
  })
}

async function officialCloses(stocks: string[], dates: string[]): Promise<Map<string, number>> {
  if (!stocks.length || !dates.length) return new Map()
  const rows = await db.select({ stock: dailyBars.symbol, date: dailyBars.date, close: dailyBars.close }).from(dailyBars)
    .where(and(
      inArray(dailyBars.symbol, [...new Set(stocks)]),
      inArray(dailyBars.date, [...new Set(dates)]),
      eq(dailyBars.provisional, false),
    ))
  return new Map(rows.map(r => [`${String(r.date)}|${r.stock}`, r.close]))
}

function daysBefore(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}
