/**
 * Sell prices and get-out prices for the three practice signals: split buys,
 * dividend buys and new-listing buys.
 *
 *   npm run research:event-exits
 *
 * Each rule sells on a fixed day. This asks whether selling sooner at a
 * price above the buy (a sell price) or below it (a get-out price) would
 * have done better. Every past trade is replayed day by day with each pair.
 * A price counts as reached when the day's high or low touches it, and the
 * trade then ends at that price. If both are touched on one day, the
 * get-out price is taken first, the worse case. A day that opens beyond a
 * price ends the trade at the open.
 *
 * Returns are a trade's gain before costs, the same basis as
 * research/results/price-guide.json, so the rows can be compared with it.
 */
import { mkdirSync, writeFileSync } from 'fs'
import { DatabaseSync } from 'node:sqlite'
import { lastAtOrBefore } from '@/lib/research/dates'
import { loadMarketCached } from '@/lib/research/load'
import type { StockSeries } from '@/lib/research/market'
import { parseCorporateAction } from '@/lib/market-data/corporate-actions'

const START = 20110131
const round1 = (x: number) => Math.round(x * 10) / 10
const market = loadMarketCached()
const sessionIndex = new Map<number, number>()
market.sessions.forEach((d, i) => sessionIndex.set(d, i))
const rankOf = new Map<number, Map<string, number>>()
for (const d of market.universeDates) rankOf.set(d, new Map(market.universe.get(d)!.map((s, i) => [s, i + 1])))
const rank = (symbol: string, date: number): number => {
  const i = lastAtOrBefore(market.universeDates, date)
  return i < 0 ? Infinity : rankOf.get(market.universeDates[i])!.get(symbol) ?? Infinity
}

interface Trade { s: StockSeries; e: number; x: number }
/** A trade bought at the close of index `e` and due to sell at the close of `x`. Null when the stock missed sessions. */
function tradeOf(s: StockSeries, e: number, x: number): Trade | null {
  if (e < 1 || x >= s.dates.length || x <= e || !(s.close[e] > 0)) return null
  if (sessionIndex.get(s.dates[x])! - sessionIndex.get(s.dates[e])! !== x - e) return null
  return { s, e, x }
}

type End = 'target' | 'stop' | 'day'
/** One trade with a sell price `target` and a get-out price `stop`, as fractions of the buy price. Null means none. */
function replay(t: Trade, target: number | null, stop: number | null): { ret: number; end: End; sessions: number } {
  const buy = t.s.close[t.e]
  const up = target == null ? Infinity : buy * (1 + target), down = stop == null ? -Infinity : buy * (1 - stop)
  for (let j = t.e + 1; j <= t.x; j++) {
    const open = t.s.open[j], high = t.s.high[j], low = t.s.low[j]
    if (open > 0 && open <= down) return { ret: open / buy - 1, end: 'stop', sessions: j - t.e }
    if (open > 0 && open >= up) return { ret: open / buy - 1, end: 'target', sessions: j - t.e }
    if (low > 0 && low <= down) return { ret: -stop!, end: 'stop', sessions: j - t.e }
    if (high >= up) return { ret: target!, end: 'target', sessions: j - t.e }
  }
  return { ret: t.s.close[t.x] / buy - 1, end: 'day', sessions: t.x - t.e }
}

interface Row { targetPct: number | null; stopPct: number | null; trades: number; avgPct: number; wonPct: number; reachedSellPct: number; reachedGetOutPct: number; soldOnDayPct: number; worstPct: number; avgSessions: number; recentAvgPct: number; recentTrades: number }
function grid(trades: Trade[], targets: Array<number | null>, stops: Array<number | null>): Row[] {
  const rows: Row[] = []
  for (const target of targets) for (const stop of stops) {
    const runs = trades.map(t => ({ ...replay(t, target, stop), date: t.s.dates[t.e] }))
    const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
    const share = (end: End) => round1(runs.filter(r => r.end === end).length / runs.length * 100)
    const recent = runs.filter(r => r.date >= 20230101)
    rows.push({
      targetPct: target == null ? null : round1(target * 100), stopPct: stop == null ? null : round1(stop * 100), trades: runs.length,
      avgPct: Math.round(mean(runs.map(r => r.ret)) * 10000) / 100, wonPct: round1(runs.filter(r => r.ret > 0).length / runs.length * 100),
      reachedSellPct: share('target'), reachedGetOutPct: share('stop'), soldOnDayPct: share('day'),
      worstPct: round1(Math.min(...runs.map(r => r.ret)) * 100), avgSessions: round1(mean(runs.map(r => r.sessions))),
      recentAvgPct: Math.round(mean(recent.map(r => r.ret)) * 10000) / 100, recentTrades: recent.length,
    })
  }
  return rows
}
function show(title: string, rows: Row[]) {
  console.log(`\n${title}`)
  console.log('  sell at  get out   trades   avg    won   reached sell  reached get-out  sold on day   worst  days   avg since 2023')
  for (const r of rows) console.log(`  ${String(r.targetPct ?? 'none').padStart(6)}  ${String(r.stopPct ?? 'none').padStart(7)}  ${String(r.trades).padStart(7)}  ${String(r.avgPct).padStart(5)}%  ${String(r.wonPct).padStart(4)}%  ${String(r.reachedSellPct).padStart(10)}%  ${String(r.reachedGetOutPct).padStart(13)}%  ${String(r.soldOnDayPct).padStart(10)}%  ${String(r.worstPct).padStart(6)}%  ${String(r.avgSessions).padStart(4)}  ${String(r.recentAvgPct).padStart(6)}% (${r.recentTrades})`)
}

