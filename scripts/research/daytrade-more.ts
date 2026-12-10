/**
 * More day-trade ideas, at the cost of trading futures, and on the indexes.
 *
 *   npm run research:daytrade-more
 *
 * Three parts:
 *  1. Stocks. The 22 earlier rules and 10 new ones on 5-minute prices, only on
 *     days the stock had futures, charged what a futures round trip costs.
 *     Share prices stand in for futures prices; within a day the two move together.
 *  2. NIFTY on 5-minute index prices, charged what index futures cost.
 *  3. NIFTY and BANKNIFTY futures on daily prices: the day session, the night
 *     between two sessions, and gaps at the open.
 *
 * An idea passes only if it made money after the cautious cost in all three
 * periods, on at least 300 trades, with a t-statistic of 3 or more.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { DatabaseSync } from 'node:sqlite'
import { futuresCharges, minuteOf, type MinuteBar } from '@/lib/research/day-trade'
import { daysBetween, yearsBetween } from '@/lib/research/dates'
import { carryOut, gap, INTRADAY_RULES, openingRange, previousRange, vwapTrend, type Plan, type Session } from '@/lib/research/intraday-rules'
import { meanAndT } from '@/lib/research/swing'

const DIR = 'data/intraday'
const STOCK_COSTS = { tight: futuresCharges() + 0.0005, cautious: futuresCharges() + 0.001 }
const INDEX_COSTS = { tight: futuresCharges() + 0.0001, cautious: futuresCharges() + 0.0003 }
const PERIODS = [['2015-2019', 20150101, 20191231], ['2020-2022', 20200101, 20221231], ['2023-2026', 20230101, 99999999]] as const
const CLOSE_OUT = minuteOf('15:15')
const pct = (x: number) => Math.round(x * 10000) / 100
const round2 = (x: number) => Math.round(x * 100) / 100
const safe = (symbol: string) => symbol.replace(/[^A-Za-z0-9_-]/g, '-')
const indexAt = (bars: MinuteBar[], minute: number) => bars.findIndex(b => b[0] >= minute)

interface Row { date: number; ret: number }
type Costs = { tight: number; cautious: number }
interface Ctx extends Session {
  /** NIFTY's bars for the same session and its previous close. */
  nifty?: MinuteBar[]
  niftyPrevClose?: number
  /** The previous session had the smallest high-to-low range of the last seven. */
  narrow: boolean
}
interface Rule { key: string; label: string; basis: string; plan: (s: Ctx) => Plan | null }

/** NIFTY's change from its previous close to the open of the bar at this minute. */
function niftyMove(s: Ctx, minute: number): number | null {
  if (!s.nifty || !s.niftyPrevClose) return null
  const bar = s.nifty.find(b => b[0] >= minute)
  return bar ? bar[1] / s.niftyPrevClose - 1 : null
}
const withMarket = (plan: (s: Session) => Plan | null, want: 'up' | 'down', minPct: number) => (s: Ctx): Plan | null => {
  const p = plan(s)
  if (!p) return null
  const move = niftyMove(s, s.bars[p.entryIndex][0])
  if (move == null) return null
  return (want === 'up' ? move >= minPct / 100 : move <= -minPct / 100) ? p : null
}
/** The same plan with a sell price at twice the distance to its stop. */
const withTarget = (plan: (s: Session) => Plan | null) => (s: Ctx): Plan | null => {
  const p = plan(s)
  if (!p || p.stop == null) return null
  const entry = s.bars[p.entryIndex][1]
  return { ...p, target: entry + 2 * (entry - p.stop) }
}

