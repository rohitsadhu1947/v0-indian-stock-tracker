'use client'

import React, { useState, useEffect } from 'react'
import { plainWords } from '@/lib/today/plain'
import { More, Stat, rupees, signedPct, toneOf } from './vt'

/** "STRONG_BUY" as "Strong buy". */
const sentenceCase = (text: unknown) => { const t = String(text ?? '').replace(/_/g, ' ').toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1) }
const DIRECTION: Record<string, string> = { UPTREND: 'Rising', DOWNTREND: 'Falling', SIDEWAYS: 'Flat' }
const IDEA: Record<string, string> = { LONG: 'Buy idea', SHORT: 'Sell short idea', WAIT: 'Wait' }
const count = (n: unknown) => (typeof n === 'number' ? n.toLocaleString('en-IN') : '0')
const crore = (n: unknown) => (typeof n === 'number' ? `₹${n.toLocaleString('en-IN')} crore` : 'n/a')

function Line({ label, children, tone }: { label: string; children: React.ReactNode; tone?: string }) {
  return <div className="vt-row"><span className="vt-muted">{label}</span><span className={`vt-mono ${tone ?? ''}`} style={{ textAlign: 'right' }}>{children}</span></div>
}

interface AnalysisResult {
  success: boolean
  symbol: string
  analysisDate: string
  priceSetup: any
  financialTrend: any
  earningsReactions: any
  news: any[]
  sentiment: any
  options: any
  verdict: {
    recommendation: string
    confidence: string
    score: number
    breakdown: Record<string, number>
    tradePlan: any
    riskFactors: string[]
    summary: string
  }
}

interface StockData {
  symbol: string
  quarters: number
  latestQuarter: string
}

