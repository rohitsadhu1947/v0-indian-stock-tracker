/**
 * The dashboard's wording. Turns an action from the rules into a short step
 * a person can follow without knowing the app's terms. Pure functions.
 */
import type { Action } from '@/lib/signals/actions'
import type { Caution } from '@/lib/positional/caution'

export interface Step {
  key: string
  /** "Buy", "Sell" or "Sell short". */
  verb: string
  side: Action['side']
  symbol: string
  /** "97 shares, about ₹1,25,000" or "All your shares". */
  howMany: string
  /** "Today, after 3 pm". */
  when: string
  /** What happens later: "Sell around Fri, 26 Feb". Empty when there is nothing to add. */
  then: string
  /** One short sentence on why. */
  why: string
  /** False for a method still being tried out without money. */
  realMoney: boolean
}

const inr2 = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`

/** The app's terms in everyday words. */
export function plainWords(text: string): string {
  return text
    .replace(/\bturnover\b/g, 'trading')
    .replace(/\bsessions\b/g, 'trading days')
    .replace(/\bsession\b/g, 'trading day')
    .replace(/\bex-date\b/g, 'date')
    .replace(/\bin testing\b/g, 'in the past')
    .replace(/\bRs /g, '₹')
}

function plainWhen(when: string, dayWord: string): string {
  return when
    .replace(/^Next session, spread through the day$/, `${dayWord}, any time`)
    .replace(/^Next session, any time$/, `${dayWord}, any time`)
    .replace(/^Next session/, dayWord)
    .replace('09:20', '9:20 am')
}

function plainThen(a: Action): string {
  // A buy with a sell price and a get-out price: say both, then the last day
  if (a.side === 'BUY' && a.sellAt && a.stop) {
    const last = a.exit.match(/about ([A-Za-z]{3},? \d{1,2} [A-Za-z]{3})/)
    return `Sell at ${inr2(a.sellAt)}, or get out at ${inr2(a.stop)}${last ? `. If neither comes, sell around ${last[1]}` : ''}`
  }
  const about = a.exit.match(/about ([A-Za-z]{3},? \d{1,2} [A-Za-z]{3})/)
  if (about) return `Sell around ${about[1]}`
  const on = a.exit.match(/^Sell ([A-Za-z]{3},? \d{1,2} [A-Za-z]{3})/)
  if (on) return `Sell on ${on[1]}, after 3 pm`
  if (a.exit.startsWith('Buy back at 15:15')) return 'Buy back at 3:15 pm the same day'
  if (a.exit.startsWith('Held until')) return 'Keep it until the monthly update says sell'
  return ''
}

function plainWhy(a: Action): string {
  if (/sessions are up$/.test(a.why)) return 'You have held it for the planned time'
  const down = a.why.match(/^Down ([\d.]+)% from the buy price/)
  if (down) return `It is down ${down[1]}% from its buy price, at its get-out price`
  const up = a.why.match(/^Up ([\d.]+)% from the buy price/)
  if (up) return `It is up ${up[1]}% from its buy price, at its sell price`
  const jump = a.why.match(/^Up ([\d.]+)% around results on ([\d.]+) times/)
  if (jump) return `It jumped ${jump[1]}% after its results, with ${jump[2]} times the usual trading`
  if (/^The split is on/.test(a.why)) return plainWords(a.why.split('. ')[0]) + '. Shares often lag after a split'
  if (/^The dividend date is/.test(a.why)) return plainWords(a.why.split('. ')[0]) + '. Sell before it'
  return plainWords(a.why)
}

/** One action as a step. `dayWord` is "Today" or the next trading day, e.g. "Tue, 1 Dec". */
export function plainStep(a: Action, dayWord: string): Step {
  const value = a.shares && a.price ? a.shares * a.price : null
  return {
    key: a.key, side: a.side, symbol: a.symbol,
    verb: a.side === 'BUY' ? 'Buy' : a.side === 'SELL' ? 'Sell' : 'Sell short',
    howMany: a.side === 'SELL' ? 'All your shares' : a.shares ? `${a.shares.toLocaleString('en-IN')} shares${value ? `, about ${inr(value)}` : ''}` : 'Set an amount first',
    when: plainWhen(a.when, dayWord),
    then: plainThen(a),
    why: plainWhy(a),
    realMoney: !a.paper,
  }
}

/** "2 things to do today", "1 thing left today", "All done for today", "Nothing to do today". */
export function stepHeadline(total: number, done: number, dayLabel: string): string {
  if (!total) return `Nothing to do ${dayLabel}`
  const left = total - done
  if (left <= 0) return `All done for ${dayLabel.replace(/^on /, '')}`
  if (done > 0) return `${left} ${left === 1 ? 'thing' : 'things'} left ${dayLabel}`
  return `${total} ${total === 1 ? 'thing' : 'things'} to do ${dayLabel}`
}

/** A holdings list as three figures: what it is worth, today's change and the change since buying. */
export function moneySummary(rows: ReadonlyArray<{ value: number; cost: number; pnl: number; dayChangePct: number | null }>): { value: number; today: number; overall: number; overallPct: number | null } {
  const value = rows.reduce((t, h) => t + h.value, 0), cost = rows.reduce((t, h) => t + h.cost, 0)
  // Yesterday's value of each holding from today's percent move
  const today = rows.reduce((t, h) => t + (h.dayChangePct == null ? 0 : h.value - h.value / (1 + h.dayChangePct / 100)), 0)
  return { value, today, overall: value - cost, overallPct: cost > 0 ? (value / cost - 1) * 100 : null }
}

/** Text from the server in everyday words: `plainWords` plus the names the pages no longer use. */
export function plainText(text: string): string {
  return plainWords(text)
    .replace(/\b[Rr]ank (\d+)/g, 'number $1 on the list')
    .replace(/\b(the )?Monthly Plan\b/g, 'the monthly list')
    .replace(/\bpaper book\b/g, 'practice account')
    .replace(/\bpaper\b/g, 'practice')
    .replace(/\brebalance\b/g, 'monthly update')
    .replace(/\bRebalance\b/g, 'Monthly update')
}

const dayMonth = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** The warning that a share split or bonus is near, in two short sentences. */
export function plainCaution(c: Caution): string {
  const what = c.kind === 'split' ? 'Share split' : 'Bonus shares'
  return c.phase === 'before'
    ? `${what} on ${dayMonth(c.exDate)}. Shares often lag for about a month after one.`
    : `${what} on ${dayMonth(c.exDate)}. Shares often lag after one, until about ${dayMonth(c.until)}.`
}

/** The monthly update as a few words: "Sell 3, buy 2 stocks". */
export function monthlyWhat(sells: number, buys: number): string {
  const parts = [sells ? `Sell ${sells}` : '', buys ? `${sells ? 'buy' : 'Buy'} ${buys}` : ''].filter(Boolean)
  return `${parts.join(', ')} ${sells + buys === 1 ? 'stock' : 'stocks'}`
}
