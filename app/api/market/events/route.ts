/**
 * Corporate Events Calendar API
 * GET /api/market/events
 * GET /api/market/events?symbol=RELIANCE
 * GET /api/market/events?watchlist=RELIANCE,TCS,INFY
 * 
 * Fetches corporate events: earnings, dividends, splits, AGMs
 */

import { NextRequest, NextResponse } from 'next/server'
import {
  categorizeEvents,
  filterWatchlistEvents,
  getTodayAlerts,
  getEventEmoji,
  getEventColor,
  type CorporateEvent
} from '@/lib/event-calendar'
import { getAuthenticatedUserIdCompat } from '@/lib/multi-user-auth'
import { loadCompanyDates } from '@/lib/calendar/service'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// Cache for 1 hour (corporate events don't change frequently)
let cachedEvents: CorporateEvent[] | null = null
let cacheTimestamp: number = 0
const CACHE_DURATION = 60 * 60 * 1000


export async function GET(request: NextRequest) {
  const userId = await getAuthenticatedUserIdCompat()
  if (!userId) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  try {
    console.log('\n📅 === EVENT CALENDAR API CALLED ===')
    
    const searchParams = request.nextUrl.searchParams
    const symbol = searchParams.get('symbol')
    const watchlist = searchParams.get('watchlist')
    const refresh = searchParams.get('refresh') === 'true'
    
    // Check cache (unless refresh requested)
    const now = Date.now()
    if (!refresh && cachedEvents && (now - cacheTimestamp) < CACHE_DURATION) {
      console.log('✅ Using cached event data')
      let events = cachedEvents
      
      // Filter if needed
      if (symbol) {
        events = events.filter(e => e.symbol === symbol.toUpperCase())
      }
      if (watchlist) {
        const symbols = watchlist.split(',').map(s => s.trim().toUpperCase())
        events = filterWatchlistEvents(events, symbols)
      }
      
      const categorized = categorizeEvents(events)
      return NextResponse.json({
        success: true,
        cached: true,
        ...categorized,
        todayAlerts: getTodayAlerts(events)
      })
    }
    
    // NSE's daily files plus the dates the nightly update has stored. Real data only: never invent events.
    const loaded = await loadCompanyDates()
    let allEvents = loaded.events
    const hasRealData = allEvents.length > 0

    // Remove duplicates by symbol + date + type
    const seen = new Set<string>()
    allEvents = allEvents.filter(e => {
      const key = `${e.symbol}-${e.eventDate}-${e.eventType}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    
    // Sort by date
    allEvents.sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime())
    
    // Update cache (skip caching an empty result so the next request retries NSE)
    if (hasRealData) {
      cachedEvents = allEvents
      cacheTimestamp = now
    }
    
    console.log(`✅ Total events: ${allEvents.length}`)
    
    // Filter if requested
    let filteredEvents = allEvents
    if (symbol) {
      filteredEvents = allEvents.filter(e => e.symbol === symbol.toUpperCase())
    }
    if (watchlist) {
      const symbols = watchlist.split(',').map(s => s.trim().toUpperCase())
      filteredEvents = filterWatchlistEvents(allEvents, symbols)
    }
    
    // Categorize
    const categorized = categorizeEvents(filteredEvents)
    
    // Add enriched data for UI
    const enrichedEvents = filteredEvents.map(e => ({
      ...e,
      emoji: getEventEmoji(e.eventType),
      color: getEventColor(e.eventType)
    }))
    
    return NextResponse.json({
      success: true,
      cached: false,
      
      // Categorized views
      ...categorized,
      
      // All events (enriched)
      allEvents: enrichedEvents,
      
      // Today's important alerts
      todayAlerts: getTodayAlerts(filteredEvents),
      
      // Metadata
      totalEvents: filteredEvents.length,
      dataSource: loaded.source ?? 'Unavailable (NSE returned no events)'
    })
    
  } catch (error: any) {
    console.error('❌ Event calendar error:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to fetch corporate events',
      details: error.message
    }, { status: 500 })
  }
}
