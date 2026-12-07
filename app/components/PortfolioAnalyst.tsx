'use client'

import React, { useState, useCallback } from 'react'
import { plainWords } from '@/lib/today/plain'
import { More, Stat, Table, rupees, signedPct, toneOf } from './vt'

interface StockAnalysis {
  symbol: string
  exchange: string
  sector: string
  industry: string
  entryPrice: number
  currentPrice: number
  hasLivePrice?: boolean
  quantity: number
  positionType: 'BUY' | 'SELL'
  unrealizedPnl: number
  unrealizedPnlPercent: number
  holdingDays: number
  verdict: string
  verdictConfidence: number
  verdictReasoning: string
  timeline: string
  scores: {
    technical: number
    macro: number
    geopolitical: number
    sector: number
    institutional: number
    overall: number
  }
  technicalAnalysis: {
    trend: string
    rsi: number | null
    volumeSignal: string
    smaAlignment: string
    priceVsSma20: number | null
    keyLevels: { support: number; resistance: number } | null
    summary: string
  }
  macroAnalysis: {
    score: number
    factors: string[]
    tailwinds: string[]
    headwinds: string[]
    summary: string
  }
  geopoliticalAnalysis: {
    impactScore: number
    relevantEvents: string[]
    warnings: string[]
    summary: string
  }
  sectorAnalysis: {
    sectorTrend: string
    peerComparison: string
    rotationSignal: string
    macroFactors: string[]
    summary: string
  }
  institutionalAnalysis: {
    fiiStance: string
    diiStance: string
    flowImpact: string
    summary: string
  }
  defensiveActions: Array<{
    action: string
    urgency: string
    detail: string
  }>
  riskScore: number
  maxDrawdownEstimate: number
  suggestedStopLoss: number
  suggestedTarget: number
  bullCase: string[]
  bearCase: string[]
  catalysts: string[]
  derivativesAnalysis?: {
    available: boolean
    reason?: string
    expiry: string
    putCallRatio: number
    volumePCR: number
    totalCallOI: number
    totalPutOI: number
    maxPainStrike: number | null
    highestCallOIStrike: number | null
    highestPutOIStrike: number | null
    sentiment: string
    sentimentScore: number
    interpretation: string
    signals: string[]
    topCalls: { strike: number; oi: number }[]
    topPuts: { strike: number; oi: number }[]
  } | null
  insiderAnalysis?: {
    available: boolean
    score: number
    sentiment: string
    signals: string[]
    netBuyValue: number
    uniqueBuyers: number
    uniqueSellers: number
    promoterActivity: string
    recentTrades: { name: string; tradeType: string; value: number; date: string; category: string }[]
  } | null
  deliveryAnalysis?: {
    available: boolean
    currentDeliveryPct: number
    avgDeliveryPct5d: number
    avgDeliveryPct20d: number
    deliveryTrend: string
    pattern: string
    score: number
    signals: string[]
  } | null
  intelligence?: {
    recommendation: string | null
    recommendationConviction: number
    thesis: string
    macroTailwinds: string[]
    macroHeadwinds: string[]
    secondOrderEffects: string[]
    geoContext: string[]
    newsHeadlines: string[]
    newsSentiment: number | null
    newsSentimentFactors: string[]
    newsRisks: string[]
    newsOpportunities: string[]
    tradePlan: string
  }
}

interface PortfolioReport {
  generatedAt: string
  totalPositions: number
  totalInvested: number
  totalCurrentValue: number
  totalPnl: number
  totalPnlPercent: number
  portfolioRiskScore: number
  concentrationRisk: string
  sectorExposure: Record<string, { count: number; weight: number; verdict: string }>
  overallVerdict: string
  positions: StockAnalysis[]
  immediateActions: Array<{ action: string; urgency: string; detail: string }>
  weeklyActions: Array<{ action: string; urgency: string; detail: string }>
  marketContext: {
    regime: string
    vix: number
    vixRisk: string
    fiiStance: string
    geoRisk: string
    overallSentiment: string
  }
}