const NEW_STOCK_RULES: Rule[] = [
  { key: 'orb30-short-weak-market', label: 'Opening range short, NIFTY down', basis: 'First break of the 09:15 to 09:45 range is downward, and NIFTY is below its previous close at that time.', plan: withMarket(openingRange(30, 'short'), 'down', 0) },
  { key: 'orb30-long-strong-market', label: 'Opening range buy, NIFTY up', basis: 'First break is upward, and NIFTY is above its previous close at that time.', plan: withMarket(openingRange(30, 'long'), 'up', 0) },
  { key: 'vwap-short-weak-market', label: 'Below VWAP at 10:00, NIFTY down 0.2%: short', basis: 'Price 0.5% below VWAP and below the open at 10:00, with NIFTY down 0.2% or more. Stop at VWAP.', plan: withMarket(vwapTrend('short'), 'down', 0.2) },
  { key: 'vwap-long-strong-market', label: 'Above VWAP at 10:00, NIFTY up 0.2%: buy', basis: 'Price 0.5% above VWAP and above the open at 10:00, with NIFTY up 0.2% or more. Stop at VWAP.', plan: withMarket(vwapTrend('long'), 'up', 0.2) },
  { key: 'orb30-narrow', label: 'Opening range after a quiet day', basis: 'The 30-minute opening range rule, only after the quietest day of the last seven.', plan: s => (s.narrow ? openingRange(30, 'either')(s) : null) },
  { key: 'orb30-target', label: 'Opening range with a sell price', basis: 'The 30-minute opening range rule, leaving at a gain twice the size of the stop.', plan: withTarget(openingRange(30, 'either')) },
  { key: 'gap-down-3-buy', label: 'Gap down 3%: buy', basis: 'Opens 3% or more below the previous close. Buy at 09:20, sell at 15:15.', plan: gap('down', 'long', 3) },
  { key: 'gap-up-3-short', label: 'Gap up 3%: sell short', basis: 'Opens 3% or more above the previous close. Sell short at 09:20, buy back at 15:15.', plan: gap('up', 'short', 3) },
  { key: 'short-any', label: 'Any stock, any day: short 09:20 to 15:15', basis: 'Every stock and session sold short, for comparison.', plan: () => ({ side: 'short', entryIndex: 1, exit: CLOSE_OUT }) },
]
const OVERNIGHT = { key: 'overnight', label: 'Buy 15:20, sell 09:20 next day', basis: 'Bought near the close and sold just after the next open.' }

const index = (key: string, label: string, basis: string, plan: (s: Ctx) => Plan | null): Rule => ({ key, label, basis, plan })
/** A gap measured at 09:20, once the index price has caught up with its stocks. Traded from 09:25. */
const indexGap = (direction: 'up' | 'down', side: 'long' | 'short') => (s: Ctx): Plan | null => {
  if (s.bars.length < 4) return null
  const move = s.bars[1][1] / s.prevClose - 1
  return (direction === 'up' ? move >= 0.004 : move <= -0.004) ? { side, entryIndex: 2, exit: CLOSE_OUT } : null
}
const morning = (follow: 'up' | 'down') => (s: Ctx): Plan | null => {
  const i = indexAt(s.bars, minuteOf('10:00'))
  if (i < 3 || s.bars[i][0] > minuteOf('10:10')) return null
  const move = s.bars[i][1] / s.prevClose - 1
  return (follow === 'up' ? move >= 0.004 : move <= -0.004) ? { side: follow === 'up' ? 'long' : 'short', entryIndex: i, exit: CLOSE_OUT } : null
}
const lastHalfHour = (follow: 'up' | 'down') => (s: Ctx): Plan | null => {
  const early = indexAt(s.bars, minuteOf('09:45')), late = indexAt(s.bars, minuteOf('15:00'))
  if (early < 1 || late < 0 || s.bars[late][0] > minuteOf('15:05')) return null
  const move = s.bars[early][1] / s.prevClose - 1
  return (follow === 'up' ? move >= 0.003 : move <= -0.003) ? { side: follow === 'up' ? 'long' : 'short', entryIndex: late, exit: minuteOf('15:25') } : null
}
const INDEX_RULES: Rule[] = [
  index('orb15', 'Opening range, 15 minutes', 'First 5-minute close outside the 09:15 to 09:30 range, traded that way. Stop at the far side.', openingRange(15, 'either')),
  index('orb30', 'Opening range, 30 minutes', 'The same with the 09:15 to 09:45 range.', openingRange(30, 'either')),
  index('orb30-long', 'Opening range, 30 minutes, buys only', 'Only when the first break is upward.', openingRange(30, 'long')),
  index('orb30-short', 'Opening range, 30 minutes, shorts only', 'Only when the first break is downward.', openingRange(30, 'short')),
  index('orb30-target', 'Opening range with a sell price', 'Leaving at a gain twice the size of the stop.', withTarget(openingRange(30, 'either'))),
  index('prev-high', 'Breaks the previous day\'s high', 'First 5-minute close above it, when the day opened below. 0.5% stop.', previousRange('long', 0.5)),
  index('prev-low', 'Breaks the previous day\'s low', 'First 5-minute close below it, when the day opened above. 0.5% stop.', previousRange('short', 0.5)),
  index('gap-up-follow', 'Gap up 0.4%: buy', 'Up 0.4% or more at 09:20. Buy at 09:25, sell at 15:15.', indexGap('up', 'long')),
  index('gap-up-fade', 'Gap up 0.4%: sell short', 'The same gap, sold short.', indexGap('up', 'short')),
  index('gap-down-follow', 'Gap down 0.4%: sell short', 'Down 0.4% or more at 09:20. Sell short at 09:25.', indexGap('down', 'short')),
  index('gap-down-fade', 'Gap down 0.4%: buy', 'The same gap, bought.', indexGap('down', 'long')),
  index('morning-up', 'Up 0.4% at 10:00: buy', 'Up 0.4% or more from the previous close at 10:00. Buy, sell at 15:15.', morning('up')),
  index('morning-down', 'Down 0.4% at 10:00: sell short', 'Down 0.4% or more at 10:00. Sell short, buy back at 15:15.', morning('down')),
  index('last-half-hour-up', 'Strong first half hour: buy the last', 'Up 0.3% or more by 09:45. Buy at 15:00, sell at 15:25.', lastHalfHour('up')),
  index('last-half-hour-down', 'Weak first half hour: short the last', 'Down 0.3% or more by 09:45. Sell short at 15:00, buy back at 15:25.', lastHalfHour('down')),
  index('day-long', 'Every day: buy 09:20, sell 15:15', 'For comparison.', () => ({ side: 'long', entryIndex: 1, exit: CLOSE_OUT })),
  index('day-short', 'Every day: short 09:20 to 15:15', 'For comparison.', () => ({ side: 'short', entryIndex: 1, exit: CLOSE_OUT })),
]