export default function EarningsAnalyzer() {
  const [stocks, setStocks] = useState<StockData[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedStock, setSelectedStock] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Fetch available stocks
  useEffect(() => {
    fetchStocks()
  }, [])

  const fetchStocks = async () => {
    try {
      const response = await fetch('/api/financials/list')
      const data = await response.json()
      if (data.success) {
        setStocks(data.stocks.map((s: any) => ({
          symbol: s.symbol,
          quarters: s.quarterCount || s.quarters?.length || 0,
          latestQuarter: s.latestQuarter
        })))
      }
    } catch (err) {
      console.error('Failed to fetch stocks:', err)
    } finally {
      setLoading(false)
    }
  }

  const runAnalysis = async (symbol: string) => {
    setAnalyzing(true)
    setError(null)
    setSelectedStock(symbol)
    setAnalysis(null)

    try {
      const response = await fetch(`/api/earnings/pre-analysis/${symbol}`)
      const data = await response.json()
      
      if (data.success) {
        setAnalysis(data)
      } else {
        setError(data.error || 'The check did not work. Please try again.')
      }
    } catch (err: any) {
      setError(err.message || 'The check did not work. Please try again.')
    } finally {
      setAnalyzing(false)
    }
  }

  const viewTone = (rec: string) => (rec.includes('BUY') ? 'vt-up' : rec.includes('SELL') ? 'vt-down' : undefined)
  const scoreTone = (score: number) => (score >= 30 ? 'vt-up' : score >= 0 ? undefined : 'vt-down')

  if (loading) return <div className="loading">Loading…</div>
  if (stocks.length === 0) return <div className="vt-card-dashed vt-muted">No company numbers yet. Add some under &quot;Add numbers&quot; first.</div>

  const plan = analysis?.verdict.tradePlan
  const price = analysis?.priceSetup?.available ? analysis.priceSetup : null
  const numbers = analysis?.financialTrend?.available ? analysis.financialTrend : null
  const past = analysis?.earningsReactions?.available ? analysis.earningsReactions : null
  const options = analysis?.options

  return (
    <div className="vt-stack">
      <div>
        <div className="vt-soft">Pick a stock to see how it looks before its results.</div>
        <div className="vt-muted vt-small">Info only. We have not checked this tool. Do not trade on it.</div>
      </div>

      <div className="vt-chips" role="group" aria-label="Pick a stock">
        {stocks.map(stock => (
          <button
            key={stock.symbol}
            className="vt-chip"
            aria-pressed={selectedStock === stock.symbol}
            title={`${stock.quarters} quarters of numbers`}
            onClick={() => runAnalysis(stock.symbol)}
            disabled={analyzing}
          >
            {stock.symbol}
          </button>
        ))}
      </div>

      {analyzing && <div className="loading">Checking {selectedStock}…</div>}
      {error && <div className="error">{error}</div>}

      {analysis && !analyzing && (
        <section className="vt-card vt-stack">
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <h3 className="vt-h3">{analysis.symbol}</h3>
            <span className="vt-tag vt-tag-off">INFO ONLY</span>
          </div>

          <div className="vt-grid-2" style={{ gap: 8 }}>
            <Stat label="This tool's view" value={sentenceCase(analysis.verdict.recommendation)} tone={viewTone(analysis.verdict.recommendation)} />
            {price && <Stat label="Price" value={rupees(Number(price.currentPrice))} />}
            {numbers && (
              <Stat
                label="Profit vs last year"
                value={numbers.growth.yoyProfit ? signedPct(numbers.growth.yoyProfit) : 'n/a'}
                tone={toneOf(numbers.growth.yoyProfit || null)}
              />
            )}
            {past && <Stat label="Usual move on results" value={`±${past.summary.avgAbsoluteMove}%`} />}
          </div>

          {analysis.verdict.summary && <div className="vt-soft">{plainWords(analysis.verdict.summary)}</div>}

          {analysis.verdict.riskFactors.length > 0 && (
            <div className="vt-note vt-stack" style={{ gap: 4 }}>
              <div style={{ fontWeight: 600 }}>What could go wrong</div>
              {analysis.verdict.riskFactors.map((risk, i) => <div key={i} className="vt-soft">· {plainWords(risk)}</div>)}
            </div>
          )}

          {plan && (
            <More summary="The tool's trade idea">
              <div className="vt-stack" style={{ gap: 6 }}>
                <div>This idea is not checked. It is not a step for you to follow.</div>
                <Line label="Idea">{IDEA[plan.action] ?? sentenceCase(plan.action)}</Line>
                {plan.expectedMove && <Line label="Move it expects">{plan.expectedMove}</Line>}
                {plan.action === 'WAIT' ? (
                  <>
                    {plan.recommendation && <div>{plainWords(String(plan.recommendation))}</div>}
                    <Line label="Price">₹{plan.currentPrice}</Line>
                  </>
                ) : (
                  <>
                    <Line label="Enter near">₹{plan.entry}</Line>
                    <Line label={plan.action === 'SHORT' ? 'Get out if it rises to' : 'Sell if it falls to'} tone="vt-down">
                      ₹{plan.stopLoss}{plan.stopLossPercent ? ` (${plan.stopLossPercent})` : ''}
                    </Line>
                    <Line label="First target" tone="vt-up">₹{plan.target1}{plan.target1Percent ? ` (${plan.target1Percent})` : ''}</Line>
                    <Line label="Second target" tone="vt-up">₹{plan.target2}{plan.target2Percent ? ` (${plan.target2Percent})` : ''}</Line>
                    <Line label="How much">{plan.positionSize}</Line>
                    <Line label="Risk to reward">{plan.riskReward}</Line>
                    <Line label="Hold for">{plan.holdingPeriod}</Line>
                    {plan.timing && <Line label="When">{plan.timing}</Line>}
                    {plan.maxPain && <Line label="Price options point to">₹{plan.maxPain}</Line>}
                    {plan.optionsContext && <div>{plan.optionsContext}</div>}
                  </>
                )}
              </div>
            </More>
          )}

          <More summary="How it scored">
            <div className="vt-stack" style={{ gap: 6 }}>
              <Line label="How sure the tool is">{sentenceCase(analysis.verdict.confidence)}</Line>
              <Line label="Total score" tone={scoreTone(analysis.verdict.score)}>{analysis.verdict.score}</Line>
              {Object.entries(analysis.verdict.breakdown).map(([key, value]) => (
                <Line key={key} label={sentenceCase(key.replace(/([A-Z])/g, ' $1'))} tone={scoreTone(value as number)}>
                  {(value as number) > 0 ? '+' : ''}{value}
                </Line>
              ))}
            </div>
          </More>

          {(price || numbers || past) && (
            <More summary="Price and company numbers">
              <div className="vt-stack" style={{ gap: 6 }}>
                {price && (
                  <>
                    <Line label="Direction" tone={price.trend === 'UPTREND' ? 'vt-up' : price.trend === 'DOWNTREND' ? 'vt-down' : undefined}>
                      {DIRECTION[price.trend] ?? sentenceCase(price.trend)}
                    </Line>
                    {price.momentum?.thirtyDay != null && (
                      <Line label="Last 30 days" tone={toneOf(price.momentum.thirtyDay)}>{price.momentum.thirtyDay > 0 ? '+' : ''}{price.momentum.thirtyDay}%</Line>
                    )}
                    {price.levels?.support30D != null && <Line label="30-day low area">₹{price.levels.support30D.toFixed(2)}</Line>}
                    {price.levels?.resistance30D != null && <Line label="30-day high area">₹{price.levels.resistance30D.toFixed(2)}</Line>}
                    {price.volatility?.avgDailyRange != null && <Line label="Usual daily swing">{price.volatility.avgDailyRange}%</Line>}
                    {price.note && <div>{plainWords(String(price.note))}</div>}
                  </>
                )}
                {numbers && (
                  <>
                    <Line label="Latest quarter">{numbers.latestQuarter}</Line>
                    <Line label="Sales">{crore(numbers.metrics.revenue)}</Line>
                    <Line label="Profit">{crore(numbers.metrics.netProfit)}</Line>
                    <Line label="Profit per ₹100 of sales" tone={numbers.marginTrend === 'EXPANDING' ? 'vt-up' : 'vt-down'}>
                      {numbers.marginTrend === 'EXPANDING' ? 'Growing' : numbers.marginTrend === 'CONTRACTING' ? 'Shrinking' : sentenceCase(numbers.marginTrend)}
                    </Line>
                    <Line label="Quarters of growth in a row">{numbers.consecutiveGrowthQuarters}</Line>
                  </>
                )}
                {past && (
                  <>
                    <Line label="Went up after results" tone="vt-up">{past.summary.positiveReactions}</Line>
                    <Line label="Went down after results" tone="vt-down">{past.summary.negativeReactions}</Line>
                    <Line label="Pattern">{sentenceCase(past.summary.consistency)}</Line>
                    {past.reactions.slice(0, 4).map((r: any, i: number) => (
                      <Line key={i} label={`After ${r.quarter} results`} tone={toneOf(r.oneDayMove)}>{r.oneDayMove > 0 ? '+' : ''}{r.oneDayMove}%</Line>
                    ))}
                  </>
                )}
              </div>
            </More>
          )}

          <More summary="News">
            {analysis.sentiment?.available ? (
              <div className="vt-stack" style={{ gap: 6 }}>
                <Line label={`Mood of ${analysis.sentiment.breakdown.total} articles`} tone={scoreTone(analysis.sentiment.score)}>{sentenceCase(analysis.sentiment.label)}</Line>
                {analysis.news.slice(0, 5).map((n: any, i: number) => (
                  <div key={i}>
                    <div style={{ color: 'var(--vt-text)' }}>{n.title}</div>
                    <div>{n.source} · {new Date(n.pubDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div>No recent news found.</div>
            )}
          </More>

          <More summary="Options">
            {options?.available ? (
              <div className="vt-stack" style={{ gap: 6 }}>
                <Line label="Options mood" tone={options.sentiment?.includes('BULLISH') ? 'vt-up' : options.sentiment?.includes('BEARISH') ? 'vt-down' : undefined}>
                  {sentenceCase(options.sentiment)}
                </Line>
                <Line label="Puts for each call, open">{options.putCallRatio}</Line>
                <Line label="Puts for each call, traded">{options.volumePCR || '-'}</Line>
                {options.maxPainStrike && <Line label="Price options point to">₹{options.maxPainStrike}</Line>}
                <Line label="Options end on">{new Date(options.expiry).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Line>
                <Line label="Calls open / traded">{count(options.openInterest?.calls)} / {count(options.volume?.calls)}</Line>
                <Line label="Puts open / traded">{count(options.openInterest?.puts)} / {count(options.volume?.puts)}</Line>
                {options.interpretation && <div>{options.interpretation}</div>}
              </div>
            ) : (
              <div>
                {options?.message || 'No options data for this stock.'}
                {options?.notInFnO && ' Only about 200 big stocks have options.'}
              </div>
            )}
          </More>
        </section>
      )}
    </div>
  )
}
