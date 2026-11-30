/**
 * Growth picks on a dip.
 *
 *   npm run research:growth-dip
 *
 * The Monthly Plan's Growth mode holds the 20 stocks with the strongest
 * 12-month trend. Two questions:
 *
 * 1. When a stock the plan holds falls sharply inside the month, does buying
 *    it at the next close pay? Compared with buying a Growth pick on any day,
 *    and with the same fall in a top-500 stock the plan does not hold.
 * 2. When the plan adds a new stock, is it better to wait for a dip than to
 *    buy on the next session?
 *
 * Signal at the close, trade at the next close. Costs 0.45% a round trip.
 * "Excess" is against the average top-500 stock over the same days.
 */
import { mkdirSync, writeFileSync } from 'fs'
import { lastAtOrBefore } from '@/lib/research/dates'
import { loadMarketCached } from '@/lib/research/load'
import { meanAndT } from '@/lib/research/swing'
import { simulate, type Strategy } from '@/lib/research/simulate'
import { factorPortfolio } from '@/lib/research/strategies'
import type { StockSeries } from '@/lib/research/market'
import { MODES, PORTFOLIO_RULES } from '@/lib/portfolio/config'
import { SECTOR_BY_SYMBOL } from '@/lib/portfolio/sectors'

const START = 20110131
const COST = 0.0045
const PERIODS = [{ key: '2011-2019', from: 20110101, to: 20191231 }, { key: '2020-2022', from: 20200101, to: 20221231 }, { key: '2023-now', from: 20230101, to: 99999999 }]
const round2 = (x: number) => Math.round(x * 100) / 100
const pct = (x: number) => Math.round(x * 10000) / 100
const mean = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0

const market = loadMarketCached()
const END = market.sessions[market.sessions.length - 1]
const sessionIndex = new Map<number, number>()
market.sessions.forEach((d, i) => sessionIndex.set(d, i))
const rankOf = new Map<number, Map<string, number>>()
for (const d of market.universeDates) rankOf.set(d, new Map(market.universe.get(d)!.map((s, i) => [s, i + 1])))
const rank = (symbol: string, date: number): number => {
  const i = lastAtOrBefore(market.universeDates, date)
  return i < 0 ? Infinity : rankOf.get(market.universeDates[i])!.get(symbol) ?? Infinity
}
const dayRet = new Float64Array(market.sessions.length), dayN = new Float64Array(market.sessions.length)
for (const s of market.stocks.values()) for (let i = 1; i < s.dates.length; i++) {
  if (s.dates[i] < 20100101 || rank(s.symbol, s.dates[i]) > 500) continue
  const k = sessionIndex.get(s.dates[i])!
  if (sessionIndex.get(s.dates[i - 1]) !== k - 1) continue
  dayRet[k] += s.close[i] / s.close[i - 1] - 1; dayN[k]++
}
for (let k = 0; k < dayRet.length; k++) if (dayN[k]) dayRet[k] /= dayN[k]

// ---- The plan's Growth picks, month by month ----
const inner = factorPortfolio({ factors: MODES.growth.factors, exitRank: PORTFOLIO_RULES.exitRank, maxPerSector: PORTFOLIO_RULES.maxPerSector, sectorOf: s => SECTOR_BY_SYMBOL[s] })
const pickDates: number[] = []
const picksOn = new Map<number, Set<string>>()
const recorder: Strategy = {
  name: inner.name,
  targets(ctx) {
    const t = inner.targets(ctx)
    pickDates.push(ctx.date)
    picksOn.set(ctx.date, new Set(Object.keys(t)))
    return t
  },
}
simulate(market, recorder, { start: START, end: END })
/** Held on `date`: in the picks decided at the last month-end before it. */
const isPick = (symbol: string, date: number): boolean => {
  const i = lastAtOrBefore(pickDates, date - 1)
  return i >= 0 && picksOn.get(pickDates[i])!.has(symbol)
}