function summarise(list: Row[], costs: Costs) {
  const part = (rows: Row[]) => {
    if (!rows.length) return null
    const byDay = new Map<number, { sum: number; n: number }>()
    for (const r of rows) { const d = byDay.get(r.date) ?? { sum: 0, n: 0 }; d.sum += r.ret; d.n++; byDay.set(r.date, d) }
    const daily = [...byDay.values()].map(d => d.sum / d.n)
    const mean = rows.reduce((a, r) => a + r.ret, 0) / rows.length
    const dates = [...byDay.keys()].sort((a, b) => a - b)
    const years = Math.max(0.5, yearsBetween(dates[0], dates[dates.length - 1]))
    return {
      trades: rows.length, days: byDay.size, grossPct: pct(mean), t: round2(meanAndT(daily).t),
      netTightPct: pct(mean - costs.tight), netCautiousPct: pct(mean - costs.cautious),
      winPct: pct(rows.filter(r => r.ret > costs.tight).length / rows.length),
      // Share of signal days whose average trade beat the cautious cost, and the gain on days with one to three trades
      goodDaysPct: pct(daily.filter(x => x > costs.cautious).length / daily.length),
      quietDaysNetCautiousPct: (() => { const q = [...byDay.values()].filter(d => d.n <= 3); return q.length ? pct(q.reduce((a, d) => a + d.sum, 0) / q.reduce((a, d) => a + d.n, 0) - costs.cautious) : null })(),
      quietDayTrades: [...byDay.values()].filter(d => d.n <= 3).reduce((a, d) => a + d.n, 0),
      // One equal stake a signal day, split across that day's trades, not compounded
      aYearNetCautiousPct: pct(daily.reduce((a, x) => a + x - costs.cautious, 0) / years),
    }
  }
  const all = part(list)
  if (!all) return { trades: 0, passes: false }
  const periods = Object.fromEntries(PERIODS.map(([k, a, b]) => [k, part(list.filter(r => r.date >= a && r.date <= b))]))
  const passes = all.trades >= 300 && all.t >= 3 && all.netCautiousPct > 0 && Object.values(periods).every(p => p && p.netCautiousPct > 0)
  return { ...all, periods, passes }
}

const rows = new Map<string, Row[]>()
const add = (key: string, row: Row) => { const list = rows.get(key); if (list) list.push(row); else rows.set(key, [row]) }

// ---- Part 1: stocks on the days they had futures
const fo = new DatabaseSync('data/fo.db', { readOnly: true })
const hadFutures = new Set<string>()
for (const r of fo.prepare('select distinct symbol, date from fo_futures where is_index = 0 and date >= 20150101').all() as Array<{ symbol: string; date: number }>) hadFutures.add(`${safe(r.symbol)}|${r.date}`)

const nifty = JSON.parse(readFileSync(`${DIR}/NIFTY-50.json`, 'utf8')).days as Record<string, MinuteBar[]>
const niftyDates = Object.keys(nifty).map(Number).sort((a, b) => a - b)
const niftyPrevClose = new Map<number, number>()
for (let k = 1; k < niftyDates.length; k++) { const p = nifty[niftyDates[k - 1]]; niftyPrevClose.set(niftyDates[k], p[p.length - 1][4]) }