// ---- Split buys and dividend buys: bought at the close after the date is listed, due to sell at the last close before it ----
const store = new DatabaseSync('data/market.db', { readOnly: true })
const rawClose = store.prepare('select close from raw_bars where symbol = ? and date = ?')
const splits = new Map<string, number>(), dividends = new Map<string, { firstSeen: number; amount: number }>()
for (const a of store.prepare('select symbol, ex_date, purpose, first_seen from corporate_actions_raw where ex_date >= ?').all(START) as Array<{ symbol: string; ex_date: number; purpose: string; first_seen: number }>) {
  const parsed = parseCorporateAction(a.purpose), key = `${a.symbol}|${a.ex_date}`
  if (parsed.split && parsed.split.to < parsed.split.from) splits.set(key, Math.min(a.first_seen, splits.get(key) ?? Infinity))
  else if (parsed.dividend?.amount && !parsed.split && !parsed.bonus && !parsed.rights && !parsed.restructure) {
    const old = dividends.get(key)
    dividends.set(key, { firstSeen: Math.min(a.first_seen, old?.firstSeen ?? Infinity), amount: (old?.amount ?? 0) + parsed.dividend.amount })
  }
}
const runUp = (key: string, firstSeen: number, minYield?: { amount: number }): Trade | null => {
  const [symbol, ex] = key.split('|'), s = market.stocks.get(symbol)
  if (!s) return null
  const x = lastAtOrBefore(s.dates, Number(ex) - 1), seenAt = lastAtOrBefore(s.dates, firstSeen)
  if (x < 30 || seenAt < 0 || x - seenAt < 3 || rank(symbol, s.dates[seenAt]) > 750) return null
  if (minYield) { const raw = (rawClose.get(symbol, s.dates[seenAt]) as { close: number } | undefined)?.close; if (!raw || minYield.amount / raw < 0.02) return null }
  return tradeOf(s, seenAt + 1, x)
}
const splitTrades = [...splits].map(([k, seen]) => runUp(k, seen)).filter((t): t is Trade => t != null)
const dividendTrades = [...dividends].map(([k, d]) => runUp(k, d.firstSeen, { amount: d.amount })).filter((t): t is Trade => t != null)

// ---- New listings: bought 3 sessions after the 30-day date, due to sell 20 sessions later ----
const afterDay = (s: StockSeries, days: number): number => {
  const first = new Date(`${String(s.dates[0]).slice(0, 4)}-${String(s.dates[0]).slice(4, 6)}-${String(s.dates[0]).slice(6, 8)}T00:00:00Z`)
  first.setUTCDate(first.getUTCDate() + days)
  const target = Number(first.toISOString().slice(0, 10).replaceAll('-', ''))
  for (let i = 0; i < s.dates.length; i++) if (s.dates[i] >= target) return i
  return -1
}
const listingTrades = [...market.stocks.values()]
  .filter(s => s.dates[0] >= 20110401 && s.dates.length > 30 && s.turnover[0] >= 20e7)
  .map(s => { const i = afterDay(s, 30); return i < 6 ? null : tradeOf(s, i + 3, i + 23) })
  .filter((t): t is Trade => t != null)

const SHORT_TARGETS = [null, 0.02, 0.03, 0.05, 0.08], SHORT_STOPS = [null, 0.03, 0.05, 0.08]
const LISTING_TARGETS = [null, 0.05, 0.08, 0.12, 0.2], LISTING_STOPS = [null, 0.05, 0.08, 0.12]
const out = {
  note: 'Each past trade replayed with a sell price above the buy and a get-out price below it. Gain a trade before costs. A price is reached when the day\'s high or low touches it; when both are touched on one day the get-out price is taken.',
  from: START, to: market.sessions[market.sessions.length - 1],
  splitBuy: grid(splitTrades, SHORT_TARGETS, SHORT_STOPS),
  dividendBuy: grid(dividendTrades, SHORT_TARGETS, SHORT_STOPS),
  listingBuy: grid(listingTrades, LISTING_TARGETS, LISTING_STOPS),
}
show(`Split buys (${splitTrades.length})`, out.splitBuy)
show(`Dividend buys (${dividendTrades.length})`, out.dividendBuy)
show(`New-listing buys (${listingTrades.length})`, out.listingBuy)
mkdirSync('research/results', { recursive: true })
writeFileSync('research/results/event-exits.json', JSON.stringify(out, null, 2))
console.log('\nSaved research/results/event-exits.json')
