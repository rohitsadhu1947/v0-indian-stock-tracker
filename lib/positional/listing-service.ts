/**
 * New listings: the warning before a lock-in date and the paper tracker for
 * the bounce after the 30-day date. No orders are placed.
 */
import { db } from '@/db'
import { dailyBars, positionalTrades } from '@/db/schema'
import { and, asc, desc, eq, gt, gte, inArray, lte, sql } from 'drizzle-orm'
import type { BrokerClient } from '@/lib/broker'
import logger from '@/lib/logger'
import { fetchArchiveFile, LISTED_SHARES_URL } from '@/lib/market-data/nse-archive'
import { dataFreshness } from '@/lib/portfolio/data'
import { liveQuotes } from '@/lib/portfolio/live'
import { sendTelegramMessage } from '@/lib/telegram-alerts'
import { entryNow, priceChanges } from './entry'
import { netPct, roughDateAfter } from './core'
import {
  BOUNCE_HOLD_SESSIONS, bounceExitDate, bounceSessionsHeld, bounceSignalDate, LISTING_RECORD, LISTING_SIGNAL, listingWarning, lockInDate, LOCK_IN_DAYS,
  MIN_FIRST_DAY_TURNOVER, parseListingDates, type ListingWarning,
} from './listings'
import { addDays, adminTelegram, firstLine, sessionsSince } from './service'
import { nextWeekday } from './splits'

const istToday = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10)

export interface Listing { symbol: string; name: string | null; listedOn: string; firstDayTurnover: number }

/**
 * Stocks whose first session in the price table is within `days` of `asOf`,
 * with enough traded on that first day. These are only candidates: an old,
 * thinly traded stock also first enters the table on a busy day.
 */
export async function firstSeen(asOf: string, days: number): Promise<Listing[]> {
  const cutoff = addDays(asOf, -days)
  const rows = await db.execute(sql`
    with first_seen as (
      select b.symbol, min(b.date) as first
      from daily_bars b
      join securities s on s.symbol = b.symbol and s.kind = 'stock'
      where b.date >= ${cutoff}::date and b.date <= ${asOf}::date
      group by b.symbol
      having not exists (select 1 from daily_bars o where o.symbol = b.symbol and o.date < ${cutoff}::date)
    )
    select f.symbol, f.first::text as first, s.name, b.turnover
    from first_seen f
    join daily_bars b on b.symbol = f.symbol and b.date = f.first
    join securities s on s.symbol = f.symbol
    where b.turnover >= ${MIN_FIRST_DAY_TURNOVER} and f.first > ${cutoff}::date
    order by f.first desc, f.symbol`)
  return (rows as any[]).map(r => ({ symbol: r.symbol as string, name: (r.name as string) ?? null, listedOn: String(r.first).slice(0, 10), firstDayTurnover: Number(r.turnover) }))
}

let listingDates: Promise<Map<string, string>> | null = null
/** NSE's listing dates, read once per process. */
function nseListingDates(): Promise<Map<string, string>> {
  listingDates ??= fetchArchiveFile(LISTED_SHARES_URL).then(file => {
    if (!file) throw new Error("NSE's list of shares could not be read")
    return parseListingDates(Buffer.from(file).toString('utf8'))
  })
  listingDates.catch(() => { listingDates = null })
  return listingDates
}

/**
 * Record the new listings up to `asOf`: candidates from the price table whose
 * first session is the date of listing NSE gives. A candidate NSE does not
 * confirm is left out. Returns the symbols recorded now.
 */
export async function storeNewListings(asOf: string): Promise<string[]> {
  const candidates = await firstSeen(asOf, 60)
  if (!candidates.length) return []
  const known = new Set((await db.select({ symbol: positionalTrades.symbol }).from(positionalTrades)
    .where(and(eq(positionalTrades.signal, LISTING_RECORD), inArray(positionalTrades.symbol, candidates.map(c => c.symbol))))).map(r => r.symbol))
  const fresh = candidates.filter(c => !known.has(c.symbol))
  if (!fresh.length) return []
  const dates = await nseListingDates()
  const confirmed = fresh.filter(c => dates.get(c.symbol) === c.listedOn)
  if (!confirmed.length) return []
  const inserted = await db.insert(positionalTrades).values(confirmed.map(c => ({
    signal: LISTING_RECORD, symbol: c.symbol, signalDate: c.listedOn, status: 'listed', detail: { name: c.name, firstDayTurnover: c.firstDayTurnover },
  }))).onConflictDoNothing().returning({ symbol: positionalTrades.symbol })
  return inserted.map(r => r.symbol)
}

