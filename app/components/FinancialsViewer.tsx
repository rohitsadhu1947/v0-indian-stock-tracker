'use client'

import React, { useState, useEffect } from 'react'
import { Move } from './vt'

const VERDICT_WORDS: Record<string, string> = { STRONG: 'Strong', GOOD: 'Good', NEUTRAL: 'Mixed', WEAK: 'Weak', POOR: 'Poor' }
const NOTE_TONE: Record<string, string> = { positive: 'vt-up', negative: 'vt-down' }

interface QuarterlyData {
  quarter: string
  fiscalYear: string
  revenue: number | null
  operatingProfit: number | null
  netProfit: number | null
  eps: number | null
  operatingMargin: number | null
  endDate: string
}

interface StockFinancials {
  symbol: string
  quarters: QuarterlyData[]
  latestQuarter: string
  updatedAt: string
}

export default function FinancialsViewer() {
  const [stocks, setStocks] = useState<StockFinancials[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedStock, setSelectedStock] = useState<string | null>(null)
  const [stockDetails, setStockDetails] = useState<any>(null)
  const [loadingDetails, setLoadingDetails] = useState(false)

  // Fetch all stocks with data
  useEffect(() => {
    fetchStocks()
  }, [])

  const fetchStocks = async () => {
    try {
      const response = await fetch('/api/financials/list')
      const data = await response.json()
      if (data.success) {
        setStocks(data.stocks)
      }
    } catch (err) {
      console.error('Failed to fetch stocks:', err)
    } finally {
      setLoading(false)
    }
  }

  // Fetch details for a stock
  const fetchStockDetails = async (symbol: string) => {
    setLoadingDetails(true)
    try {
      const response = await fetch(`/api/financials/${symbol}`)
      const data = await response.json()
      setStockDetails(data)
      setSelectedStock(symbol)
    } catch (err) {
      console.error('Failed to fetch stock details:', err)
    } finally {
      setLoadingDetails(false)
    }
  }

  // Delete stock data
  const deleteStock = async (symbol: string) => {
    if (!confirm(`Delete all saved numbers for ${symbol}?`)) return
    
    try {
      const response = await fetch(`/api/financials/${symbol}`, {
        method: 'DELETE'
      })
      if (response.ok) {
        setStocks(stocks.filter(s => s.symbol !== symbol))
        if (selectedStock === symbol) {
          setSelectedStock(null)
          setStockDetails(null)
        }
      }
    } catch (err) {
      console.error('Failed to delete:', err)
    }
  }

  const formatNumber = (num: number | null) => {
    if (num === null || num === undefined) return '-'
    return num.toLocaleString('en-IN', { maximumFractionDigits: 2 })
  }

  const formatPercent = (num: number | null) => {
    if (num === null || num === undefined) return '-'
    return `${num.toFixed(1)}%`
  }

  // Calculate growth
  const calcGrowth = (current: number | null, previous: number | null) => {
    if (!current || !previous || previous === 0) return null
    return ((current - previous) / previous) * 100
  }

  const [moreColumns, setMoreColumns] = useState(false)

  if (loading) return <div className="loading">Loading…</div>
  if (stocks.length === 0) return <div className="vt-card-dashed vt-muted">No company numbers yet. Add some under &quot;Add numbers&quot;.</div>

  return (
    <div className="vt-stack">
      <div className="vt-soft">Pick a company to see its quarterly numbers.</div>

      <div className="vt-chips" role="group" aria-label="Pick a company">
        {stocks.map(stock => (
          <button
            key={stock.symbol}
            className="vt-chip"
            aria-pressed={selectedStock === stock.symbol}
            title={`${stock.quarters.length} quarters, latest ${stock.latestQuarter}`}
            onClick={() => fetchStockDetails(stock.symbol)}
          >
            {stock.symbol}<span className="vt-count">{stock.quarters.length}</span>
          </button>
        ))}
      </div>

      {loadingDetails && <div className="loading">Loading…</div>}

      {selectedStock && !loadingDetails && stockDetails && (
        <section className="vt-card vt-stack">
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <h3 className="vt-h3">
              {stockDetails.symbol}
              {stockDetails.analysis?.verdict && (
                <span className="vt-tag vt-tag-off" style={{ marginLeft: 10 }}>
                  {(VERDICT_WORDS[stockDetails.analysis.verdict] ?? String(stockDetails.analysis.verdict)).toUpperCase()} NUMBERS
                </span>
              )}
            </h3>
            <button className="vt-chip" aria-pressed={moreColumns} onClick={() => setMoreColumns(v => !v)}>More columns</button>
          </div>

          {stockDetails.analysis?.signals?.length > 0 && (
            <div className="vt-stack" style={{ gap: 4, fontSize: 14 }}>
              {stockDetails.analysis.signals.map((signal: { type: string, message: string }, i: number) => (
                <div key={i} className={NOTE_TONE[signal.type] ?? 'vt-soft'}>{signal.message}</div>
              ))}
            </div>
          )}

          <div className="vt-scroll-x">
            <table className="vt-table">
              <thead>
                <tr>
                  <th>Quarter</th>
                  <th>Sales</th>
                  {moreColumns && <th>Business profit</th>}
                  <th>Profit</th>
                  {moreColumns && <th>Profit per share</th>}
                  {moreColumns && <th>Vs last quarter</th>}
                  <th>Vs last year</th>
                </tr>
              </thead>
              <tbody>
                {stockDetails.quarterly?.map((q: any, idx: number) => {
                  const prevQ = stockDetails.quarterly[idx + 1]
                  const yoyQ = stockDetails.quarterly[idx + 4]
                  const qoqGrowth = calcGrowth(q.netProfit, prevQ?.netProfit)
                  const yoyGrowth = calcGrowth(q.netProfit, yoyQ?.netProfit)

                  return (
                    <tr key={`${q.quarter}-${q.fiscalYear}`}>
                      <td style={{ whiteSpace: 'nowrap', fontWeight: idx === 0 ? 700 : undefined }}>{q.quarter} {q.fiscalYear}</td>
                      <td className="vt-mono" style={{ whiteSpace: 'nowrap' }}>{formatNumber(q.revenue)}</td>
                      {moreColumns && <td className="vt-mono" style={{ whiteSpace: 'nowrap' }}>{formatNumber(q.operatingProfit)}</td>}
                      <td className="vt-mono" style={{ whiteSpace: 'nowrap' }}>{formatNumber(q.netProfit)}</td>
                      {moreColumns && <td className="vt-mono" style={{ whiteSpace: 'nowrap' }}>{q.eps == null ? '-' : `₹${formatNumber(q.eps)}`}</td>}
                      {moreColumns && <td style={{ whiteSpace: 'nowrap' }}>{qoqGrowth === null ? '-' : <Move pct={qoqGrowth} />}</td>}
                      <td style={{ whiteSpace: 'nowrap' }}>{yoyGrowth === null ? '-' : <Move pct={yoyGrowth} />}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="vt-muted vt-small">Money is in crore rupees. The growth columns compare profit.</div>
          <div>
            <button className="vt-link-btn vt-small" onClick={() => deleteStock(stockDetails.symbol)}>Delete these numbers</button>
          </div>
        </section>
      )}
    </div>
  )
}
