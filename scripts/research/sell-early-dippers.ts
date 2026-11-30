/**
 * Sell a new pick that falls soon after it is bought?
 *
 *   npm run research:sell-early-dippers
 *
 * New Growth picks that fell 5% in their first 10 sessions went on to lag
 * (research/results/growth-dip.json). This runs the Monthly Plan as a real
 * book, after charges and tax, with one added rule: a newly bought stock
 * that closes a set distance below its month-end close within its first
 * sessions is sold during the next session. The cash waits for the next
 * month-end. Also tested: not buying the stock back for a while.
 */
import { mkdirSync, writeFileSync } from 'fs'
import { lastAtOrBefore } from '@/lib/research/dates'
import { loadMarketCached } from '@/lib/research/load'
import { periodStats } from '@/lib/research/metrics'
import { simulate, type Strategy } from '@/lib/research/simulate'
import { factorPortfolio } from '@/lib/research/strategies'
import { MODES, PORTFOLIO_RULES, type RiskMode } from '@/lib/portfolio/config'
import { SECTOR_BY_SYMBOL } from '@/lib/portfolio/sectors'

const START = 20110131
const PERIODS = [{ key: '2011-2019', from: 20110101, to: 20191231 }, { key: '2020-2022', from: 20200101, to: 20221231 }, { key: '2023-now', from: 20230101, to: 99999999 }]
const round2 = (x: number) => Math.round(x * 100) / 100

const market = loadMarketCached()
const END = market.sessions[market.sessions.length - 1]
const sessionIndex = new Map<number, number>()
market.sessions.forEach((d, i) => sessionIndex.set(d, i))

interface Rule { depth: number; within: number; banMonths: number }
/** The plan for a mode, with the early-fall sale added when `rule` is given. */
function plan(mode: RiskMode, rule: Rule | null, count: { sold: number; newPicks: number }): Strategy {
  const bannedUntil = new Map<string, number>()   // session index the stock may be bought again from
  const watch = new Map<string, { ref: number; from: number; until: number }>()
  const inner = factorPortfolio({
    factors: MODES[mode].factors, exitRank: PORTFOLIO_RULES.exitRank, maxPerSector: PORTFOLIO_RULES.maxPerSector, sectorOf: s => SECTOR_BY_SYMBOL[s],
    canBuy: (s, d) => (bannedUntil.get(s) ?? -1) <= sessionIndex.get(d)!,
  })
  return {
    name: inner.name,
    targets(ctx) {
      const targets = inner.targets(ctx)
      const k = sessionIndex.get(ctx.date)!
      for (const symbol of Object.keys(targets)) {
        if (ctx.holdings.has(symbol)) continue
        count.newPicks++
        const s = market.stocks.get(symbol)!
        const i = lastAtOrBefore(s.dates, ctx.date)
        if (rule && i >= 0) watch.set(symbol, { ref: s.close[i], from: k + 1, until: k + rule.within })
      }
      return targets
    },
    exits: !rule ? undefined : (date, held) => {
      const k = sessionIndex.get(date)!, out: string[] = []
      for (const symbol of held) {
        const w = watch.get(symbol)
        if (!w || k < w.from) continue
        if (k > w.until) { watch.delete(symbol); continue }
        const s = market.stocks.get(symbol)!
        const i = lastAtOrBefore(s.dates, date)
        if (s.dates[i] !== date || !(s.close[i] <= w.ref * (1 - rule.depth))) continue
        out.push(symbol)
        watch.delete(symbol)
        count.sold++
        if (rule.banMonths) bannedUntil.set(symbol, k + rule.banMonths * 21)
      }
      return out
    },
  }
}

const VARIANTS: Array<[string, Rule | null]> = [
  ['as now', null],
  ['sell on a 5% fall in the first 10 sessions', { depth: 0.05, within: 10, banMonths: 0 }],
  ['the same, not bought back for 1 month', { depth: 0.05, within: 10, banMonths: 1 }],
  ['the same, not bought back for 3 months', { depth: 0.05, within: 10, banMonths: 3 }],
  ['sell on an 8% fall in the first 10 sessions, 1 month', { depth: 0.08, within: 10, banMonths: 1 }],
  ['sell on a 5% fall in the first 20 sessions, 1 month', { depth: 0.05, within: 20, banMonths: 1 }],
  ['sell on a 10% fall in the first 20 sessions, 1 month', { depth: 0.1, within: 20, banMonths: 1 }],
]
const out: Record<string, unknown> = { note: 'Monthly Plan as a book, after charges and tax. A new pick that closes the stated distance below its month-end close within its first sessions is sold during the next session at the average price. The cash earns 6% until the next month-end.' }
console.log('Monthly Plan, after charges and tax')
console.log(`${''.padEnd(64)}${'a year'.padStart(8)}${'fall'.padStart(8)}${'new'.padStart(6)}${'sold'.padStart(6)}   a year by period`)
for (const mode of Object.keys(MODES) as RiskMode[]) {
  const modeOut: Record<string, unknown> = {}
  for (const [key, rule] of VARIANTS) {
    const count = { sold: 0, newPicks: 0 }
    const r = simulate(market, plan(mode, rule, count), { start: START, end: END })
    const all = periodStats({ dates: r.dates, equity: r.equity })
    const periods = Object.fromEntries(PERIODS.map(p => {
      const i = r.dates.findIndex(d => d >= p.from), j = lastAtOrBefore(r.dates, p.to)
      return [p.key, i < 0 || j <= i ? null : round2(periodStats({ dates: r.dates.slice(i, j + 1), equity: r.equity.slice(i, j + 1) }).cagrPct)]
    }))
    modeOut[key] = { cagrPct: round2(all.cagrPct), maxDrawdownPct: round2(all.maxDrawdownPct), newPicks: count.newPicks, soldEarly: count.sold, charges: Math.round(r.totals.charges), tax: Math.round(r.totals.tax), periods }
    console.log(`${`${mode}: ${key}`.padEnd(64)}${String(round2(all.cagrPct)).padStart(8)}${String(round2(all.maxDrawdownPct)).padStart(8)}${String(count.newPicks).padStart(6)}${String(count.sold).padStart(6)}   ${PERIODS.map(p => periods[p.key]).join(' | ')}`)
  }
  out[mode] = modeOut
}
mkdirSync('research/results', { recursive: true })
writeFileSync('research/results/sell-early-dippers.json', JSON.stringify(out, null, 2))
console.log('\nSaved research/results/sell-early-dippers.json')