/** The recorded new listings from the `days` before `asOf`. */
export async function recentListings(asOf: string, days: number): Promise<Listing[]> {
  const rows = await db.select().from(positionalTrades)
    .where(and(eq(positionalTrades.signal, LISTING_RECORD), gt(positionalTrades.signalDate, addDays(asOf, -days)), lte(positionalTrades.signalDate, asOf)))
    .orderBy(desc(positionalTrades.signalDate), asc(positionalTrades.symbol))
  return rows.map(r => { const d = (r.detail ?? {}) as { name?: string | null; firstDayTurnover?: number }; return { symbol: r.symbol, name: d.name ?? null, listedOn: r.signalDate, firstDayTurnover: d.firstDayTurnover ?? 0 } })
}

interface ListingDetail { listedOn: string; name?: string | null; lockDate: string; firstDayTurnover?: number; signalClose?: number | null; reason?: string }
const detailOf = (row: { detail: unknown }) => (row.detail ?? {}) as ListingDetail

export interface ListingRun { asOf: string | null; listed: string[]; signals: string[]; opened: number; closed: string[]; sellTomorrow: string[]; problem?: string }

/**
 * One run, on the latest session in the price table (or `asOf`). A listing
 * gives its signal on one session only, so a missed evening is made up by
 * replaying that session. Safe to run more than once.
 */