const range = (bars: MinuteBar[]) => Math.max(...bars.map(b => b[2])) - Math.min(...bars.map(b => b[3]))
const stockRules: Rule[] = [...INTRADAY_RULES, ...NEW_STOCK_RULES]
const files = readdirSync(DIR).filter(f => f.endsWith('.json') && f !== 'NIFTY-50.json')
let stockDays = 0
for (const file of files) {
  const symbol = file.replace(/\.json$/, '')
  const days = JSON.parse(readFileSync(`${DIR}/${file}`, 'utf8')).days as Record<string, MinuteBar[]>
  const dates = Object.keys(days).map(Number).sort((a, b) => a - b)
  const ranges = dates.map(d => range(days[d]))
  for (let k = 1; k < dates.length; k++) {
    const date = dates[k], bars = days[date], prev = days[dates[k - 1]]
    if (!hadFutures.has(`${symbol}|${date}`) || !hadFutures.has(`${symbol}|${dates[k - 1]}`)) continue
    if (daysBetween(dates[k - 1], date) > 5 || bars.length < 60 || prev.length < 60 || bars[0][0] !== minuteOf('09:15')) continue
    const prevClose = prev[prev.length - 1][4]
    if (Math.abs(bars[0][1] / prevClose - 1) > 0.25) continue
    const session: Ctx = {
      bars, prevClose, prevHigh: Math.max(...prev.map(b => b[2])), prevLow: Math.min(...prev.map(b => b[3])),
      nifty: nifty[date], niftyPrevClose: niftyPrevClose.get(date),
      narrow: k >= 7 && ranges.slice(k - 7, k - 1).every(x => x > ranges[k - 1]),
    }
    stockDays++
    for (const rule of stockRules) {
      const plan = rule.plan(session)
      const result = plan && carryOut(bars, plan)
      if (result) add(`stock:${rule.key}`, { date, ret: result.ret })
    }
    const late = prev.find(b => b[0] >= minuteOf('15:20'))
    if (late && late[0] <= minuteOf('15:25') && late[1] > 0) add('stock:overnight', { date, ret: bars[1][1] / late[1] - 1 })
  }
}

// ---- Part 2: NIFTY on 5-minute index prices
for (let k = 1; k < niftyDates.length; k++) {
  const date = niftyDates[k], bars = nifty[date], prev = nifty[niftyDates[k - 1]]
  if (daysBetween(niftyDates[k - 1], date) > 5 || bars.length < 60 || prev.length < 60 || bars[0][0] !== minuteOf('09:15')) continue
  const session: Ctx = { bars, prevClose: prev[prev.length - 1][4], prevHigh: Math.max(...prev.map(b => b[2])), prevLow: Math.min(...prev.map(b => b[3])), narrow: false }
  for (const rule of INDEX_RULES) {
    const plan = rule.plan(session)
    const result = plan && carryOut(bars, plan)
    if (result) add(`nifty:${rule.key}`, { date, ret: result.ret })
  }
  const late = prev.find(b => b[0] >= minuteOf('15:20'))
  if (late && late[0] <= minuteOf('15:25')) add('nifty:overnight', { date, ret: bars[1][1] / late[1] - 1 })
}