interface Trade { date: number; ret: number; excess: number }
/** Bought at the close of index `e`, sold at the close of index `x`. */
function trade(s: StockSeries, e: number, x: number): Trade | null {
  if (e < 1 || x >= s.dates.length || x <= e || !(s.close[e] > 0)) return null
  const ke = sessionIndex.get(s.dates[e])!, kx = sessionIndex.get(s.dates[x])!
  if (kx - ke !== x - e) return null
  let v = 1
  for (let k = ke + 1; k <= kx; k++) v *= 1 + dayRet[k]
  const ret = s.close[x] / s.close[e] - 1 - COST
  return { date: s.dates[e], ret, excess: ret - (v - 1 - COST) }
}
function summarise(rows: Trade[]) {
  if (rows.length < 30) return { trades: rows.length }
  const byDay = new Map<number, number[]>()
  for (const r of rows) byDay.set(r.date, [...(byDay.get(r.date) ?? []), r.excess])
  const sorted = rows.map(r => r.ret).sort((a, b) => a - b)
  return {
    trades: rows.length, winRatePct: round2(rows.filter(r => r.ret > 0).length / rows.length * 100), avgReturnPct: pct(mean(rows.map(r => r.ret))), medianReturnPct: pct(sorted[sorted.length >> 1]),
    worstTenthPct: pct(sorted[Math.floor(sorted.length * 0.1)]), avgExcessPct: pct(mean(rows.map(r => r.excess))), tStat: round2(meanAndT([...byDay.values()].map(mean)).t),
  }
}
const withPeriods = (rows: Trade[]) => ({ ...summarise(rows), periods: Object.fromEntries(PERIODS.map(p => [p.key, summarise(rows.filter(r => r.date >= p.from && r.date <= p.to))])) })
const head = (title: string) => console.log(`\n${title}\n${''.padEnd(58)}${'trades'.padStart(7)}${'win%'.padStart(7)}${'avg%'.padStart(8)}${'median%'.padStart(9)}${'worst10'.padStart(9)}${'excess%'.padStart(9)}${'t'.padStart(7)}   excess by period (trades)`)
const show = (label: string, r: any) => console.log(`${label.padEnd(58)}${String(r.trades).padStart(7)}${String(r.winRatePct ?? '').padStart(7)}${String(r.avgReturnPct ?? '').padStart(8)}${String(r.medianReturnPct ?? '').padStart(9)}${String(r.worstTenthPct ?? '').padStart(9)}${String(r.avgExcessPct ?? '').padStart(9)}${String(r.tStat ?? '').padStart(7)}   ${PERIODS.map(p => { const x = r.periods[p.key]; return x.avgExcessPct == null ? `n/a (${x.trades})` : `${x.avgExcessPct >= 0 ? '+' : ''}${x.avgExcessPct} (${x.trades})` }).join(' | ')}`)
const out: Record<string, unknown> = { note: 'Growth picks are the 20 stocks the Monthly Plan holds in Growth mode, decided at each month-end. Signal at the close, bought at the next close. Costs 0.45% a round trip. Excess is against the average top-500 stock over the same days.' }

// ---- 1. A held pick falls inside the month ----
type Dip = (s: StockSeries, i: number) => boolean
const high20 = (s: StockSeries, i: number) => { let h = 0; for (let j = i - 19; j <= i; j++) if (s.close[j] > h) h = s.close[j]; return h }
const DIPS: Array<[string, Dip]> = [
  ['down 5% or more in 5 sessions', (s, i) => s.close[i] / s.close[i - 5] - 1 <= -0.05],
  ['down 8% or more in 5 sessions', (s, i) => s.close[i] / s.close[i - 5] - 1 <= -0.08],
  ['down 12% or more in 5 sessions', (s, i) => s.close[i] / s.close[i - 5] - 1 <= -0.12],
  ['15% or more below its 20-session high', (s, i) => s.close[i] / high20(s, i) - 1 <= -0.15],
]
const HOLDS = [5, 10, 20]
const nearResults = (s: StockSeries, i: number): boolean => {
  const from = s.dates[i - 3], to = s.dates[i]
  for (const d of s.resultsDates) { if (d > to) break; if (d >= from) return true }
  return false
}
const dipOut: Record<string, unknown> = {}
const anyDay: Record<number, Trade[]> = Object.fromEntries(HOLDS.map(h => [h, []]))
const pickDips: Record<string, Trade[]> = {}, otherDips: Record<string, Trade[]> = {}, pickDipsNoResults: Record<string, Trade[]> = {}
for (const [name] of DIPS) for (const h of HOLDS) { pickDips[`${name}, held ${h}`] = []; otherDips[`${name}, held ${h}`] = []; pickDipsNoResults[`${name}, held ${h}`] = [] }
for (const s of market.stocks.values()) {
  const busyPick = new Map<string, number>(), busyOther = new Map<string, number>()
  for (let i = 25; i + 1 < s.dates.length; i++) {
    const date = s.dates[i]
    if (date < START) continue
    const pick = isPick(s.symbol, date)
    if (!pick && rank(s.symbol, date) > 500) continue
    if (pick) for (const h of HOLDS) { const t = trade(s, i + 1, i + 1 + h); if (t) anyDay[h].push(t) }
    for (const [name, test] of DIPS) {
      if (!test(s, i)) continue
      for (const h of HOLDS) {
        const key = `${name}, held ${h}`, busy = pick ? busyPick : busyOther
        if (i + 1 <= (busy.get(key) ?? -1)) continue
        const t = trade(s, i + 1, i + 1 + h)
        if (!t) continue
        busy.set(key, i + 1 + h)
        ;(pick ? pickDips : otherDips)[key].push(t)
        if (pick && !nearResults(s, i)) pickDipsNoResults[key].push(t)
      }
    }
  }
}
head('1. Growth pick bought on any day (what a holder gets anyway)')
for (const h of HOLDS) { const r = withPeriods(anyDay[h]); dipOut[`any day, held ${h}`] = r; show(`any day, held ${h} sessions`, r) }
head('1a. A Growth pick the plan holds falls: bought at the next close')
for (const [k, rows] of Object.entries(pickDips)) { const r = withPeriods(rows); dipOut[`pick: ${k}`] = r; show(k, r) }
head('1b. The same, leaving out falls within 3 sessions of results')
for (const [k, rows] of Object.entries(pickDipsNoResults)) { const r = withPeriods(rows); dipOut[`pick, not near results: ${k}`] = r; show(k, r) }
head('1c. The same fall in a top-500 stock the plan does not hold')
for (const [k, rows] of Object.entries(otherDips)) { const r = withPeriods(rows); dipOut[`not a pick: ${k}`] = r; show(k, r) }
out.dips = dipOut

