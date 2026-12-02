/**
 * Loads company dates from sources the app can reach: NSE's latest daily
 * bundle (the same file the nightly update reads) and the dates the nightly
 * update has already stored. The NSE website's own calendar address blocks
 * servers, which is why the page used to be empty.
 */
import { gte } from 'drizzle-orm'
import { db } from '@/db'
import { corporateActions, resultsDates, securities } from '@/db/schema'
import type { CorporateEvent } from '@/lib/event-calendar'
import { extractPrBundle, fetchArchiveFile, prBundleUrl } from '@/lib/market-data/nse-archive'
import { parseBoardMeetings, parseCorporateActionsFile, type BoardMeeting, type CorporateActionRow } from '@/lib/market-data/nse-parse'
import { istDate } from '@/lib/portfolio/data'
import { meetingNames, upcomingEvents } from './core'

/** The most recent daily bundle NSE has published, looking back a week from today. */
async function latestBundle(today: string): Promise<{ date: string; actions: CorporateActionRow[]; meetings: BoardMeeting[]; names: Map<string, string> } | null> {
  const d = new Date(today + 'T00:00:00Z')
  for (let back = 0; back < 7; back++) {
    const date = d.toISOString().slice(0, 10)
    const day = d.getUTCDay()
    d.setUTCDate(d.getUTCDate() - 1)
    if (day === 0 || day === 6) continue
    const zip = await fetchArchiveFile(prBundleUrl(date), 15000)
    if (!zip) continue
    const bundle = extractPrBundle(zip)
    return { date, actions: bundle.bc ? parseCorporateActionsFile(bundle.bc) : [], meetings: bundle.bm ? parseBoardMeetings(bundle.bm) : [], names: bundle.bm ? meetingNames(bundle.bm) : new Map() }
  }
  return null
}

export interface CompanyDates { events: CorporateEvent[]; source: string | null }

export async function loadCompanyDates(today: string = istDate()): Promise<CompanyDates> {
  const [bundle, storedActions, storedResults, names] = await Promise.all([
    latestBundle(today).catch(() => null),
    db.select({ symbol: corporateActions.symbol, exDate: corporateActions.exDate, purposes: corporateActions.purposes }).from(corporateActions).where(gte(corporateActions.exDate, today)).catch(() => []),
    db.select().from(resultsDates).where(gte(resultsDates.date, today)).catch(() => []),
    db.select({ symbol: securities.symbol, name: securities.name }).from(securities).catch(() => []),
  ])
  const actions: CorporateActionRow[] = [
    ...(bundle?.actions ?? []),
    ...storedActions.flatMap(a => a.purposes.map(purpose => ({ symbol: a.symbol, exDate: String(a.exDate), purpose }))),
  ]
  const meetings: BoardMeeting[] = [...(bundle?.meetings ?? []), ...storedResults.map(r => ({ symbol: r.symbol, date: String(r.date), results: true }))]
  // The meetings file carries full names; the stored list fills in the rest
  const nameOf = new Map<string, string>([...names.filter(n => n.name).map(n => [n.symbol, n.name as string] as [string, string]), ...(bundle?.names ?? [])])
  const events = upcomingEvents({ actions, meetings, names: nameOf, today })
  const source = bundle ? `NSE daily file of ${new Date(bundle.date + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}` : events.length ? 'dates saved by the nightly update' : null
  return { events, source }
}
