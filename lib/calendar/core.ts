/**
 * Company dates for the Dates page, built from NSE's daily files: the
 * corporate actions list (dividends, splits, bonuses, rights) and the board
 * meetings list (results). Pure functions: no fetching.
 */
import type { CorporateEvent, EventType } from '@/lib/event-calendar'
import { parseCorporateAction } from '@/lib/market-data/corporate-actions'
import type { BoardMeeting, CorporateActionRow } from '@/lib/market-data/nse-parse'

const SOURCE = 'NSE daily files'

/** "Each share becomes 5" for a split from a face value of 10 to 2. */
function splitWords(from: number, to: number): string {
  const pieces = from / to
  if (to < from && Number.isInteger(pieces)) return `Each share becomes ${pieces}`
  return `Face value changes from ₹${from} to ₹${to}`
}

/** Company names from the board meetings file: "Company Name    SYMBOL : DD-MON-YYYY : purpose". */
export function meetingNames(text: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^(.+?)\s+(\S+)\s*:\s*\d{2}-[A-Za-z]{3}-\d{4}\s*:/)
    if (m && m[1].trim() && !/^COMPANY NAME/i.test(m[1])) out.set(m[2], m[1].trim())
  }
  return out
}

/** One corporate action as an event. Null when the text is not about shares (interest on bonds and the like). */
export function actionEvent(row: CorporateActionRow, name: string | undefined, now: Date): CorporateEvent | null {
  const parsed = parseCorporateAction(row.purpose)
  let eventType: EventType, details: CorporateEvent['details'], impact: CorporateEvent['impact'] = 'MEDIUM'
  if (parsed.split) {
    eventType = 'SPLIT'
    details = { ratio: `₹${parsed.split.from} to ₹${parsed.split.to} face value`, exDate: row.exDate, description: splitWords(parsed.split.from, parsed.split.to) }
  } else if (parsed.bonus) {
    eventType = 'BONUS'
    details = { ratio: `${parsed.bonus.newShares}:${parsed.bonus.perHeld}`, exDate: row.exDate, description: `${parsed.bonus.newShares} free ${parsed.bonus.newShares === 1 ? 'share' : 'shares'} for every ${parsed.bonus.perHeld} you hold` }
  } else if (parsed.rights) {
    eventType = 'RIGHTS'
    details = { ratio: `${parsed.rights.newShares}:${parsed.rights.perHeld}`, exDate: row.exDate, description: `You can buy ${parsed.rights.newShares} new for every ${parsed.rights.perHeld} you hold` }
  } else if (parsed.dividend) {
    eventType = 'DIVIDEND'
    const amount = parsed.dividend.amount
    details = { dividendAmount: amount ?? undefined, exDate: row.exDate, description: amount ? `₹${amount} a share` : '' }
    impact = 'LOW'
  } else if (parsed.restructure) {
    eventType = 'OTHER'
    details = { exDate: row.exDate, description: row.purpose }
  } else {
    return null
  }
  return { id: `nse-${row.symbol}-${row.exDate}-${eventType}`, symbol: row.symbol, companyName: name ?? row.symbol, eventType, eventDate: row.exDate, details, impact, source: SOURCE, createdAt: now, updatedAt: now }
}

/** A board meeting as an event: results when it is called to approve them, otherwise a plain meeting. */
export function meetingEvent(m: BoardMeeting, name: string | undefined, now: Date): CorporateEvent {
  const eventType: EventType = m.results ? 'EARNINGS' : 'BOARD_MEETING'
  return {
    id: `nse-${m.symbol}-${m.date}-${eventType}`, symbol: m.symbol, companyName: name ?? m.symbol, eventType, eventDate: m.date,
    details: {}, impact: m.results ? 'HIGH' : 'LOW', source: SOURCE, createdAt: now, updatedAt: now,
  }
}

/**
 * Every event from `today` on, earliest first, one per company, date and kind.
 * Dates more than `daysAhead` away are left out.
 */
export function upcomingEvents(input: {
  actions: readonly CorporateActionRow[]
  meetings: readonly BoardMeeting[]
  names?: ReadonlyMap<string, string>
  today: string
  daysAhead?: number
  now?: Date
}): CorporateEvent[] {
  const now = input.now ?? new Date()
  const last = new Date(input.today + 'T00:00:00Z')
  last.setUTCDate(last.getUTCDate() + (input.daysAhead ?? 60))
  const until = last.toISOString().slice(0, 10)
  const inRange = (d: string) => d >= input.today && d <= until
  const byId = new Map<string, CorporateEvent>()
  for (const row of input.actions) {
    if (!inRange(row.exDate)) continue
    const e = actionEvent(row, input.names?.get(row.symbol), now)
    if (e && !byId.has(e.id)) byId.set(e.id, e)
  }
  for (const m of input.meetings) {
    if (!inRange(m.date)) continue
    const e = meetingEvent(m, input.names?.get(m.symbol), now)
    // A meeting listed once as results and once without stays as results
    if (e.eventType === 'EARNINGS') byId.delete(`nse-${m.symbol}-${m.date}-BOARD_MEETING`)
    else if (byId.has(`nse-${m.symbol}-${m.date}-EARNINGS`)) continue
    if (!byId.has(e.id)) byId.set(e.id, e)
  }
  return [...byId.values()].sort((a, b) => a.eventDate.localeCompare(b.eventDate) || a.symbol.localeCompare(b.symbol))
}