export async function runListingWatch(opts: { asOf?: string; notify?: boolean } = {}): Promise<ListingRun> {
  const run: ListingRun = { asOf: null, listed: [], signals: [], opened: 0, closed: [], sellTomorrow: [] }
  try {
    const asOf = opts.asOf ?? (await dataFreshness()).latestDate
    if (!asOf) return run
    run.asOf = asOf

    // Record new listings first. If NSE's list cannot be read, tonight's are recorded on a later night
    run.listed = await storeNewListings(asOf).catch(error => { logger.warn('New listings not recorded', { error: firstLine(error) }); return [] })

    // New signals: listings whose third session after the 30-day date is this one
    const listings = await recentListings(asOf, 60)
    const recent = await sessionsSince(addDays(asOf, -70), asOf)
    const due = listings.filter(l => bounceSignalDate(recent.filter(d => d >= l.listedOn), l.listedOn) === asOf)
    if (due.length) {
      const closes = new Map((await db.select({ symbol: dailyBars.symbol, close: dailyBars.close }).from(dailyBars)
        .where(and(inArray(dailyBars.symbol, due.map(l => l.symbol)), eq(dailyBars.date, asOf)))).map(r => [r.symbol, r.close]))
      await db.insert(positionalTrades).values(due.map(l => ({
        signal: LISTING_SIGNAL, symbol: l.symbol, signalDate: asOf, status: 'new',
        detail: { listedOn: l.listedOn, name: l.name, lockDate: lockInDate(l.listedOn, LOCK_IN_DAYS[0]), firstDayTurnover: l.firstDayTurnover, signalClose: closes.get(l.symbol) ?? null } satisfies ListingDetail,
      }))).onConflictDoNothing()
    }

    const live = await db.select().from(positionalTrades).where(and(eq(positionalTrades.signal, LISTING_SIGNAL), inArray(positionalTrades.status, ['new', 'open'])))
    if (!live.length) return run
    const earliest = live.map(t => t.signalDate).sort()[0]
    const sessions = await sessionsSince(earliest, asOf)
    const prices = await db.select({ symbol: dailyBars.symbol, date: dailyBars.date, close: dailyBars.close }).from(dailyBars)
      .where(and(inArray(dailyBars.symbol, [...new Set(live.map(t => t.symbol))]), gte(dailyBars.date, earliest), lte(dailyBars.date, asOf)))
    const closeOn = new Map(prices.map(p => [`${p.symbol}|${p.date}`, p.close]))
    const fresh: typeof live = []
    for (const t of live) {
      if (t.status === 'new') {
        if (t.signalDate === asOf) { fresh.push(t); run.signals.push(t.symbol); continue }
        const entryDate = sessions.find(d => d > t.signalDate)
        if (!entryDate) continue
        const close = closeOn.get(`${t.symbol}|${entryDate}`)
        await db.update(positionalTrades)
          .set(close ? { status: 'open', entryDate, entryPrice: close } : { status: 'skipped', entryDate, detail: { ...detailOf(t), reason: 'no price on the entry day' } })
          .where(eq(positionalTrades.id, t.id))
        if (!close) continue
        run.opened++
        t.status = 'open'; t.entryDate = entryDate; t.entryPrice = close
      }
      const exitDate = bounceExitDate(sessions, t.entryDate!)
      if (exitDate) {
        // Both closes are read now, so a price adjustment made while the trade was open cannot distort the gain
        const entryClose = closeOn.get(`${t.symbol}|${t.entryDate}`), exitClose = closeOn.get(`${t.symbol}|${exitDate}`)
        if (!entryClose || !exitClose) {
          await db.update(positionalTrades).set({ status: 'skipped', detail: { ...detailOf(t), reason: 'no price on the sell day' } }).where(eq(positionalTrades.id, t.id))
          continue
        }
        const entryPrice = t.entryPrice ?? entryClose, exitPrice = entryPrice * exitClose / entryClose
        await db.update(positionalTrades).set({ status: 'closed', exitDate, exitPrice, netPct: netPct(entryPrice, exitPrice) }).where(eq(positionalTrades.id, t.id))
        run.closed.push(t.symbol)
      } else if (bounceSessionsHeld(sessions, t.entryDate!, asOf) === BOUNCE_HOLD_SESSIONS - 1) {
        run.sellTomorrow.push(t.symbol)
      }
    }
    if (opts.notify !== false && (fresh.length || run.sellTomorrow.length)) {
      await notify(run, fresh.map(t => ({ symbol: t.symbol, ...detailOf(t) }))).catch(error => logger.error('Listing message failed', { error: firstLine(error) }))
    }
  } catch (error) {
    run.problem = firstLine(error)
    logger.error('Listing watch failed', { error: run.problem })
  }
  logger.info('Listing watch', { ...run })
  return run
}