// Manual position input
interface ManualPosition {
  symbol: string
  entryPrice: string
  quantity: string
  positionType: 'BUY' | 'SELL'
  stopLoss: string
  target: string
  entryTime: string
}

const emptyPosition: ManualPosition = {
  symbol: '',
  entryPrice: '',
  quantity: '',
  positionType: 'BUY',
  stopLoss: '',
  target: '',
  entryTime: new Date().toISOString().split('T')[0],
}

export default function PortfolioAnalyst() {
  const [report, setReport] = useState<PortfolioReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expandedStock, setExpandedStock] = useState<string | null>(null)
  const [mode, setMode] = useState<'db' | 'manual' | 'paste'>('db')
  const [manualPositions, setManualPositions] = useState<ManualPosition[]>([{ ...emptyPosition }])
  const [pasteText, setPasteText] = useState('')
  const [parsedFromPaste, setParsedFromPaste] = useState<ManualPosition[]>([])
  const [parseError, setParseError] = useState<string | null>(null)
  // Which part of the report is on screen, and whether the typing form shows its extra fields
  const [view, setView] = useState<'stocks' | 'sectors' | 'market'>('stocks')
  const [moreFields, setMoreFields] = useState(false)

  const [notConnected, setNotConnected] = useState(false)

  const analyzeFromDB = useCallback(async () => {
    setLoading(true)
    setError(null)
    setNotConnected(false)
    try {
      const res = await fetch('/api/portfolio/analyze')
      const data = await res.json()
      if (data.success) {
        setReport(data.report)
      } else {
        setNotConnected(!!data.notConnected)
        setError(data.error || 'The report could not be made. Try again.')
      }
    } catch (err) {
      setError('Could not reach the app. Try again.')
    } finally {
      setLoading(false)
    }
  }, [])

  const analyzeManual = useCallback(async () => {
    const valid = manualPositions.filter(p => p.symbol && p.entryPrice && p.quantity)
    if (valid.length === 0) {
      setError('Add one holding first: stock, shares and the price you paid.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/portfolio/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          positions: valid.map(p => ({
            symbol: p.symbol.toUpperCase(),
            entryPrice: parseFloat(p.entryPrice),
            quantity: parseInt(p.quantity),
            positionType: p.positionType,
            stopLoss: p.stopLoss ? parseFloat(p.stopLoss) : null,
            target: p.target ? parseFloat(p.target) : null,
            entryTime: p.entryTime || new Date().toISOString(),
            exchange: 'NSE',
          })),
        }),
      })
      const data = await res.json()
      if (data.success) {
        setReport(data.report)
      } else {
        setError(data.error || 'The report could not be made. Try again.')
      }
    } catch (err) {
      setError('Could not reach the app. Try again.')
    } finally {
      setLoading(false)
    }
  }, [manualPositions])

  const parsePortfolioText = useCallback((text: string) => {
    setParseError(null)
    if (!text.trim()) {
      setParsedFromPaste([])
      return
    }

    const lines = text.trim().split('\n').map(l => l.trim()).filter(Boolean)
    const positions: ManualPosition[] = []

    for (const line of lines) {
      // Skip header-like lines
      if (/^(symbol|stock|instrument|name|sr|#|scrip)/i.test(line)) continue
      if (/^[-=]+$/.test(line)) continue

      // Try tab-separated first, then multi-space, then comma
      let parts: string[]
      if (line.includes('\t')) {
        parts = line.split('\t').map(p => p.trim()).filter(Boolean)
      } else if (line.includes(',')) {
        parts = line.split(',').map(p => p.trim()).filter(Boolean)
      } else {
        parts = line.split(/\s{2,}/).map(p => p.trim()).filter(Boolean)
      }

      if (parts.length < 3) continue

      // Extract symbol: first part that looks like a stock symbol (uppercase letters, no numbers only)
      let symbol = ''
      let remaining = [...parts]
      for (let i = 0; i < parts.length; i++) {
        const cleaned = parts[i].replace(/^(NSE:|BSE:)/, '').replace(/[^A-Za-z&\-]/g, '').toUpperCase()
        if (cleaned.length >= 2 && /^[A-Z&\-]+$/.test(cleaned)) {
          symbol = cleaned
          remaining.splice(i, 1)
          break
        }
      }
      if (!symbol) continue

      // Extract numbers from remaining parts
      const nums: number[] = []
      const dates: string[] = []
      for (const p of remaining) {
        // Check if it's a date
        if (/\d{4}-\d{2}-\d{2}/.test(p) || /\d{2}[\/\-]\d{2}[\/\-]\d{2,4}/.test(p)) {
          dates.push(p)
          continue
        }
        const n = parseFloat(p.replace(/[,₹$%]/g, ''))
        if (!isNaN(n) && n > 0) nums.push(n)
      }

      if (nums.length < 2) continue

      // Heuristic: quantity is the integer, price is the decimal/larger value
      // Common formats:
      //   SYMBOL  QTY  AVG_PRICE  [LTP]  [P&L]
      //   SYMBOL  AVG_PRICE  QTY
      //   SYMBOL  QTY  AVG_PRICE  SL  TARGET
      let qty: number
      let price: number

      // If first number < 10000 and is integer-like, likely quantity
      if (nums[0] === Math.floor(nums[0]) && nums[0] < 10000 && nums.length >= 2) {
        qty = nums[0]
        price = nums[1]
      } else if (nums[1] === Math.floor(nums[1]) && nums[1] < 10000 && nums[0] > nums[1]) {
        // Price then quantity
        price = nums[0]
        qty = nums[1]
      } else {
        // Default: first = qty, second = price
        qty = Math.round(nums[0])
        price = nums[1]
      }

      const pos: ManualPosition = {
        symbol,
        entryPrice: price.toString(),
        quantity: Math.round(qty).toString(),
        positionType: 'BUY',
        stopLoss: nums.length >= 4 ? nums[3].toString() : '',
        target: nums.length >= 5 ? nums[4].toString() : '',
        entryTime: dates[0] || new Date().toISOString().split('T')[0],
      }

      // Check for SELL/SHORT indicators in the line
      if (/\b(SELL|SHORT|S)\b/i.test(line)) {
        pos.positionType = 'SELL'
      }

      positions.push(pos)
    }

    if (positions.length === 0) {
      setParseError('Could not read that. Put one holding on each line: name, shares, price.')
    }
    setParsedFromPaste(positions)
  }, [])

  const analyzePasted = useCallback(async () => {
    if (parsedFromPaste.length === 0) {
      setError('Paste your holdings first.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/portfolio/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          positions: parsedFromPaste.map(p => ({
            symbol: p.symbol.toUpperCase(),
            entryPrice: parseFloat(p.entryPrice),
            quantity: parseInt(p.quantity),
            positionType: p.positionType,
            stopLoss: p.stopLoss ? parseFloat(p.stopLoss) : null,
            target: p.target ? parseFloat(p.target) : null,
            entryTime: p.entryTime || new Date().toISOString(),
            exchange: 'NSE',
          })),
        }),
      })
      const data = await res.json()
      if (data.success) {
        setReport(data.report)
      } else {
        setError(data.error || 'The report could not be made. Try again.')
      }
    } catch (err) {
      setError('Could not reach the app. Try again.')
    } finally {
      setLoading(false)
    }
  }, [parsedFromPaste])

  const addPosition = () => setManualPositions(prev => [...prev, { ...emptyPosition }])

  const removePosition = (idx: number) => {
    setManualPositions(prev => prev.filter((_, i) => i !== idx))
  }

  const updatePosition = (idx: number, field: keyof ManualPosition, value: string) => {
    setManualPositions(prev => prev.map((p, i) => i === idx ? { ...p, [field]: value } : p))
  }


  const run = mode === 'db' ? analyzeFromDB : mode === 'paste' ? analyzePasted : analyzeManual
  const detail = report?.positions.find(p => p.symbol === expandedStock) ?? null
  const news = detail?.intelligence
  const insider = detail?.insiderAnalysis?.available ? detail.insiderAnalysis : null
  const delivery = detail?.deliveryAnalysis?.available ? detail.deliveryAnalysis : null
  const options = detail?.derivativesAnalysis?.available ? detail.derivativesAnalysis : null

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Holdings report</h1>
        <div className="vt-soft">A check-up on the shares you hold.</div>
        <div className="vt-muted vt-small">Info only. It reads your Zerodha shares and places no orders.</div>
      </section>

      <section className="vt-stack" aria-label="Your holdings">
        <div className="vt-chips" role="group" aria-label="Choose where the holdings come from">
          {MODES.map(m => (
            <button key={m.id} className="vt-chip" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{m.label}</button>
          ))}
        </div>

        {mode === 'paste' && (
          <div className="vt-card vt-stack">
            <div className="vt-soft">One holding on each line: name, shares, price you paid.</div>
            <textarea
              aria-label="Holdings to paste"
              value={pasteText}
              onChange={e => {
                setPasteText(e.target.value)
                parsePortfolioText(e.target.value)
              }}
              placeholder={`ITC, 500, 349\nRELIANCE, 10, 1250.50\nHDFCBANK, 50, 1620`}
              style={{ width: '100%', minHeight: 140, fontFamily: 'var(--vt-mono)', fontSize: 13, resize: 'vertical' }}
            />
            <More summary="More">
              Use commas, tabs or two spaces between the parts. You can add a buy date like 2025-01-15.
              Write SHORT on a line for a stock you sold short.
            </More>
            {parseError && <div className="error">{parseError}</div>}
            {parsedFromPaste.length > 0 && (
              <div className="vt-stack" style={{ gap: 8 }}>
                <h3 className="vt-sub">We read {parsedFromPaste.length} holding{parsedFromPaste.length > 1 ? 's' : ''}</h3>
                <Table
                  head={['Stock', 'Shares', 'Bought at', 'Bought on']} numeric={[1, 2]} keys={parsedFromPaste.map((p, i) => `${p.symbol}-${i}`)}
                  rows={parsedFromPaste.map(p => [
                    <span key="s"><b>{p.symbol}</b>{p.positionType === 'SELL' ? ' (sold short)' : ''}</span>, p.quantity, rupees(parseFloat(p.entryPrice)),
                    <span key="d" className="vt-muted">{p.entryTime}</span>,
                  ])}
                />
              </div>
            )}
          </div>
        )}

        {mode === 'manual' && (
          <div className="vt-card vt-stack">
            {manualPositions.map((pos, idx) => (
              <div key={idx} className={idx > 0 ? 'vt-divider' : undefined} style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
                <label className="vt-field">Stock
                  <input type="text" value={pos.symbol} onChange={e => updatePosition(idx, 'symbol', e.target.value)} placeholder="RELIANCE" />
                </label>
                <label className="vt-field">Shares
                  <input type="number" value={pos.quantity} onChange={e => updatePosition(idx, 'quantity', e.target.value)} placeholder="10" />
                </label>
                <label className="vt-field">Bought at (₹)
                  <input type="number" value={pos.entryPrice} onChange={e => updatePosition(idx, 'entryPrice', e.target.value)} placeholder="1200" />
                </label>
                {moreFields && (
                  <>
                    <label className="vt-field">Bought on
                      <input type="date" value={pos.entryTime} onChange={e => updatePosition(idx, 'entryTime', e.target.value)} />
                    </label>
                    <label className="vt-field">Type
                      <select value={pos.positionType} onChange={e => updatePosition(idx, 'positionType', e.target.value)}>
                        <option value="BUY">Bought</option>
                        <option value="SELL">Sold short</option>
                      </select>
                    </label>
                    <label className="vt-field">Sell if it falls to (₹)
                      <input type="number" value={pos.stopLoss} onChange={e => updatePosition(idx, 'stopLoss', e.target.value)} placeholder="optional" />
                    </label>
                    <label className="vt-field">Price you hope for (₹)
                      <input type="number" value={pos.target} onChange={e => updatePosition(idx, 'target', e.target.value)} placeholder="optional" />
                    </label>
                  </>
                )}
                {manualPositions.length > 1 && (
                  <button className="vt-btn" onClick={() => removePosition(idx)} aria-label={`Remove holding ${idx + 1}`}>Remove</button>
                )}
              </div>
            ))}
            <div className="vt-chips">
              <button className="vt-btn" onClick={addPosition}>Add another</button>
              <button className="vt-chip" aria-pressed={moreFields} onClick={() => setMoreFields(v => !v)}>More fields</button>
            </div>
          </div>
        )}

        <div>
          <button className="vt-btn-primary" onClick={run} disabled={loading}>{loading ? 'Working…' : 'Run the report'}</button>
        </div>
      </section>

      {loading && <div className="loading">Making the report. This takes about 30 seconds.</div>}
      {error && <div className="error">{error}{notConnected && mode === 'db' && <> <a href="/api/auth/kite/login">Connect Zerodha</a></>}</div>}

      {report && report.totalPositions === 0 && (
        <div className="vt-card vt-soft">No holdings to check. Choose "Paste a list" or "Type them in" above.</div>
      )}
      {report && report.totalPositions > 0 && (
        <>
          <section className="vt-stack">
            <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <Stat label="Worth now" value={rupees(report.totalCurrentValue, 0)} />
              <Stat label="Put in" value={rupees(report.totalInvested, 0)} />
              <Stat label="Profit or loss" value={signedRupees(report.totalPnl)} tone={toneOf(report.totalPnl)} note={signedPct(report.totalPnlPercent)} />
              <Stat label="Stocks" value={report.totalPositions} />
            </div>
            <div className="vt-muted vt-small">These are facts, not advice. Do not buy or sell on them.</div>
          </section>

          <div className="vt-chips" role="group" aria-label="Choose what to see">
            <button className="vt-chip" aria-pressed={view === 'stocks'} onClick={() => setView('stocks')}>Stocks</button>
            {Object.keys(report.sectorExposure).length > 0 && (
              <button className="vt-chip" aria-pressed={view === 'sectors'} onClick={() => setView('sectors')}>Sectors</button>
            )}
            <button className="vt-chip" aria-pressed={view === 'market'} onClick={() => setView('market')}>Market</button>
          </div>

          {view === 'market' && (
            <section className="vt-grid-3">
              <Stat label="Fear level" value={FEAR[report.marketContext.vixRisk] ?? nice(report.marketContext.vixRisk)}
                tone={report.marketContext.vixRisk === 'EXTREME' || report.marketContext.vixRisk === 'HIGH' ? 'vt-down' : undefined}
                note={`VIX ${report.marketContext.vix.toFixed(1)}. Higher means more fear.`} />
              <Stat label="Big foreign funds (FII)" value={report.marketContext.fiiStance === 'UNKNOWN' ? 'No numbers today' : nice(report.marketContext.fiiStance)}
                tone={report.marketContext.fiiStance === 'BUYING' ? 'vt-up' : report.marketContext.fiiStance === 'SELLING' ? 'vt-down' : undefined}
                note="What they do with Indian shares." />
              <Stat label="World events" value={`${nice(report.marketContext.geoRisk)} risk`}
                tone={report.marketContext.geoRisk === 'EXTREME' || report.marketContext.geoRisk === 'HIGH' ? 'vt-down' : undefined}
                note="Wars, trade fights and the like." />
            </section>
          )}

          {view === 'sectors' && (
            <section className="vt-stack">
              <Table
                head={['Sector', 'Share of money', 'Stocks']} numeric={[1, 2]} keys={Object.entries(report.sectorExposure).sort((a, b) => b[1].weight - a[1].weight).map(([sector]) => sector)}
                rows={Object.entries(report.sectorExposure).sort((a, b) => b[1].weight - a[1].weight).map(([sector, data]) => [sector, `${data.weight.toFixed(0)}%`, data.count])}
              />
              <div className="vt-muted vt-small">
                {/^HIGH/.test(report.concentrationRisk) ? 'More than 40% of your money is in one sector. That is a lot.'
                  : /^MODERATE/.test(report.concentrationRisk) ? 'More than 25% of your money is in one sector.'
                  : 'Your money is spread across sectors.'}
              </div>
            </section>
          )}

          {view === 'stocks' && (
            <section className="vt-stack">
              <Table
                head={['Stock', 'Shares', 'Bought at', 'Now', 'Profit or loss', 'Watch out']} numeric={[1, 2, 3, 4]}
                keys={report.positions.map((s, i) => `${s.symbol}-${i}`)}
                rows={report.positions.map(stock => [
                  <button key="s" className="vt-link-btn" style={{ fontWeight: 600 }} aria-expanded={expandedStock === stock.symbol}
                    onClick={() => setExpandedStock(expandedStock === stock.symbol ? null : stock.symbol)}>
                    {stock.symbol}
                  </button>,
                  stock.quantity.toLocaleString('en-IN'),
                  rupees(stock.entryPrice),
                  rupees(stock.currentPrice),
                  <span key="pl" className={toneOf(stock.unrealizedPnl)}>{signedRupees(stock.unrealizedPnl)} ({signedPct(stock.unrealizedPnlPercent)})</span>,
                  <span key="w" className="vt-soft">{watchOut(stock)}</span>,
                ])}
              />
              {!detail && <div className="vt-muted vt-small">Tap a stock name for details.</div>}
            </section>
          )}

          {view === 'stocks' && detail && (
            <section className="vt-card vt-stack" style={{ gap: 18 }} aria-label={`Details for ${detail.symbol}`}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <h2 className="vt-h3">{detail.symbol}</h2>
                <span className="vt-muted vt-small">{detail.sector} · held {detail.holdingDays} days</span>
                <button className="vt-link-btn vt-small" style={{ marginLeft: 'auto' }} onClick={() => setExpandedStock(null)}>Close</button>
              </div>

              {news && news.newsHeadlines.length > 0 && (
                <div className="vt-stack" style={{ gap: 6 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                    <h3 className="vt-eyebrow">News</h3>
                    {news.newsSentiment !== null && (
                      <span className={tagFor(news.newsSentiment > 20 ? 1 : news.newsSentiment < -20 ? -1 : 0)}>
                        {news.newsSentiment > 20 ? 'MOSTLY GOOD' : news.newsSentiment < -20 ? 'MOSTLY BAD' : 'MIXED'}
                      </span>
                    )}
                  </div>
                  <Lines items={news.newsHeadlines.slice(0, 3)} />
                  {news.newsRisks.length > 0 && <Lines items={news.newsRisks.slice(0, 2).map(r => `Risk: ${r}`)} />}
                  {(news.newsHeadlines.length > 3 || news.newsOpportunities.length > 0) && (
                    <More summary="More">
                      <Lines items={[...news.newsHeadlines.slice(3, 6), ...news.newsOpportunities.slice(0, 2).map(o => `Could help: ${o}`)]} />
                    </More>
                  )}
                </div>
              )}

              {(insider || delivery || options) && (
                <div className="vt-stack vt-divider" style={{ gap: 6 }}>
                  <h3 className="vt-eyebrow">Big investors</h3>
                  <Lines items={[
                    insider ? `Company owners (promoters): ${nice(insider.promoterActivity).toLowerCase()}` : '',
                    insider ? `Company insiders: ${insider.uniqueBuyers} bought, ${insider.uniqueSellers} sold` : '',
                    ...(insider ? insider.recentTrades.slice(0, 2).map(t => `${nice(t.category)} ${nice(t.tradeType).toLowerCase()}, ₹${(t.value / 1e7).toFixed(1)} crore, ${t.date.split('T')[0]}`) : []),
                    delivery ? `Shares bought to keep: ${delivery.currentDeliveryPct}% today, ${delivery.avgDeliveryPct20d}% on a usual day` : '',
                    options ? `Options traders lean: ${nice(options.sentiment).toLowerCase()}` : '',
                  ].filter(Boolean)} />
                  {options && (
                    <More summary="Options numbers">
                      <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
                        <Stat label="Puts for each call" value={options.putCallRatio.toFixed(2)} note="Above 1: more bets on a fall." />
                        {options.highestPutOIStrike && <Stat label="Most puts at" value={rupees(options.highestPutOIStrike)} note="Often acts as a floor." />}
                        {options.highestCallOIStrike && <Stat label="Most calls at" value={rupees(options.highestCallOIStrike)} note="Often acts as a ceiling." />}
                        {options.maxPainStrike && <Stat label="Max pain price" value={rupees(options.maxPainStrike)} note="Where option buyers lose most." />}
                      </div>
                      <div style={{ marginTop: 8 }}>A put is a bet on a fall. A call is a bet on a rise. We never checked if these predict anything.</div>
                    </More>
                  )}
                </div>
              )}

              {detail.catalysts.length > 0 && (
                <div className="vt-stack vt-divider" style={{ gap: 6 }}>
                  <h3 className="vt-eyebrow">Coming up</h3>
                  <Lines items={detail.catalysts.slice(0, 5)} />
                </div>
              )}

              {!(news && news.newsHeadlines.length > 0) && !insider && !delivery && !options && detail.catalysts.length === 0 && (
                <div className="vt-muted">Nothing more on this stock.</div>
              )}
            </section>
          )}

          <div className="vt-muted vt-small">
            Made {new Date(report.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
          </div>
        </>
      )}
    </div>
  )
}

const MODES = [
  { id: 'db', label: 'My Zerodha shares' },
  { id: 'paste', label: 'Paste a list' },
  { id: 'manual', label: 'Type them in' },
] as const

const FEAR: Record<string, string> = { LOW: 'Calm', MODERATE: 'Normal', MEDIUM: 'Normal', NORMAL: 'Normal', ELEVATED: 'Raised', HIGH: 'High', EXTREME: 'Very high' }

/** A label from the server, such as NET_SELLER, as ordinary words. */
const nice = (s: string | null | undefined) => {
  const t = (s ?? '').replace(/_/g, ' ').trim().toLowerCase()
  return t ? t[0].toUpperCase() + t.slice(1) : 'Not known'
}

/** Text from the server in the app's plain words, as one short line. */
const plainLine = (s: string) => {
  const t = plainWords(s)
    .replace(/\bFIIs?\b/g, 'big foreign funds')
    .replace(/\bDIIs?\b/g, 'big Indian funds')
    .replace(new RegExp('\\s*[' + String.fromCharCode(8211, 8212) + ']\\s*', 'g'), ', ')
    .trim()
  return t.length > 110 ? `${t.slice(0, 107).trimEnd()}…` : t
}

function Lines({ items }: { items: string[] }) {
  return <div className="vt-stack vt-soft" style={{ gap: 4, fontSize: 14 }}>{items.map((t, i) => <div key={i}>{plainLine(t)}</div>)}</div>
}

/** The one thing worth a second look on a holding, in a few words. Blank when there is none. */
function watchOut(s: StockAnalysis): string {
  if (s.hasLivePrice === false) return 'Old price'
  if (s.unrealizedPnlPercent <= -15) return 'Down a lot'
  if (s.insiderAnalysis?.available && s.insiderAnalysis.promoterActivity === 'SELLING') return 'Owners are selling'
  if (s.intelligence?.newsSentiment != null && s.intelligence.newsSentiment < -20) return 'Bad news lately'
  return ''
}

const signedRupees = (n: number) => `${n >= 0 ? '+' : '−'}${rupees(Math.abs(n), 0)}`
const tagFor = (tone: number) => `vt-tag ${tone > 0 ? 'vt-tag-buy' : tone < 0 ? 'vt-tag-sell' : 'vt-tag-off'}`