// ---- 2. A new pick: buy at once or wait for a dip ----
const HOLD = 60
const wait: Record<string, Trade[]> = {
  'as now: buy the next close': [],
  'wait for a 3% dip within 10 sessions, else skip': [], 'wait for a 5% dip within 10 sessions, else skip': [], 'wait for a 5% dip within 20 sessions, else skip': [],
  'wait for a 3% dip within 10 sessions, else buy then': [], 'wait for a 5% dip within 10 sessions, else buy then': [],
  'the ones that never dipped 5% in 10 sessions': [], 'the ones that did dip 5% in 10 sessions, bought as now': [],
}
for (let p = 1; p < pickDates.length; p++) {
  const date = pickDates[p], before = picksOn.get(pickDates[p - 1])!
  for (const symbol of picksOn.get(date)!) {
    if (before.has(symbol)) continue
    const s = market.stocks.get(symbol)
    if (!s) continue
    const i = lastAtOrBefore(s.dates, date)
    if (i < 1 || s.dates[i] !== date || i + HOLD + 1 >= s.dates.length) continue
    const x = i + 1 + HOLD
    const now = trade(s, i + 1, x)
    if (!now) continue
    wait['as now: buy the next close'].push(now)
    // The first close at or below the signal close less the dip, from the second session after the signal
    const firstDip = (depth: number, within: number): number => { for (let j = i + 2; j <= i + 1 + within; j++) if (s.close[j] <= s.close[i] * (1 - depth)) return j; return -1 }
    for (const [key, depth, within] of [['wait for a 3% dip within 10 sessions, else skip', 0.03, 10], ['wait for a 5% dip within 10 sessions, else skip', 0.05, 10], ['wait for a 5% dip within 20 sessions, else skip', 0.05, 20]] as Array<[string, number, number]>) {
      const j = firstDip(depth, within)
      const t = j > 0 ? trade(s, j, x) : null
      if (t) wait[key].push(t)
    }
    for (const [key, depth] of [['wait for a 3% dip within 10 sessions, else buy then', 0.03], ['wait for a 5% dip within 10 sessions, else buy then', 0.05]] as Array<[string, number]>) {
      const j = firstDip(depth, 10)
      const t = trade(s, j > 0 ? j : i + 11, x)
      if (t) wait[key].push(t)
    }
    wait[firstDip(0.05, 10) > 0 ? 'the ones that did dip 5% in 10 sessions, bought as now' : 'the ones that never dipped 5% in 10 sessions'].push(now)
  }
}
const waitOut = Object.fromEntries(Object.entries(wait).map(([k, rows]) => [k, withPeriods(rows)]))
head(`2. New Growth picks, sold on session ${HOLD} after the usual buy day`)
for (const [k, r] of Object.entries(waitOut)) show(k, r)
out.newPicks = { note: 'A new pick is a stock in this month\'s 20 that was not in last month\'s. A dip is a close at or below the month-end close less the depth. Every version sells on the same day, so a later buy is held for fewer sessions.', ...waitOut }

mkdirSync('research/results', { recursive: true })
writeFileSync('research/results/growth-dip.json', JSON.stringify(out, null, 2))
console.log('\nSaved research/results/growth-dip.json')
