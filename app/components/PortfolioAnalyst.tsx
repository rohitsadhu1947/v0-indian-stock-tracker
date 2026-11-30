'use client'

import React, { useState, useCallback } from 'react'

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
      setError('Network error — check if server is running')
    } finally {
      setLoading(false)
    }
  }, [])

  const analyzeManual = useCallback(async () => {
    const valid = manualPositions.filter(p => p.symbol && p.entryPrice && p.quantity)
    if (valid.length === 0) {
      setError('Add at least one position with symbol, entry price, and quantity')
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
      setError('Network error — check if server is running')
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

      // Extract symbol — first part that looks like a stock symbol (uppercase letters, no numbers only)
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
      setParseError('Could not parse any positions. Use format: SYMBOL  QTY  AVG_PRICE (tab/comma/space separated)')
    }
    setParsedFromPaste(positions)
  }, [])

  const analyzePasted = useCallback(async () => {
    if (parsedFromPaste.length === 0) {
      setError('No positions parsed. Paste your holdings first.')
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
      setError('Network error — check if server is running')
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



  return (
    <div style={{ padding: '0 4px' }}>
      {/* Mode Selector */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <button
          className={`tab-btn ${mode === 'db' ? 'active' : ''}`}
          onClick={() => setMode('db')}
          style={{
            padding: '8px 16px',
            borderRadius: '6px',
            border: mode === 'db' ? '2px solid #2f81f7' : '1px solid #2e3642',
            background: mode === 'db' ? '#161b22' : 'transparent',
            color: mode === 'db' ? '#b6dcff' : '#9da7b3',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: mode === 'db' ? 600 : 400,
          }}
        >
          Analyze My Positions
        </button>
        <button
          className={`tab-btn ${mode === 'paste' ? 'active' : ''}`}
          onClick={() => setMode('paste')}
          style={{
            padding: '8px 16px',
            borderRadius: '6px',
            border: mode === 'paste' ? '2px solid #2f81f7' : '1px solid #2e3642',
            background: mode === 'paste' ? '#161b22' : 'transparent',
            color: mode === 'paste' ? '#b6dcff' : '#9da7b3',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: mode === 'paste' ? 600 : 400,
          }}
        >
          Paste Portfolio
        </button>
        <button
          className={`tab-btn ${mode === 'manual' ? 'active' : ''}`}
          onClick={() => setMode('manual')}
          style={{
            padding: '8px 16px',
            borderRadius: '6px',
            border: mode === 'manual' ? '2px solid #2f81f7' : '1px solid #2e3642',
            background: mode === 'manual' ? '#161b22' : 'transparent',
            color: mode === 'manual' ? '#b6dcff' : '#9da7b3',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: mode === 'manual' ? 600 : 400,
          }}
        >
          Enter Manually
        </button>
      </div>

      {/* Paste Portfolio */}
      {mode === 'paste' && (
        <div className="card" style={{ marginBottom: '16px', padding: '12px' }}>
          <div style={{ fontSize: '13px', color: '#9da7b3', marginBottom: '8px' }}>
            Copy-paste your holdings from Kite, Groww, or any broker. Supports tab-separated, comma-separated, or space-separated formats.
          </div>
          <div style={{ fontSize: '11px', color: '#8b949e', marginBottom: '10px', lineHeight: 1.6 }}>
            Example formats:<br />
            <code style={{ color: '#b6dcff', background: '#161b22', padding: '2px 4px', borderRadius: '3px' }}>ITC&nbsp;&nbsp;500&nbsp;&nbsp;349&nbsp;&nbsp;2025-01-15</code><br />
            <code style={{ color: '#b6dcff', background: '#161b22', padding: '2px 4px', borderRadius: '3px' }}>RELIANCE, 10, 1250.50</code><br />
            <code style={{ color: '#b6dcff', background: '#161b22', padding: '2px 4px', borderRadius: '3px' }}>HDFCBANK&#9;50&#9;1620&#9;1550&#9;1750</code> (with SL & target)
          </div>
          <textarea
            value={pasteText}
            onChange={e => {
              setPasteText(e.target.value)
              parsePortfolioText(e.target.value)
            }}
            placeholder={`Paste your holdings here...\n\nSymbol  Qty  Avg Price  [Entry Date]\nITC     500  349        2025-01-15\nRELIANCE  10  1250.50\nHDFCBANK  50  1620`}
            style={{
              width: '100%',
              minHeight: '140px',
              background: '#161b22',
              border: '1px solid #2e3642',
              borderRadius: '6px',
              color: '#c9d1d9',
              padding: '10px',
              fontSize: '12px',
              fontFamily: 'monospace',
              resize: 'vertical',
            }}
          />
          {parseError && (
            <div style={{ fontSize: '12px', color: '#ffa198', marginTop: '6px' }}>{parseError}</div>
          )}
          {parsedFromPaste.length > 0 && (
            <div style={{ marginTop: '10px' }}>
              <div style={{ fontSize: '12px', color: '#3fb950', marginBottom: '6px' }}>
                Parsed {parsedFromPaste.length} position{parsedFromPaste.length > 1 ? 's' : ''}:
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #2e3642' }}>
                    <th style={{ padding: '4px 6px', textAlign: 'left', color: '#9da7b3' }}>Symbol</th>
                    <th style={{ padding: '4px 6px', textAlign: 'right', color: '#9da7b3' }}>Qty</th>
                    <th style={{ padding: '4px 6px', textAlign: 'right', color: '#9da7b3' }}>Avg Price</th>
                    <th style={{ padding: '4px 6px', textAlign: 'left', color: '#9da7b3' }}>Type</th>
                    <th style={{ padding: '4px 6px', textAlign: 'left', color: '#9da7b3' }}>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedFromPaste.map((p, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #1f2630' }}>
                      <td style={{ padding: '4px 6px', color: '#c9d1d9' }}>{p.symbol}</td>
                      <td style={{ padding: '4px 6px', color: '#c9d1d9', textAlign: 'right' }}>{p.quantity}</td>
                      <td style={{ padding: '4px 6px', color: '#c9d1d9', textAlign: 'right' }}>₹{parseFloat(p.entryPrice).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                      <td style={{ padding: '4px 6px', color: p.positionType === 'SELL' ? '#f85149' : '#3fb950' }}>{p.positionType === 'SELL' ? 'SHORT' : 'LONG'}</td>
                      <td style={{ padding: '4px 6px', color: '#8b949e' }}>{p.entryTime}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Manual Input Form */}
      {mode === 'manual' && (
        <div className="card" style={{ marginBottom: '16px', padding: '12px' }}>
          <div style={{ fontSize: '13px', color: '#9da7b3', marginBottom: '10px' }}>
            Enter your positions below. Use NSE symbols (e.g., RELIANCE, TCS, HDFCBANK).
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #2e3642' }}>
                  <th style={{ padding: '6px', textAlign: 'left', color: '#9da7b3' }}>Symbol</th>
                  <th style={{ padding: '6px', textAlign: 'left', color: '#9da7b3' }}>Entry Price</th>
                  <th style={{ padding: '6px', textAlign: 'left', color: '#9da7b3' }}>Qty</th>
                  <th style={{ padding: '6px', textAlign: 'left', color: '#9da7b3' }}>Type</th>
                  <th style={{ padding: '6px', textAlign: 'left', color: '#9da7b3' }}>Stop Loss</th>
                  <th style={{ padding: '6px', textAlign: 'left', color: '#9da7b3' }}>Target</th>
                  <th style={{ padding: '6px', textAlign: 'left', color: '#9da7b3' }}>Entry Date</th>
                  <th style={{ padding: '6px' }}></th>
                </tr>
              </thead>
              <tbody>
                {manualPositions.map((pos, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #1f2630' }}>
                    <td style={{ padding: '4px' }}>
                      <input
                        type="text"
                        value={pos.symbol}
                        onChange={e => updatePosition(idx, 'symbol', e.target.value)}
                        placeholder="RELIANCE"
                        style={inputStyle}
                      />
                    </td>
                    <td style={{ padding: '4px' }}>
                      <input
                        type="number"
                        value={pos.entryPrice}
                        onChange={e => updatePosition(idx, 'entryPrice', e.target.value)}
                        placeholder="1200"
                        style={{ ...inputStyle, width: '80px' }}
                      />
                    </td>
                    <td style={{ padding: '4px' }}>
                      <input
                        type="number"
                        value={pos.quantity}
                        onChange={e => updatePosition(idx, 'quantity', e.target.value)}
                        placeholder="10"
                        style={{ ...inputStyle, width: '60px' }}
                      />
                    </td>
                    <td style={{ padding: '4px' }}>
                      <select
                        value={pos.positionType}
                        onChange={e => updatePosition(idx, 'positionType', e.target.value)}
                        style={{ ...inputStyle, width: '70px' }}
                      >
                        <option value="BUY">LONG</option>
                        <option value="SELL">SHORT</option>
                      </select>
                    </td>
                    <td style={{ padding: '4px' }}>
                      <input
                        type="number"
                        value={pos.stopLoss}
                        onChange={e => updatePosition(idx, 'stopLoss', e.target.value)}
                        placeholder="—"
                        style={{ ...inputStyle, width: '80px' }}
                      />
                    </td>
                    <td style={{ padding: '4px' }}>
                      <input
                        type="number"
                        value={pos.target}
                        onChange={e => updatePosition(idx, 'target', e.target.value)}
                        placeholder="—"
                        style={{ ...inputStyle, width: '80px' }}
                      />
                    </td>
                    <td style={{ padding: '4px' }}>
                      <input
                        type="date"
                        value={pos.entryTime}
                        onChange={e => updatePosition(idx, 'entryTime', e.target.value)}
                        style={{ ...inputStyle, width: '120px' }}
                      />
                    </td>
                    <td style={{ padding: '4px' }}>
                      {manualPositions.length > 1 && (
                        <button
                          onClick={() => removePosition(idx)}
                          style={{ background: 'none', border: 'none', color: '#f85149', cursor: 'pointer', fontSize: '14px' }}
                        >
                          ✕
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            onClick={addPosition}
            style={{
              marginTop: '8px',
              padding: '6px 12px',
              background: 'transparent',
              border: '1px dashed #2e3642',
              color: '#9da7b3',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            + Add Position
          </button>
        </div>
      )}

      {/* Analyze Button */}
      <button
        onClick={mode === 'db' ? analyzeFromDB : mode === 'paste' ? analyzePasted : analyzeManual}
        disabled={loading}
        style={{
          padding: '10px 24px',
          background: loading ? '#2e3642' : 'linear-gradient(135deg, #2f81f7, #2f81f7)',
          color: '#fff',
          border: 'none',
          borderRadius: '8px',
          cursor: loading ? 'not-allowed' : 'pointer',
          fontSize: '14px',
          fontWeight: 600,
          marginBottom: '16px',
        }}
      >
        {loading ? 'Analyzing... (this takes 15-30s)' : 'Run Deep Portfolio Analysis'}
      </button>

      {error && (
        <div style={{ padding: '12px', background: '#7f1d1d33', border: '1px solid #2d1416', borderRadius: '8px', color: '#ffa198', marginBottom: '16px', fontSize: '13px' }}>
          {error}
        </div>
      )}

      {/* Report */}
      {report && (
        <div>
          {/* Portfolio Summary Card */}
          <div className="card" style={{ marginBottom: '16px', padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '11px', color: '#9da7b3', textTransform: 'uppercase', letterSpacing: '1px' }}>Portfolio Summary</div>
                <div style={{ fontSize: '22px', fontWeight: 700, color: report.totalPnl >= 0 ? '#3fb950' : '#f85149', marginTop: '4px' }}>
                  {report.totalPnl >= 0 ? '+' : ''}₹{report.totalPnl.toLocaleString('en-IN')}
                  <span style={{ fontSize: '14px', marginLeft: '8px' }}>({report.totalPnlPercent >= 0 ? '+' : ''}{report.totalPnlPercent.toFixed(2)}%)</span>
                </div>
                <div style={{ fontSize: '12px', color: '#9da7b3', marginTop: '2px' }}>
                  Invested: ₹{report.totalInvested.toLocaleString('en-IN')} | Current: ₹{report.totalCurrentValue.toLocaleString('en-IN')} | {report.totalPositions} positions
                </div>
              </div>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <MetricBadge label="VIX" value={report.marketContext.vix.toFixed(1)} color={report.marketContext.vixRisk === 'EXTREME' || report.marketContext.vixRisk === 'HIGH' ? '#f85149' : '#d29922'} />
                <MetricBadge label="FII" value={report.marketContext.fiiStance} color={report.marketContext.fiiStance === 'BUYING' ? '#3fb950' : report.marketContext.fiiStance === 'SELLING' ? '#f85149' : '#9da7b3'} />
                <MetricBadge label="Geo Risk" value={report.marketContext.geoRisk} color={report.marketContext.geoRisk === 'EXTREME' || report.marketContext.geoRisk === 'HIGH' ? '#f85149' : '#3fb950'} />
              </div>
            </div>
          </div>

          <p style={{ fontSize: '12px', color: '#9da7b3', margin: '0 0 16px' }}>
            Facts about your holdings: prices, news, option positions, insider trades and delivery volumes. There is no
            hold or sell advice here; the verdicts this page used to give were never tested.
          </p>

          {/* Sector Exposure */}
          {Object.keys(report.sectorExposure).length > 0 && (
            <div className="card" style={{ marginBottom: '16px', padding: '12px' }}>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#9da7b3', marginBottom: '8px' }}>
                SECTOR EXPOSURE — {report.concentrationRisk}
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {Object.entries(report.sectorExposure).map(([sector, data]) => (
                  <div key={sector} style={{
                    padding: '6px 10px',
                    background: '#1f2630',
                    borderRadius: '6px',
                    fontSize: '11px',
                  }}>
                    <span style={{ color: '#c9d1d9', fontWeight: 600 }}>{sector}</span>
                    <span style={{ color: '#9da7b3', marginLeft: '6px' }}>{data.weight.toFixed(1)}%</span>
                    <span style={{ color: '#8b949e', marginLeft: '4px' }}>({data.count})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Per-Stock Analysis Cards */}
          {report.positions.map(stock => (
            <div key={stock.symbol} className="card" style={{ marginBottom: '12px', padding: '0', overflow: 'hidden' }}>
              {/* Header */}
              <div
                onClick={() => setExpandedStock(expandedStock === stock.symbol ? null : stock.symbol)}
                style={{
                  padding: '14px 16px',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                  borderBottom: expandedStock === stock.symbol ? '1px solid #1f2630' : 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div>
                    <span style={{ fontSize: '15px', fontWeight: 700, color: '#c9d1d9' }}>{stock.symbol}</span>
                    <span style={{ fontSize: '11px', color: '#8b949e', marginLeft: '8px' }}>{stock.sector} • {stock.holdingDays}d</span>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '13px', color: stock.hasLivePrice === false ? '#d29922' : '#c9d1d9' }}>
                      ₹{stock.currentPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      {stock.hasLivePrice === false && <span style={{ fontSize: '10px', color: '#d29922' }}> (stale)</span>}
                    </div>
                    <div style={{ fontSize: '11px', color: stock.unrealizedPnlPercent >= 0 ? '#3fb950' : '#f85149' }}>
                      {stock.unrealizedPnlPercent >= 0 ? '+' : ''}{stock.unrealizedPnlPercent.toFixed(2)}%
                      ({stock.unrealizedPnl >= 0 ? '+' : ''}₹{stock.unrealizedPnl.toLocaleString('en-IN')})
                    </div>
                  </div>
                  <div style={{ fontSize: '11px', color: '#8b949e' }}>{expandedStock === stock.symbol ? '▲' : '▼'}</div>
                </div>
              </div>

              {/* Expanded Details */}
              {expandedStock === stock.symbol && (
                <div style={{ padding: '16px' }}>
                  {/* News & Sentiment */}
                  {stock.intelligence && stock.intelligence.newsHeadlines.length > 0 && (
                    <div style={{ marginBottom: '14px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#9da7b3' }}>RECENT NEWS</span>
                        {stock.intelligence.newsSentiment !== null && (
                          <span style={{
                            padding: '2px 8px', borderRadius: '10px', fontSize: '10px', fontWeight: 600,
                            background: stock.intelligence.newsSentiment > 20 ? '#12261a' : stock.intelligence.newsSentiment < -20 ? '#2d1416' : '#2e3642',
                            color: stock.intelligence.newsSentiment > 20 ? '#3fb950' : stock.intelligence.newsSentiment < -20 ? '#f85149' : '#9da7b3',
                          }}>
                            Sentiment: {stock.intelligence.newsSentiment > 20 ? 'Positive' : stock.intelligence.newsSentiment < -20 ? 'Negative' : 'Neutral'} ({stock.intelligence.newsSentiment > 0 ? '+' : ''}{stock.intelligence.newsSentiment})
                          </span>
                        )}
                      </div>
                      {stock.intelligence.newsHeadlines.slice(0, 5).map((h, i) => (
                        <div key={i} style={{ fontSize: '11px', color: '#c9d1d9', marginBottom: '3px', paddingLeft: '8px', borderLeft: '2px solid #2e3642' }}>
                          {h}
                        </div>
                      ))}
                      {stock.intelligence.newsSentimentFactors.length > 0 && (
                        <div style={{ marginTop: '6px', fontSize: '11px', color: '#b6dcff' }}>
                          Key factors: {stock.intelligence.newsSentimentFactors.join(' | ')}
                        </div>
                      )}
                      {stock.intelligence.newsRisks.length > 0 && (
                        <div style={{ marginTop: '3px', fontSize: '11px', color: '#ffa198' }}>
                          Risks: {stock.intelligence.newsRisks.join(' | ')}
                        </div>
                      )}
                      {stock.intelligence.newsOpportunities.length > 0 && (
                        <div style={{ marginTop: '3px', fontSize: '11px', color: '#aff5b4' }}>
                          Opportunities: {stock.intelligence.newsOpportunities.join(' | ')}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Derivatives / F&O Analysis */}
                  {stock.derivativesAnalysis?.available && (
                    <div style={{ marginBottom: '14px', padding: '12px', background: '#0e1116', borderRadius: '6px', border: '1px solid #1f2630' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#9da7b3' }}>F&O / DERIVATIVES</span>
                        <span style={{
                          padding: '2px 8px', borderRadius: '10px', fontSize: '10px', fontWeight: 600,
                          background: stock.derivativesAnalysis.sentimentScore > 10 ? '#12261a' : stock.derivativesAnalysis.sentimentScore < -10 ? '#2d1416' : '#2e3642',
                          color: stock.derivativesAnalysis.sentimentScore > 10 ? '#3fb950' : stock.derivativesAnalysis.sentimentScore < -10 ? '#f85149' : '#9da7b3',
                        }}>
                          {stock.derivativesAnalysis.sentiment.replace('_', ' ')} ({stock.derivativesAnalysis.sentimentScore > 0 ? '+' : ''}{stock.derivativesAnalysis.sentimentScore})
                        </span>
                      </div>
                      {/* Key metrics row */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))', gap: '8px', marginBottom: '10px' }}>
                        <div style={{ padding: '6px', background: '#161b22', borderRadius: '4px', textAlign: 'center' }}>
                          <div style={{ fontSize: '9px', color: '#8b949e' }}>PCR (OI)</div>
                          <div style={{ fontSize: '15px', fontWeight: 700, color: stock.derivativesAnalysis.putCallRatio > 1.2 ? '#3fb950' : stock.derivativesAnalysis.putCallRatio < 0.7 ? '#f85149' : '#d29922' }}>
                            {stock.derivativesAnalysis.putCallRatio.toFixed(2)}
                          </div>
                        </div>
                        <div style={{ padding: '6px', background: '#161b22', borderRadius: '4px', textAlign: 'center' }}>
                          <div style={{ fontSize: '9px', color: '#8b949e' }}>PCR (Vol)</div>
                          <div style={{ fontSize: '15px', fontWeight: 700, color: '#c9d1d9' }}>{stock.derivativesAnalysis.volumePCR.toFixed(2)}</div>
                        </div>
                        {stock.derivativesAnalysis.maxPainStrike && (
                          <div style={{ padding: '6px', background: '#161b22', borderRadius: '4px', textAlign: 'center' }}>
                            <div style={{ fontSize: '9px', color: '#8b949e' }}>Max Pain</div>
                            <div style={{ fontSize: '15px', fontWeight: 700, color: '#b6dcff' }}>₹{stock.derivativesAnalysis.maxPainStrike.toLocaleString('en-IN')}</div>
                          </div>
                        )}
                        {stock.derivativesAnalysis.highestPutOIStrike && (
                          <div style={{ padding: '6px', background: '#161b22', borderRadius: '4px', textAlign: 'center' }}>
                            <div style={{ fontSize: '9px', color: '#8b949e' }}>Put Support</div>
                            <div style={{ fontSize: '15px', fontWeight: 700, color: '#3fb950' }}>₹{stock.derivativesAnalysis.highestPutOIStrike.toLocaleString('en-IN')}</div>
                          </div>
                        )}
                        {stock.derivativesAnalysis.highestCallOIStrike && (
                          <div style={{ padding: '6px', background: '#161b22', borderRadius: '4px', textAlign: 'center' }}>
                            <div style={{ fontSize: '9px', color: '#8b949e' }}>Call Resistance</div>
                            <div style={{ fontSize: '15px', fontWeight: 700, color: '#f85149' }}>₹{stock.derivativesAnalysis.highestCallOIStrike.toLocaleString('en-IN')}</div>
                          </div>
                        )}
                      </div>
                      <div style={{ fontSize: '10px', color: '#8b949e', marginTop: '6px' }}>Expiry: {stock.derivativesAnalysis.expiry} | Call OI: {stock.derivativesAnalysis.totalCallOI.toLocaleString('en-IN')} | Put OI: {stock.derivativesAnalysis.totalPutOI.toLocaleString('en-IN')}</div>
                    </div>
                  )}

                  {/* Insider / Promoter Tracking */}
                  {stock.insiderAnalysis?.available && (
                    <div style={{ marginBottom: '14px', padding: '10px', background: '#161b22', borderRadius: '8px', border: '1px solid #1f2630' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#9da7b3' }}>INSIDER / PROMOTER ACTIVITY</span>
                        <span style={{
                          fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '4px',
                          background: stock.insiderAnalysis.score > 10 ? '#12261a' : stock.insiderAnalysis.score < -10 ? '#2d1416' : '#2e3642',
                          color: stock.insiderAnalysis.score > 10 ? '#3fb950' : stock.insiderAnalysis.score < -10 ? '#f85149' : '#9da7b3',
                        }}>
                          {stock.insiderAnalysis.sentiment} ({stock.insiderAnalysis.score > 0 ? '+' : ''}{stock.insiderAnalysis.score})
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '16px', marginBottom: '8px', flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontSize: '10px', color: '#8b949e' }}>Net Buy (Cr)</div>
                          <div style={{ fontSize: '15px', fontWeight: 700, color: stock.insiderAnalysis.netBuyValue > 0 ? '#3fb950' : stock.insiderAnalysis.netBuyValue < 0 ? '#f85149' : '#c9d1d9' }}>
                            ₹{stock.insiderAnalysis.netBuyValue.toFixed(1)}
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: '10px', color: '#8b949e' }}>Buyers</div>
                          <div style={{ fontSize: '15px', fontWeight: 700, color: '#3fb950' }}>{stock.insiderAnalysis.uniqueBuyers}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: '10px', color: '#8b949e' }}>Sellers</div>
                          <div style={{ fontSize: '15px', fontWeight: 700, color: '#f85149' }}>{stock.insiderAnalysis.uniqueSellers}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: '10px', color: '#8b949e' }}>Promoter</div>
                          <div style={{ fontSize: '15px', fontWeight: 700, color: stock.insiderAnalysis.promoterActivity === 'BUYING' ? '#3fb950' : stock.insiderAnalysis.promoterActivity === 'SELLING' ? '#f85149' : '#8b949e' }}>
                            {stock.insiderAnalysis.promoterActivity}
                          </div>
                        </div>
                      </div>
                      {stock.insiderAnalysis.signals.map((s, i) => (
                        <div key={i} style={{ fontSize: '12px', color: '#c9d1d9', marginBottom: '3px', paddingLeft: '8px', borderLeft: '2px solid #3d4756' }}>{s}</div>
                      ))}
                      {stock.insiderAnalysis.recentTrades.length > 0 && (
                        <div style={{ marginTop: '8px', fontSize: '10px', color: '#8b949e' }}>
                          Recent: {stock.insiderAnalysis.recentTrades.slice(0, 3).map(t =>
                            `${t.category} ${t.tradeType} ₹${(t.value / 1e7).toFixed(1)}Cr (${t.date.split('T')[0]})`
                          ).join(' | ')}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Delivery Volume Analysis */}
                  {stock.deliveryAnalysis?.available && (
                    <div style={{ marginBottom: '14px', padding: '10px', background: '#161b22', borderRadius: '8px', border: '1px solid #1f2630' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#9da7b3' }}>DELIVERY VOLUME</span>
                        <span style={{
                          fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '4px',
                          background: stock.deliveryAnalysis.pattern === 'ACCUMULATION' || stock.deliveryAnalysis.pattern === 'GENUINE' ? '#12261a' :
                                     stock.deliveryAnalysis.pattern === 'DISTRIBUTION' || stock.deliveryAnalysis.pattern === 'SPECULATIVE' ? '#2d1416' : '#2e3642',
                          color: stock.deliveryAnalysis.pattern === 'ACCUMULATION' || stock.deliveryAnalysis.pattern === 'GENUINE' ? '#3fb950' :
                                stock.deliveryAnalysis.pattern === 'DISTRIBUTION' || stock.deliveryAnalysis.pattern === 'SPECULATIVE' ? '#f85149' : '#9da7b3',
                        }}>
                          {stock.deliveryAnalysis.pattern} ({stock.deliveryAnalysis.score > 0 ? '+' : ''}{stock.deliveryAnalysis.score})
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '16px', marginBottom: '8px', flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontSize: '10px', color: '#8b949e' }}>Today</div>
                          <div style={{ fontSize: '15px', fontWeight: 700, color: stock.deliveryAnalysis.currentDeliveryPct > 65 ? '#3fb950' : stock.deliveryAnalysis.currentDeliveryPct < 35 ? '#f85149' : '#d29922' }}>
                            {stock.deliveryAnalysis.currentDeliveryPct}%
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: '10px', color: '#8b949e' }}>5D Avg</div>
                          <div style={{ fontSize: '15px', fontWeight: 700, color: '#c9d1d9' }}>{stock.deliveryAnalysis.avgDeliveryPct5d}%</div>
                        </div>
                        <div>
                          <div style={{ fontSize: '10px', color: '#8b949e' }}>20D Avg</div>
                          <div style={{ fontSize: '15px', fontWeight: 700, color: '#c9d1d9' }}>{stock.deliveryAnalysis.avgDeliveryPct20d}%</div>
                        </div>
                        <div>
                          <div style={{ fontSize: '10px', color: '#8b949e' }}>Trend</div>
                          <div style={{ fontSize: '15px', fontWeight: 700, color: stock.deliveryAnalysis.deliveryTrend === 'RISING' ? '#3fb950' : stock.deliveryAnalysis.deliveryTrend === 'FALLING' ? '#f85149' : '#d29922' }}>
                            {stock.deliveryAnalysis.deliveryTrend}
                          </div>
                        </div>
                      </div>
                      {stock.deliveryAnalysis.signals.map((s, i) => (
                        <div key={i} style={{ fontSize: '12px', color: '#c9d1d9', marginBottom: '3px', paddingLeft: '8px', borderLeft: '2px solid #3d4756' }}>{s}</div>
                      ))}
                    </div>
                  )}

                  {/* Catalysts */}
                  {stock.catalysts.length > 0 && (
                    <div style={{ marginBottom: '14px' }}>
                      <div style={{ fontSize: '11px', fontWeight: 600, color: '#9da7b3', marginBottom: '4px' }}>UPCOMING CATALYSTS</div>
                      {stock.catalysts.map((c, i) => (
                        <span key={i} style={{ display: 'inline-block', padding: '3px 8px', background: '#161b22', borderRadius: '4px', fontSize: '10px', color: '#b6dcff', marginRight: '6px', marginBottom: '4px' }}>
                          {c}
                        </span>
                      ))}
                    </div>
                  )}

                </div>
              )}
            </div>
          ))}

          {/* Timestamp */}
          <div style={{ fontSize: '10px', color: '#3d4756', textAlign: 'center', marginTop: '16px' }}>
            Analysis generated: {new Date(report.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Sub-components ─────────────────────────────────────────────────────────

function MetricBadge({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ padding: '6px 10px', background: '#161b22', borderRadius: '6px', textAlign: 'center', minWidth: '60px' }}>
      <div style={{ fontSize: '9px', color: '#8b949e', textTransform: 'uppercase' }}>{label}</div>
      <div style={{ fontSize: '13px', fontWeight: 700, color }}>{value}</div>
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  padding: '5px 8px',
  background: '#161b22',
  border: '1px solid #2e3642',
  borderRadius: '4px',
  color: '#c9d1d9',
  fontSize: '12px',
  width: '100px',
}