// ---- Part 3: index futures on daily prices, the nearest contract that is still open the next day
const FUTURES_RULES = [
  { key: 'day-long', label: 'Every day: buy the open, sell the close', basis: 'For comparison.' },
  { key: 'day-short', label: 'Every day: short the open, buy back the close', basis: 'For comparison.' },
  { key: 'overnight', label: 'Buy the close, sell the next open', basis: 'Held only for the night.' },
  { key: 'gap-up-follow', label: 'Gap up 0.4%: buy the open', basis: 'Opens 0.4% or more above the last close. Buy, sell at the close.' },
  { key: 'gap-up-fade', label: 'Gap up 0.4%: short the open', basis: 'The same gap, sold short.' },
  { key: 'gap-down-follow', label: 'Gap down 0.4%: short the open', basis: 'Opens 0.4% or more below the last close. Sell short, buy back at the close.' },
  { key: 'gap-down-fade', label: 'Gap down 0.4%: buy the open', basis: 'The same gap, bought.' },
]
for (const symbol of ['NIFTY', 'BANKNIFTY']) {
  const all = fo.prepare('select date, expiry, open, close from fo_futures where symbol = ? and is_index = 1 and date >= 20150101 and open > 0 and close > 0 order by date, expiry').all(symbol) as Array<{ date: number; expiry: number; open: number; close: number }>
  const byDate = new Map<number, typeof all>()
  for (const r of all) { const list = byDate.get(r.date); if (list) list.push(r); else byDate.set(r.date, [r]) }
  const dates = [...byDate.keys()]
  for (let k = 1; k < dates.length; k++) {
    const date = dates[k], before = dates[k - 1]
    if (daysBetween(before, date) > 5) continue
    const today = byDate.get(date)![0]
    const held = byDate.get(before)!.find(r => r.expiry === today.expiry)
    const day = today.close / today.open - 1
    add(`${symbol}:day-long`, { date, ret: day })
    add(`${symbol}:day-short`, { date, ret: -day })
    if (!held) continue
    const night = today.open / held.close - 1
    add(`${symbol}:overnight`, { date, ret: night })
    if (night >= 0.004) { add(`${symbol}:gap-up-follow`, { date, ret: day }); add(`${symbol}:gap-up-fade`, { date, ret: -day }) }
    if (night <= -0.004) { add(`${symbol}:gap-down-follow`, { date, ret: -day }); add(`${symbol}:gap-down-fade`, { date, ret: day }) }
  }
}
fo.close()

const table = (prefix: string, rules: Array<{ key: string; label: string; basis: string }>, costs: Costs) =>
  rules.map(r => ({ key: r.key, label: r.label, basis: r.basis, ...summarise(rows.get(`${prefix}:${r.key}`) ?? [], costs) }))
const out = {
  generatedAt: new Date().toISOString(), stocks: files.length, stockDays,
  costsPct: { stockFutures: { tight: pct(STOCK_COSTS.tight), cautious: pct(STOCK_COSTS.cautious) }, indexFutures: { tight: pct(INDEX_COSTS.tight), cautious: pct(INDEX_COSTS.cautious) } },
  note: 'Returns are a fraction of the contract value, positive for a gain on either side. Share and index prices stand in for futures prices in parts 1 and 2. The t-statistic is on each day\'s average trade. An idea passes with 300 trades, t of 3, and a gain after the cautious cost overall and in each period.',
  stockFutures: table('stock', [...stockRules, OVERNIGHT], STOCK_COSTS),
  niftyFiveMinute: table('nifty', [...INDEX_RULES, OVERNIGHT], INDEX_COSTS),
  niftyFutures: table('NIFTY', FUTURES_RULES, INDEX_COSTS),
  bankNiftyFutures: table('BANKNIFTY', FUTURES_RULES, INDEX_COSTS),
}
mkdirSync('research/results', { recursive: true })
writeFileSync('research/results/daytrade-more.json', JSON.stringify(out, null, 1))

function print(title: string, list: any[]) {
  console.log(`\n${title}`)
  console.log(`${'Rule'.padEnd(44)}${'trades'.padStart(8)}${'gross %'.padStart(9)}${'t'.padStart(7)}${'net tight'.padStart(11)}${'net caut.'.padStart(11)}${'win %'.padStart(7)}${'a year'.padStart(8)}   net cautious by period   pass`)
  for (const r of list) {
    if (!r.trades) { console.log(`${r.label.slice(0, 43).padEnd(44)}       0`); continue }
    const periods = PERIODS.map(([k]) => (r.periods[k] ? r.periods[k].netCautiousPct.toFixed(2) : '   -').padStart(7)).join('')
    console.log(`${r.label.slice(0, 43).padEnd(44)}${String(r.trades).padStart(8)}${r.grossPct.toFixed(2).padStart(9)}${r.t.toFixed(1).padStart(7)}${r.netTightPct.toFixed(2).padStart(11)}${r.netCautiousPct.toFixed(2).padStart(11)}${r.winPct.toFixed(0).padStart(7)}${r.aYearNetCautiousPct.toFixed(1).padStart(8)}   ${periods}   ${r.passes ? 'YES' : ''}`)
  }
}
console.log(`${files.length} stocks, ${stockDays} stock-days with futures.`)
print(`Stocks at futures cost (${out.costsPct.stockFutures.tight}% tight, ${out.costsPct.stockFutures.cautious}% cautious)`, out.stockFutures)
print(`NIFTY, 5-minute index prices (${out.costsPct.indexFutures.tight}% tight, ${out.costsPct.indexFutures.cautious}% cautious)`, out.niftyFiveMinute)
print('NIFTY futures, daily prices', out.niftyFutures)
print('BANKNIFTY futures, daily prices', out.bankNiftyFutures)
