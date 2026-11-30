'use client'

import React, { useState, useCallback } from 'react'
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

  const analyzeFromDB = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/portfolio/analyze')
      const data = await res.json()
      if (data.success) {
        setReport(data.report)
      } else {
        setError(data.error || 'Analysis failed')
      }
    } catch (err) {
      setError('Network error. Check that the server is running.')
    } finally {
      setLoading(false)
    }
  }, [])

  const analyzeManual = useCallback(async () => {
    const valid = manualPositions.filter(p => p.symbol && p.entryPrice && p.quantity)
    if (valid.length === 0) {
      setError('Add at least one holding with a symbol, a buy price and a quantity.')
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
        setError(data.error || 'Analysis failed')
      }
    } catch (err) {
      setError('Network error. Check that the server is running.')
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
      setParseError('Could not read any holdings. Put one on each line as: SYMBOL, QTY, AVG PRICE.')
    }
    setParsedFromPaste(positions)
  }, [])

  const analyzePasted = useCallback(async () => {
    if (parsedFromPaste.length === 0) {
      setError('No holdings read yet. Paste your holdings first.')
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
        setError(data.error || 'Analysis failed')
      }
    } catch (err) {
      setError('Network error. Check that the server is running.')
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

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Zerodha holdings</h1>
        <div className="vt-muted">A report on the shares you hold. It only reads your holdings and places no orders.</div>
      </section>

      <div className="vt-note">
        This page is information only. Its scores and labels have not been tested as trading rules, so do not buy or sell on them.
      </div>

      <section className="vt-stack" aria-labelledby="holdings-source">
        <h2 id="holdings-source" className="vt-eyebrow">Which holdings to report on</h2>
        <div className="vt-chips" role="group" aria-label="Choose where the holdings come from">
          {MODES.map(m => (
            <button key={m.id} className="vt-chip" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{m.label}</button>
          ))}
        </div>

        {mode === 'db' && (
          <div className="vt-muted vt-small">Uses the open positions saved in this app.</div>
        )}

        {mode === 'paste' && (
          <div className="vt-card vt-stack">
            <div className="vt-soft">Copy your holdings from Kite or any broker and paste them here. One holding on each line.</div>
            <textarea
              aria-label="Holdings to paste"
              value={pasteText}
              onChange={e => {
                setPasteText(e.target.value)
                parsePortfolioText(e.target.value)
              }}
              placeholder={`Symbol  Qty  Avg Price  [Buy Date]\nITC     500  349        2025-01-15\nRELIANCE  10  1250.50\nHDFCBANK  50  1620`}
              style={{ width: '100%', minHeight: 140, fontFamily: 'var(--vt-mono)', fontSize: 13, resize: 'vertical' }}
            />
            <More summary="Formats that work">
              Put the symbol, the quantity and the average buy price on one line. Separate them with tabs, commas or two or more spaces.
              A buy date is optional. A fourth and fifth number are read as the stop and the target. A line with the word SELL or SHORT is
              read as a short position. Examples:
              <div className="vt-mono" style={{ marginTop: 6 }}>ITC&nbsp;&nbsp;500&nbsp;&nbsp;349&nbsp;&nbsp;2025-01-15</div>
              <div className="vt-mono">RELIANCE, 10, 1250.50</div>
              <div className="vt-mono">HDFCBANK, 50, 1620, 1550, 1750</div>
            </More>
            {parseError && <div className="error">{parseError}</div>}
            {parsedFromPaste.length > 0 && (
              <div className="vt-stack" style={{ gap: 8 }}>
                <h3 className="vt-sub">Read {parsedFromPaste.length} holding{parsedFromPaste.length > 1 ? 's' : ''}</h3>
                <Table
                  head={['Stock', 'Qty', 'Avg price', 'Side', 'Bought']} numeric={[1, 2]} keys={parsedFromPaste.map((p, i) => `${p.symbol}-${i}`)}
                  rows={parsedFromPaste.map(p => [
                    <b key="s">{p.symbol}</b>, p.quantity, rupees(parseFloat(p.entryPrice)),
                    p.positionType === 'SELL' ? 'Short' : 'Long', <span key="d" className="vt-muted">{p.entryTime}</span>,
                  ])}
                />
              </div>
            )}
          </div>
        )}

        {mode === 'manual' && (
          <div className="vt-card vt-stack">
            <div className="vt-soft">Type your holdings below. Use NSE symbols such as RELIANCE, TCS or HDFCBANK.</div>
            {manualPositions.map((pos, idx) => (
              <div key={idx} className={idx > 0 ? 'vt-divider' : undefined} style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
                <label className="vt-field">Symbol
                  <input type="text" value={pos.symbol} onChange={e => updatePosition(idx, 'symbol', e.target.value)} placeholder="RELIANCE" />
                </label>
                <label className="vt-field">Buy price (₹)
                  <input type="number" value={pos.entryPrice} onChange={e => updatePosition(idx, 'entryPrice', e.target.value)} placeholder="1200" />
                </label>
                <label className="vt-field">Quantity
                  <input type="number" value={pos.quantity} onChange={e => updatePosition(idx, 'quantity', e.target.value)} placeholder="10" />
                </label>
                <label className="vt-field">Side
                  <select value={pos.positionType} onChange={e => updatePosition(idx, 'positionType', e.target.value)}>
                    <option value="BUY">Long</option>
                    <option value="SELL">Short</option>
                  </select>
                </label>
                <label className="vt-field">Stop (₹)
                  <input type="number" value={pos.stopLoss} onChange={e => updatePosition(idx, 'stopLoss', e.target.value)} placeholder="optional" />
                </label>
                <label className="vt-field">Target (₹)
                  <input type="number" value={pos.target} onChange={e => updatePosition(idx, 'target', e.target.value)} placeholder="optional" />
                </label>
                <label className="vt-field">Buy date
                  <input type="date" value={pos.entryTime} onChange={e => updatePosition(idx, 'entryTime', e.target.value)} />
                </label>
                {manualPositions.length > 1 && (
                  <button className="vt-btn" onClick={() => removePosition(idx)} aria-label={`Remove holding ${idx + 1}`}>Remove</button>
                )}
              </div>
            ))}
            <div><button className="vt-btn" onClick={addPosition}>Add another holding</button></div>
          </div>
        )}

        <div>
          <button className="vt-btn-primary" onClick={run} disabled={loading}>{loading ? 'Working…' : 'Run the report'}</button>
        </div>
      </section>

      {loading && <div className="loading">Building the report. This takes 15 to 30 seconds.</div>}
      {error && <div className="error">{error}</div>}

      {report && (
        <>
          <section className="vt-stack" aria-labelledby="holdings-totals">
            <h2 id="holdings-totals" className="vt-eyebrow">Totals</h2>
            <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <Stat label="Value now" value={rupees(report.totalCurrentValue)} />
              <Stat label="Invested" value={rupees(report.totalInvested)} />
              <Stat label="Profit or loss" value={signedRupees(report.totalPnl)} tone={toneOf(report.totalPnl)} note={signedPct(report.totalPnlPercent, 2)} />
              <Stat label="Holdings" value={report.totalPositions} />
            </div>
            <h3 className="vt-sub">The market today</h3>
            <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <Stat label="VIX (expected market swings)" value={report.marketContext.vix.toFixed(1)}
                tone={report.marketContext.vixRisk === 'EXTREME' || report.marketContext.vixRisk === 'HIGH' ? 'vt-down' : undefined} />
              <Stat label="Foreign funds (FII)" value={report.marketContext.fiiStance}
                tone={report.marketContext.fiiStance === 'BUYING' ? 'vt-up' : report.marketContext.fiiStance === 'SELLING' ? 'vt-down' : undefined} />
              <Stat label="World events risk" value={report.marketContext.geoRisk}
                tone={report.marketContext.geoRisk === 'EXTREME' || report.marketContext.geoRisk === 'HIGH' ? 'vt-down' : 'vt-up'} />
            </div>
            <div className="vt-muted vt-small">
              These are facts about your holdings: prices, news, option positions, insider trades and delivery volumes. There is no hold
              or sell advice here. The verdicts this page used to give were never tested.
            </div>
          </section>

          {Object.keys(report.sectorExposure).length > 0 && (
            <section className="vt-stack" aria-labelledby="holdings-sectors">
              <h2 id="holdings-sectors" className="vt-eyebrow">Sectors</h2>
              <div className="vt-muted vt-small">Spread across sectors: {report.concentrationRisk}</div>
              <Table
                head={['Sector', 'Share of holdings', 'Stocks']} numeric={[1, 2]} keys={Object.keys(report.sectorExposure)}
                rows={Object.entries(report.sectorExposure).map(([sector, data]) => [sector, `${data.weight.toFixed(1)}%`, data.count])}
              />
            </section>
          )}

          <section className="vt-stack" aria-labelledby="holdings-list">
            <h2 id="holdings-list" className="vt-eyebrow">Holdings ({report.positions.length})</h2>
            <Table
              head={['Stock', 'Sector', 'Days held', 'Qty', 'Avg price', 'Price now', 'Profit or loss', 'Change', '']} numeric={[2, 3, 4, 5, 6, 7]}
              keys={report.positions.map((s, i) => `${s.symbol}-${i}`)}
              rows={report.positions.map(stock => [
                <b key="s">{stock.symbol}</b>,
                <span key="sec" className="vt-muted">{stock.sector}</span>,
                stock.holdingDays,
                stock.quantity.toLocaleString('en-IN'),
                rupees(stock.entryPrice),
                <span key="p">{rupees(stock.currentPrice)}{stock.hasLivePrice === false && <> <span className="vt-tag vt-tag-paper">old price</span></>}</span>,
                <span key="pl" className={toneOf(stock.unrealizedPnl)}>{signedRupees(stock.unrealizedPnl)}</span>,
                <span key="m" className={toneOf(stock.unrealizedPnlPercent)}>{signedPct(stock.unrealizedPnlPercent, 2)}</span>,
                <button key="b" className="vt-link-btn vt-small" aria-expanded={expandedStock === stock.symbol}
                  onClick={() => setExpandedStock(expandedStock === stock.symbol ? null : stock.symbol)}>
                  {expandedStock === stock.symbol ? 'Hide details' : 'Details'}
                </button>,
              ])}
            />
            {!detail && <div className="vt-muted vt-small">Pick Details on a row to see the news, options, insider trades and delivery volumes for that stock.</div>}
          </section>

          {detail && (
            <section className="vt-card vt-stack" style={{ gap: 18 }} aria-label={`Details for ${detail.symbol}`}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <h2 className="vt-h3">{detail.symbol}</h2>
                <span className="vt-muted vt-small">{detail.sector}, held {detail.holdingDays} days</span>
                <button className="vt-link-btn vt-small" style={{ marginLeft: 'auto' }} onClick={() => setExpandedStock(null)}>Close</button>
              </div>

              {detail.intelligence && detail.intelligence.newsHeadlines.length > 0 && (
                <div className="vt-stack" style={{ gap: 8 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                    <h3 className="vt-sub">Recent news</h3>
                    {detail.intelligence.newsSentiment !== null && (
                      <span className={tagFor(detail.intelligence.newsSentiment > 20 ? 1 : detail.intelligence.newsSentiment < -20 ? -1 : 0)}>
                        Tone of the news: {detail.intelligence.newsSentiment > 20 ? 'positive' : detail.intelligence.newsSentiment < -20 ? 'negative' : 'neutral'} ({signed(detail.intelligence.newsSentiment)})
                      </span>
                    )}
                  </div>
                  <ul className="vt-soft vt-small" style={{ listStylePosition: 'outside', paddingLeft: 18 }}>
                    {detail.intelligence.newsHeadlines.slice(0, 5).map((h, i) => <li key={i}>{h}</li>)}
                  </ul>
                  {detail.intelligence.newsSentimentFactors.length > 0 && (
                    <div className="vt-muted vt-small">Main points: {detail.intelligence.newsSentimentFactors.join(' | ')}</div>
                  )}
                  {detail.intelligence.newsRisks.length > 0 && (
                    <div className="vt-small"><span className="vt-down">Risks:</span> <span className="vt-soft">{detail.intelligence.newsRisks.join(' | ')}</span></div>
                  )}
                  {detail.intelligence.newsOpportunities.length > 0 && (
                    <div className="vt-small"><span className="vt-up">Opportunities:</span> <span className="vt-soft">{detail.intelligence.newsOpportunities.join(' | ')}</span></div>
                  )}
                </div>
              )}

              {detail.derivativesAnalysis?.available && (
                <div className="vt-stack vt-divider" style={{ gap: 8 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                    <h3 className="vt-sub">Options (F&amp;O)</h3>
                    <span className={tagFor(detail.derivativesAnalysis.sentimentScore > 10 ? 1 : detail.derivativesAnalysis.sentimentScore < -10 ? -1 : 0)}>
                      {detail.derivativesAnalysis.sentiment.replace('_', ' ')} ({signed(detail.derivativesAnalysis.sentimentScore)})
                    </span>
                  </div>
                  <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                    <Stat label="Put-call ratio (open positions)" value={detail.derivativesAnalysis.putCallRatio.toFixed(2)}
                      tone={detail.derivativesAnalysis.putCallRatio > 1.2 ? 'vt-up' : detail.derivativesAnalysis.putCallRatio < 0.7 ? 'vt-down' : undefined} />
                    <Stat label="Put-call ratio (volume)" value={detail.derivativesAnalysis.volumePCR.toFixed(2)} />
                    {detail.derivativesAnalysis.maxPainStrike && <Stat label="Max pain price" value={rupees(detail.derivativesAnalysis.maxPainStrike)} />}
                    {detail.derivativesAnalysis.highestPutOIStrike && <Stat label="Most puts at" value={rupees(detail.derivativesAnalysis.highestPutOIStrike)} tone="vt-up" />}
                    {detail.derivativesAnalysis.highestCallOIStrike && <Stat label="Most calls at" value={rupees(detail.derivativesAnalysis.highestCallOIStrike)} tone="vt-down" />}
                  </div>
                  <div className="vt-muted vt-small">
                    Expiry {detail.derivativesAnalysis.expiry}. Open calls: <span className="vt-mono">{detail.derivativesAnalysis.totalCallOI.toLocaleString('en-IN')}</span>.
                    Open puts: <span className="vt-mono">{detail.derivativesAnalysis.totalPutOI.toLocaleString('en-IN')}</span>.
                  </div>
                  <More summary="What these option numbers mean">
                    A put is a bet that the price falls. A call is a bet that it rises. The put-call ratio is open puts divided by open
                    calls. The price with the most open puts is often read as a floor, and the price with the most open calls as a ceiling.
                    Max pain is the price at which option buyers as a group would lose the most at expiry. None of these readings has
                    been tested here.
                  </More>
                </div>
              )}

              {detail.insiderAnalysis?.available && (
                <div className="vt-stack vt-divider" style={{ gap: 8 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                    <h3 className="vt-sub">Insider and promoter trades</h3>
                    <span className={tagFor(detail.insiderAnalysis.score > 10 ? 1 : detail.insiderAnalysis.score < -10 ? -1 : 0)}>
                      {detail.insiderAnalysis.sentiment} ({signed(detail.insiderAnalysis.score)})
                    </span>
                  </div>
                  <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                    <Stat label="Net buying (₹ crore)" value={`₹${detail.insiderAnalysis.netBuyValue.toFixed(1)}`} tone={toneOf(detail.insiderAnalysis.netBuyValue)} />
                    <Stat label="Buyers" value={detail.insiderAnalysis.uniqueBuyers} tone="vt-up" />
                    <Stat label="Sellers" value={detail.insiderAnalysis.uniqueSellers} tone="vt-down" />
                    <Stat label="Promoters" value={detail.insiderAnalysis.promoterActivity}
                      tone={detail.insiderAnalysis.promoterActivity === 'BUYING' ? 'vt-up' : detail.insiderAnalysis.promoterActivity === 'SELLING' ? 'vt-down' : undefined} />
                  </div>
                  {detail.insiderAnalysis.signals.length > 0 && (
                    <ul className="vt-soft vt-small" style={{ listStylePosition: 'outside', paddingLeft: 18 }}>
                      {detail.insiderAnalysis.signals.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  )}
                  {detail.insiderAnalysis.recentTrades.length > 0 && (
                    <div className="vt-muted vt-small">
                      Latest: {detail.insiderAnalysis.recentTrades.slice(0, 3).map(t =>
                        `${t.category} ${t.tradeType} ₹${(t.value / 1e7).toFixed(1)}Cr (${t.date.split('T')[0]})`
                      ).join(' | ')}
                    </div>
                  )}
                </div>
              )}

              {detail.deliveryAnalysis?.available && (
                <div className="vt-stack vt-divider" style={{ gap: 8 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                    <h3 className="vt-sub">Delivery volume</h3>
                    <span className={tagFor(
                      detail.deliveryAnalysis.pattern === 'ACCUMULATION' || detail.deliveryAnalysis.pattern === 'GENUINE' ? 1 :
                      detail.deliveryAnalysis.pattern === 'DISTRIBUTION' || detail.deliveryAnalysis.pattern === 'SPECULATIVE' ? -1 : 0
                    )}>
                      {detail.deliveryAnalysis.pattern} ({signed(detail.deliveryAnalysis.score)})
                    </span>
                  </div>
                  <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                    <Stat label="Today" value={`${detail.deliveryAnalysis.currentDeliveryPct}%`}
                      tone={detail.deliveryAnalysis.currentDeliveryPct > 65 ? 'vt-up' : detail.deliveryAnalysis.currentDeliveryPct < 35 ? 'vt-down' : undefined} />
                    <Stat label="5-day average" value={`${detail.deliveryAnalysis.avgDeliveryPct5d}%`} />
                    <Stat label="20-day average" value={`${detail.deliveryAnalysis.avgDeliveryPct20d}%`} />
                    <Stat label="Trend" value={detail.deliveryAnalysis.deliveryTrend}
                      tone={detail.deliveryAnalysis.deliveryTrend === 'RISING' ? 'vt-up' : detail.deliveryAnalysis.deliveryTrend === 'FALLING' ? 'vt-down' : undefined} />
                  </div>
                  {detail.deliveryAnalysis.signals.length > 0 && (
                    <ul className="vt-soft vt-small" style={{ listStylePosition: 'outside', paddingLeft: 18 }}>
                      {detail.deliveryAnalysis.signals.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  )}
                  <More summary="What delivery volume means">
                    Delivery volume is the share of the day&apos;s trading where shares were kept and not sold back the same day. A high
                    share means more buyers took the stock home. A low share means most of the trading was within the day.
                  </More>
                </div>
              )}

              {detail.catalysts.length > 0 && (
                <div className="vt-stack vt-divider" style={{ gap: 8 }}>
                  <h3 className="vt-sub">Events coming up</h3>
                  <div className="vt-chips">
                    {detail.catalysts.map((c, i) => <span key={i} className="vt-tag vt-tag-off" style={{ whiteSpace: 'normal' }}>{c}</span>)}
                  </div>
                </div>
              )}

              {!(detail.intelligence && detail.intelligence.newsHeadlines.length > 0) && !detail.derivativesAnalysis?.available &&
                !detail.insiderAnalysis?.available && !detail.deliveryAnalysis?.available && detail.catalysts.length === 0 && (
                <div className="vt-muted vt-small">Nothing more to show for this stock.</div>
              )}
            </section>
          )}

          <div className="vt-muted vt-small">
            Report made: {new Date(report.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
          </div>
        </>
      )}
    </div>
  )
}

const MODES = [
  { id: 'db', label: 'My saved holdings' },
  { id: 'paste', label: 'Paste a list' },
  { id: 'manual', label: 'Type them in' },
] as const

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`
const signedRupees = (n: number) => `${n >= 0 ? '+' : '−'}${rupees(Math.abs(n))}`
const tagFor = (tone: number) => `vt-tag ${tone > 0 ? 'vt-tag-buy' : tone < 0 ? 'vt-tag-sell' : 'vt-tag-off'}`
