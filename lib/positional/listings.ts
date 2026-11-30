/**
 * New listings and their lock-in dates. Pure functions.
 *
 * Early investors in a new listing may first sell about 30 and 90 days after
 * it lists. In testing (research/results/three-ideas.json, 543 listings since
 * 2011) the stock lagged the average stock by about 1.6% in the 5 sessions
 * before each date. Bought 3 sessions after the 30-day date and held 20
 * sessions, it beat the average stock by 2.3%, but only 52% of trades made
 * money. So the dip is a warning and the bounce is tracked on paper only.
 *
 * A listing is a stock whose first session in the price table is its date of
 * listing in NSE's list of shares, with Rs 20 crore or more traded that day.
 * The price table alone is not enough: a thinly traded old stock first enters
 * it on a busy day. A company listed through a demerger still counts and has
 * no lock-in; the test had the same mix.
 */
import { nextWeekday, weekdaysBetween } from './splits'

export const LISTING_SIGNAL = 'listing-bounce'
/** The record of each confirmed new listing, kept in the same table as the paper trades. */
export const LISTING_RECORD = 'new-listing'
/** Rupees traded on the first day for a listing to count, as tested. */
export const MIN_FIRST_DAY_TURNOVER = 20e7
/** Calendar days after listing when early investors may first sell. */
export const LOCK_IN_DAYS = [30, 90] as const
/** Sessions before a lock-in date in which the stock lagged in testing. */
export const AVOID_SESSIONS = 5
/** The bounce is bought this many sessions after the first session on or past the 30-day date. */
export const BOUNCE_WAIT_SESSIONS = 3
/** Sessions held after the buy. */
export const BOUNCE_HOLD_SESSIONS = 20

const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

/** Listing dates from NSE's list of shares: `SYMBOL,NAME,SERIES,06-OCT-2008,...`. A name may hold commas, so the date is found by its shape. */
export function parseListingDates(csv: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const line of csv.split(/\r?\n/).slice(1)) {
    const symbol = line.split(',')[0]?.trim()
    const m = line.match(/,(\d{2})-([A-Za-z]{3})-(\d{4}),/)
    const month = m ? MONTHS.indexOf(m[2].toUpperCase()) : -1
    if (symbol && m && month >= 0) out.set(symbol, `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[1]}`)
  }
  return out
}

/** The first weekday on or after a lock-in date. Holidays are not known in advance, so they count as weekdays. */
export function lockInDate(listedOn: string, days: number): string {
  return nextWeekday(addDays(listedOn, days - 1))
}

export interface ListingWarning {
  /** 30 or 90: which lock-in date is coming. */
  days: number
  /** The first weekday early investors may sell. */
  lockDate: string
  /** now: inside the 5 sessions before the date. soon: they begin within 5 more sessions. */
  phase: 'now' | 'soon'
}

/** The warning on a stock listed on `listedOn`, or null when no lock-in date is near. */
export function listingWarning(listedOn: string, today: string): ListingWarning | null {
  for (const days of LOCK_IN_DAYS) {
    const lockDate = lockInDate(listedOn, days)
    if (today >= lockDate) continue
    // Buying at today's close holds the stock through the sessions strictly between today and the date, and the date's eve
    const sessionsLeft = weekdaysBetween(today, lockDate)
    if (sessionsLeft <= AVOID_SESSIONS) return { days, lockDate, phase: 'now' }
    return sessionsLeft <= AVOID_SESSIONS * 2 ? { days, lockDate, phase: 'soon' } : null
  }
  return null
}

/**
 * The session whose close gives the bounce signal: the buy is the session
 * after. `sessions` are market sessions, oldest first, reaching back to the
 * listing. Null until that session has happened.
 */
export function bounceSignalDate(sessions: readonly string[], listedOn: string): string | null {
  const first = sessions.findIndex(d => d >= addDays(listedOn, LOCK_IN_DAYS[0]))
  return first < 0 ? null : sessions[first + BOUNCE_WAIT_SESSIONS - 1] ?? null
}

/** Sessions held so far: 0 on the buy day. Null when the buy day is not in the list. */
export function bounceSessionsHeld(sessions: readonly string[], entryDate: string, asOf: string): number | null {
  const from = sessions.indexOf(entryDate)
  if (from < 0) return null
  return sessions.filter(d => d > entryDate && d <= asOf).length
}

/** The session to sell on, once it has happened. */
export function bounceExitDate(sessions: readonly string[], entryDate: string): string | null {
  const from = sessions.indexOf(entryDate)
  return from < 0 ? null : sessions[from + BOUNCE_HOLD_SESSIONS] ?? null
}

const shortDate = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** One line for the page. */
export function listingWarningText(w: ListingWarning): string {
  return w.phase === 'now'
    ? `Early investors can sell from ${shortDate(w.lockDate)}, ${w.days} days after listing. Do not buy before then.`
    : `Early investors can sell from ${shortDate(w.lockDate)}, ${w.days} days after listing. The weak week before it starts soon.`
}
