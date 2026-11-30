/**
 * What the Today page shows, worked out from data the app already loads.
 * Pure functions: no fetching, no clock.
 */
import type { Action } from '@/lib/signals/actions'
import type { MonthlyView } from '@/lib/signals/service'
import type { Brief } from '@/lib/brief/core'

export interface TodayActions {
  /** The Monthly Plan's orders as one item, when it has any that can be placed. */
  plan: { modeLabel: string; kind: string; buys: number; sells: number; buyValue: number; sellValue: number } | null
  /** Why the plan's orders cannot be placed now, when they exist but are blocked. */
  planBlocked: string | null
  /** Single buys and sells from the other rules, in the order to do them. */
  items: Action[]
  /** Not part of a tested rule: loss limits a reader may choose to use. */
  optional: Action[]
  /** How many things there are to do: the plan counts as one. */
  count: number
}

export function todayActions(actions: readonly Action[], monthly: MonthlyView | null | undefined): TodayActions {
  const single = actions.filter(a => !a.rule.startsWith('Monthly Plan'))
  const items = single.filter(a => !a.optional), optional = single.filter(a => a.optional)
  const orders = monthly && !monthly.blocked ? monthly.orders : []
  const sum = (side: 'BUY' | 'SELL') => orders.filter(o => o.side === side).reduce((t, o) => t + o.value, 0)
  const plan = orders.length && monthly
    ? { modeLabel: monthly.modeLabel, kind: monthly.kind, buys: orders.filter(o => o.side === 'BUY').length, sells: orders.filter(o => o.side === 'SELL').length, buyValue: sum('BUY'), sellValue: sum('SELL') }
    : null
  return { plan, planBlocked: monthly?.blocked && monthly.orders.length ? monthly.blocked : null, items, optional, count: items.length + (plan ? 1 : 0) }
}

export interface BookSnapshot {
  value: number
  startingCapital: number
  /** Gain since the book started, in percent. */
  sinceStartPct: number
  /** The book's gain less NIFTY 500's over the same dates, in percentage points. Null when the index has no matching dates. */
  againstIndexPct: number | null
  /** How far the book is below its highest value so far, in percent (0 or less). */
  fromHighPct: number
  startedOn: string
}

/** The book against its start, its high and NIFTY 500. Null when the book has no history. */
export function bookSnapshot(
  book: { startingCapital: number; points: Array<{ date: string; value: number }> } | null | undefined,
  benchmark: ReadonlyArray<{ date: string; value: number }>,
  valueNow?: number | null,
): BookSnapshot | null {
  if (!book?.points.length) return null
  const first = book.points[0], last = book.points[book.points.length - 1]
  const value = valueNow ?? last.value
  const high = Math.max(value, ...book.points.map(p => p.value))
  const sinceStartPct = (value / book.startingCapital - 1) * 100
  // The index over the same span: its last close on or before each end
  const closeAt = (date: string): number | null => {
    let found: number | null = null
    for (const b of benchmark) { if (b.date > date) break; found = b.value }
    return found
  }
  const start = closeAt(first.date), end = closeAt(last.date)
  return {
    value, startingCapital: book.startingCapital, sinceStartPct,
    againstIndexPct: start && end ? sinceStartPct - (end / start - 1) * 100 : null,
    fromHighPct: high > 0 ? Math.min(0, (value / high - 1) * 100) : 0,
    startedOn: first.date,
  }
}

export interface NewsItem { symbol: string; text: string; category: string; url: string; publishedAt: string; held: boolean }

/** Company filings for the page: the reader's own holdings first, then the most traded companies. */
export function topNews(brief: Pick<Brief, 'filings'> | null | undefined, limit = 6): NewsItem[] {
  if (!brief) return []
  return [...brief.filings]
    .sort((a, b) => Number(b.held) - Number(a.held) || (a.rank ?? 9999) - (b.rank ?? 9999) || b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, limit)
    .map(f => ({ symbol: f.symbol, text: f.text, category: f.category, url: f.url, publishedAt: f.publishedAt, held: f.held }))
}

export interface Idea { symbol: string; note: string }
export interface IdeaGroup { title: string; tested: boolean; about: string; ideas: Idea[] }

/**
 * Things worth a look that are not actions. The first group comes from a
 * tested rule; the second is plain information and says so.
 */
export function ideaGroups(input: {
  /** The plan's ranking in the book's mode, best first. */
  ranking?: ReadonlyArray<{ symbol: string; rank: number; selected: boolean; held: boolean; momentumPct: number | null }> | null
  modeLabel?: string | null
  exitRank?: number
  holdings?: ReadonlyArray<{ symbol: string; rank: number | null; keep: boolean; note: string }> | null
  brief?: Pick<Brief, 'heavyVolume'> | null
}, limit = 5): IdeaGroup[] {
  const groups: IdeaGroup[] = []
  const next = (input.ranking ?? []).filter(r => !r.held && !r.selected).slice(0, limit)
  if (next.length) groups.push({
    title: `Next in line for the ${input.modeLabel ?? 'Monthly'} plan`, tested: true,
    about: 'The highest ranked stocks the plan does not hold. One of them comes in when a holding drops out at a month end.',
    ideas: next.map(r => ({ symbol: r.symbol, note: `Rank ${r.rank}${r.momentumPct == null ? '' : `, up ${Math.round(r.momentumPct)}% in 12 months`}` })),
  })
  const slipping = (input.holdings ?? []).filter(h => !h.keep || (h.rank != null && input.exitRank != null && h.rank > input.exitRank * 0.75))
    .sort((a, b) => (b.rank ?? 9999) - (a.rank ?? 9999)).slice(0, limit)
  if (slipping.length) groups.push({
    title: 'Holdings close to dropping out', tested: true,
    about: `The plan sells a holding when it falls below rank ${input.exitRank ?? 60} at a month end. Nothing to do before then.`,
    ideas: slipping.map(h => ({ symbol: h.symbol, note: h.keep ? `Rank ${h.rank}` : h.note || 'Would be sold at the next review' })),
  })
  const busy = (input.brief?.heavyVolume ?? []).slice(0, limit)
  if (busy.length) groups.push({
    title: 'Unusually busy in the last session', tested: false,
    about: 'Stocks that traded far more than usual. This is information. It has not been tested as a way to trade.',
    ideas: busy.map(m => ({ symbol: m.symbol, note: `${m.dayPct >= 0 ? '+' : ''}${m.dayPct.toFixed(1)}% on ${m.volumeRatio.toFixed(1)} times its usual volume` })),
  })
  return groups
}

/** "3 things to do today", "1 thing to do on Mon 1 Dec", "Nothing to do today". */
export function headline(count: number, dayLabel: string): string {
  if (!count) return `Nothing to do ${dayLabel}`
  return `${count} ${count === 1 ? 'thing' : 'things'} to do ${dayLabel}`
}

/**
 * The session the actions are for, from the IST clock: today until the close
 * on a weekday, otherwise the next weekday. Exchange holidays are not known here.
 */
export function actionDay(istDate: string, istMinutes: number): { date: string; isToday: boolean; marketOpen: boolean } {
  const d = new Date(istDate + 'T00:00:00Z')
  const weekday = d.getUTCDay() >= 1 && d.getUTCDay() <= 5
  const open = weekday && istMinutes >= 9 * 60 + 15 && istMinutes < 15 * 60 + 30
  if (weekday && istMinutes < 15 * 60 + 30) return { date: istDate, isToday: true, marketOpen: open }
  do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6)
  return { date: d.toISOString().slice(0, 10), isToday: false, marketOpen: false }
}
