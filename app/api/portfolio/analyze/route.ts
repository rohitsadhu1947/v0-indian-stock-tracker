/**
 * Portfolio Analysis API
 *
 * POST /api/portfolio/analyze
 *   Body: { positions: PortfolioPosition[] }
 *   Returns: PortfolioAnalysisReport
 *
 * GET /api/portfolio/analyze
 *   Reads the user's holdings at Zerodha (read only) and analyzes them
 */

import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUserIdCompat } from '@/lib/multi-user-auth'
import { analyzePortfolio, type PortfolioPosition } from '@/lib/portfolio-analyst'
import logger from '@/lib/logger'
import { brokerHoldings } from '@/lib/portfolio/live'
import { holdingsToPositions } from '@/lib/portfolio/holdings-report'
import { brokerClientFor } from '../../model-portfolio/_shared'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * GET — Analyze the shares the user holds at Zerodha
 */
export async function GET(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserIdCompat()

    if (!userId) {
      return NextResponse.json({ success: false, error: 'Not authenticated' }, { status: 401 })
    }

    // The shares the user really holds at Zerodha. Read only: nothing here places an order.
    const client = await brokerClientFor(userId)
    if (!client) {
      return NextResponse.json({ success: false, notConnected: true, error: 'Zerodha is not connected. Connect it, or paste your holdings.' })
    }
    const held = await brokerHoldings(client)
    if (!held) {
      return NextResponse.json({ success: false, error: 'Zerodha did not send your holdings. Try again, or reconnect.' })
    }
    const portfolioPositions = holdingsToPositions(held)
    if (portfolioPositions.length === 0) {
      return NextResponse.json({ success: false, error: 'There are no shares in your Zerodha account.', positions: [] })
    }

    const report = await analyzePortfolio(portfolioPositions, String(userId))

    return NextResponse.json({ success: true, report })
  } catch (error) {
    logger.error('Portfolio analysis failed', { error: (error as Error).message })
    return NextResponse.json({
      success: false,
      error: `Analysis failed: ${(error as Error).message}`,
    }, { status: 500 })
  }
}

/**
 * POST — Analyze provided positions (for custom/manual portfolios)
 */
export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserIdCompat()

    if (!userId) {
      return NextResponse.json({ success: false, error: 'Not authenticated' }, { status: 401 })
    }

    const body = await request.json()
    const { positions: inputPositions } = body

    if (!inputPositions || !Array.isArray(inputPositions) || inputPositions.length === 0) {
      return NextResponse.json({
        success: false,
        error: 'Provide positions array with symbol, entryPrice, quantity, positionType',
      }, { status: 400 })
    }

    // Validate and normalize positions
    const portfolioPositions: PortfolioPosition[] = inputPositions.map((p: any, i: number) => ({
      id: p.id ?? i + 1,
      symbol: (p.symbol || '').toUpperCase(),
      exchange: p.exchange || 'NSE',
      entryPrice: Number(p.entryPrice) || 0,
      currentPrice: p.currentPrice ? Number(p.currentPrice) : null,
      quantity: Number(p.quantity) || 0,
      positionType: p.positionType === 'SELL' ? 'SELL' : 'BUY',
      stopLoss: p.stopLoss ? Number(p.stopLoss) : null,
      target: p.target ? Number(p.target) : null,
      pnl: p.pnl ? Number(p.pnl) : null,
      pnlPercent: p.pnlPercent ? Number(p.pnlPercent) : null,
      status: p.status || 'open',
      entryTime: p.entryTime || new Date().toISOString(),
      strategy: p.strategy || null,
    }))

    const invalid = portfolioPositions.filter(p => !p.symbol || !p.entryPrice || !p.quantity)
    if (invalid.length > 0) {
      return NextResponse.json({
        success: false,
        error: `Invalid positions: ${invalid.map(p => p.symbol || 'empty').join(', ')}. Each needs symbol, entryPrice, quantity.`,
      }, { status: 400 })
    }

    const report = await analyzePortfolio(portfolioPositions, String(userId))

    return NextResponse.json({ success: true, report })
  } catch (error) {
    logger.error('Portfolio analysis (POST) failed', { error: (error as Error).message })
    return NextResponse.json({
      success: false,
      error: `Analysis failed: ${(error as Error).message}`,
    }, { status: 500 })
  }
}