async function notify(run: ListingRun, fresh: Array<{ symbol: string } & ListingDetail>): Promise<void> {
  const rupees = (n: number) => `Rs ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
  const safe = (s: string) => s.replace(/[<>&]/g, ' ')
  const lines: string[] = []
  for (const f of fresh) {
    lines.push(
      `<b>PAPER BUY ${safe(f.symbol)}</b> (new listing, past its 30-day date)`,
      `Why: it listed on ${f.listedOn}. Early investors could sell from ${f.lockDate}, and that selling is usually done by now.`,
      `Entry: next session, in the last half hour (after 3 pm).${f.signalClose ? ` Last close ${rupees(f.signalClose)}.` : ''}`,
      `Exit: sell in the last half hour ${BOUNCE_HOLD_SESSIONS} sessions after the buy.`,
      'Stop: none in the tested rule.', '')
  }
  for (const symbol of run.sellTomorrow) lines.push(`<b>SELL ${safe(symbol)} next session, in the last half hour</b>: its ${BOUNCE_HOLD_SESSIONS} sessions are up.`, '')
  lines.push('This rule is weak and on paper only. In testing it beat the average stock by about 2.3% a trade over 543 listings, but only 52% of trades made money. The app places no orders.')
  for (const a of await adminTelegram()) await sendTelegramMessage(a.token, a.chat, lines.join('\n'))
}

export interface ListingRow {
  symbol: string; name: string | null; status: string; signalDate: string
  listedOn: string; lockDate: string; signalClose: number | null
  entryDate: string | null; entryPrice: number | null
  lastPrice: number | null; movePct: number | null
  /** Sessions held so far; 0 on the buy day. */
  sessionsHeld: number | null
  /** About when the sell day falls. */
  sellAbout: string
  exitDate: string | null; exitPrice: number | null; netPct: number | null
}

export interface ListingAvoid extends ListingWarning { symbol: string; name: string | null; listedOn: string }

export interface ListingView {
  asOf: string | null
  holdSessions: number
  /** New listings with a lock-in date coming: not to be bought now. */
  avoid: ListingAvoid[]
  /** Signal at the last close: buy next session. */
  fresh: ListingRow[]
  open: ListingRow[]
  closed: ListingRow[]
  tally: { trades: number; wins: number; avgNetPct: number }
}

/** Everything the Signals tab shows for new listings. Null when they cannot be read. */
export async function listingView(client: BrokerClient | null, today: string = istToday()): Promise<ListingView | null> {
  try {
    const { latestDate } = await dataFreshness()
    const rows = await db.select().from(positionalTrades)
      .where(and(eq(positionalTrades.signal, LISTING_SIGNAL), inArray(positionalTrades.status, ['new', 'open', 'closed']), gt(positionalTrades.signalDate, addDays(latestDate ?? '2026-01-01', -400))))
      .orderBy(desc(positionalTrades.signalDate), asc(positionalTrades.symbol))
    const live = rows.filter(r => r.status !== 'closed')
    const quotes = live.length ? await liveQuotes([...new Set(live.map(r => r.symbol))], client) : null
    const earliest = live.map(r => r.entryDate).filter(Boolean).sort()[0]
    const sessions = earliest && latestDate ? await sessionsSince(earliest, latestDate) : []
    const changes = await priceChanges(live)
    const row = (r: typeof rows[number]): ListingRow => {
      const d = detailOf(r), lastPrice = quotes?.quotes[r.symbol]?.price ?? null
      // A bonus or split since the buy rescales the buy price
      const entryPrice = r.status === 'open' ? entryNow(r, changes) : r.entryPrice
      return {
        symbol: r.symbol, name: d.name ?? null, status: r.status, signalDate: r.signalDate, listedOn: d.listedOn, lockDate: d.lockDate, signalClose: d.signalClose ?? null,
        entryDate: r.entryDate, entryPrice, lastPrice,
        movePct: r.status === 'open' && entryPrice && lastPrice ? (lastPrice / entryPrice - 1) * 100 : null,
        sessionsHeld: r.status === 'open' && r.entryDate && latestDate ? bounceSessionsHeld(sessions, r.entryDate, latestDate) : null,
        sellAbout: roughDateAfter(r.entryDate ?? nextWeekday(r.signalDate), BOUNCE_HOLD_SESSIONS),
        exitDate: r.exitDate, exitPrice: r.exitPrice, netPct: r.netPct,
      }
    }
    const avoid: ListingAvoid[] = []
    for (const l of latestDate ? await recentListings(latestDate, 100) : []) {
      const w = listingWarning(l.listedOn, today)
      if (w) avoid.push({ ...w, symbol: l.symbol, name: l.name, listedOn: l.listedOn })
    }
    avoid.sort((a, b) => a.lockDate.localeCompare(b.lockDate) || a.symbol.localeCompare(b.symbol))
    const closed = rows.filter(r => r.status === 'closed'), nets = closed.map(r => r.netPct ?? 0)
    return {
      asOf: latestDate, holdSessions: BOUNCE_HOLD_SESSIONS, avoid,
      fresh: rows.filter(r => r.status === 'new').map(row), open: rows.filter(r => r.status === 'open').map(row), closed: closed.slice(0, 50).map(row),
      tally: { trades: nets.length, wins: nets.filter(n => n > 0).length, avgNetPct: nets.length ? nets.reduce((a, b) => a + b, 0) / nets.length : 0 },
    }
  } catch (error) {
    logger.warn('New listings could not be read', { error: firstLine(error) })
    return null
  }
}
