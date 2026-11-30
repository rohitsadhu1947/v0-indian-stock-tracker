'use client'

import React, { memo, useEffect, useState } from 'react'
import { useUIStore } from '@/lib/stores/ui-store'
import { useWatchlistStore } from '@/lib/stores/watchlist-store'
import { useAuthStore } from '@/lib/stores/auth-store'
import {
  calculateFundamentalScore,
  formatLargeNumber,
  getCompanySize,
} from '@/lib/fundamentals-utils'
import { More, Stat } from './vt'

// The score's rating, said as a plain description of the numbers
const RATING_WORDS: Record<string, string> = {
  EXCELLENT: 'very strong numbers',
  GOOD: 'strong numbers',
  FAIR: 'mixed numbers',
  POOR: 'weak numbers',
  'VERY POOR': 'very weak numbers',
}

const moodWord = (mood: string) => (mood === 'POSITIVE' ? 'Positive' : mood === 'NEGATIVE' ? 'Negative' : 'Neutral')
const moodTone = (mood: string) => (mood === 'POSITIVE' ? 'vt-up' : mood === 'NEGATIVE' ? 'vt-down' : undefined)

function MoodTag({ mood }: { mood: string }) {
  const cls = mood === 'POSITIVE' ? 'vt-tag vt-tag-buy' : mood === 'NEGATIVE' ? 'vt-tag vt-tag-sell' : 'vt-tag vt-tag-off'
  return <span className={cls}>{moodWord(mood).toUpperCase()}</span>
}

function Row({ label, tone, children }: { label: string; tone?: string; children: React.ReactNode }) {
  return (
    <div className="vt-row">
      <span className="vt-muted">{label}</span>
      <span className={`vt-mono ${tone ?? ''}`}>{children}</span>
    </div>
  )
}

/** The first three headlines of one kind of news */
function Headlines({ title, items }: { title: string; items: any[] }) {
  return (
    <div className="vt-stack" style={{ gap: 8 }}>
      <h4 className="vt-sub">{title} <span className="vt-count">{items.length}</span></h4>
      {items.slice(0, 3).map((item: any, idx: number) => (
        <div key={idx} className="vt-small" style={{ paddingTop: 8, borderTop: '1px solid var(--vt-line-soft)' }}>
          <div className="vt-soft">{item.title.substring(0, 60)}...</div>
          <div className="vt-muted">{item.source}{item.sentiment?.label ? ` · ${moodWord(item.sentiment.label)}` : ''}</div>
        </div>
      ))}
    </div>
  )
}

export default memo(function FundamentalsTab() {
  const {
    fundamentalData, setFundamentalData,
    fundamentalScore, setFundamentalScore,
    fundamentalSymbol, setFundamentalSymbol,
    fundamentalExchange, setFundamentalExchange,
    isFetchingFundamentals, setIsFetchingFundamentals,
    stockNews, setStockNews,
    marketNews, setMarketNews,
    isFetchingNews, setIsFetchingNews,
    newsTab, setNewsTab,
    stockSentiment, setStockSentiment,
    marketSentiment, setMarketSentiment,
    multiLayerNews, setMultiLayerNews,
    error, setError,
  } = useUIStore()

  const { watchlist, stockData } = useWatchlistStore()
  const { authStatus } = useAuthStore()
  // Which half of the result is on screen
  const [view, setView] = useState<'numbers' | 'news'>('numbers')

  // ─── Functions ─────────────────────────────────────────────────────────────

  async function fetchMultiLayerNews(symbol?: string) {
    const targetSymbol = symbol || fundamentalSymbol.trim().toUpperCase()

    if (!targetSymbol) {
      alert('Please enter a stock symbol first')
      return
    }

    setIsFetchingNews(true)

    try {
      console.log(`🎯 Fetching multi-layer news for ${targetSymbol}...`)

      const response = await fetch(`/api/news/multi-layer?symbol=${targetSymbol}&exchange=${fundamentalExchange}`)

      if (!response.ok) {
        throw new Error('Failed to fetch multi-layer news')
      }

      const result = await response.json()

      if (result.success) {
        setMultiLayerNews(result)
        setStockNews(result.stockNews.news)
        setStockSentiment(result.stockNews.sentiment)
        console.log(`✅ Multi-layer analysis complete for ${targetSymbol}`)
        console.log(`   📰 Stock: ${result.stockNews.sentiment.aggregate.overall}`)
        if (result.sectorNews) console.log(`   🏢 Sector: ${result.sectorNews.sentiment.aggregate.overall}`)
        if (result.macroNews) console.log(`   🌍 Macro: ${result.macroNews.sentiment.aggregate.overall}`)
      }

    } catch (error: any) {
      console.error('❌ Error fetching multi-layer news:', error)
      alert(`Could not load the news: ${error.message}`)
    } finally {
      setIsFetchingNews(false)
    }
  }

  async function fetchStockNews(symbol?: string) {
    const targetSymbol = symbol || fundamentalSymbol.trim().toUpperCase()

    if (!targetSymbol) {
      alert('Please enter a stock symbol first')
      return
    }

    setIsFetchingNews(true)

    try {
      console.log(`📰 Fetching news for ${targetSymbol}...`)

      const response = await fetch(`/api/news/quote?symbol=${targetSymbol}&exchange=${fundamentalExchange}`)

      if (!response.ok) {
        throw new Error('Failed to fetch news')
      }

      const result = await response.json()

      if (result.success && result.news) {
        setStockNews(result.news)
        setStockSentiment(result.sentiment)
        console.log(`✅ Loaded ${result.count} news items for ${targetSymbol}`)
        console.log(`📊 Sentiment: ${result.sentiment.aggregate.overall}`)
      }

    } catch (error: any) {
      console.error('❌ Error fetching stock news:', error)
      alert(`Could not load the news: ${error.message}`)
    } finally {
      setIsFetchingNews(false)
    }
  }

  async function fetchMarketNews() {
    setIsFetchingNews(true)

    try {
      console.log('📰 Fetching market news...')

      const response = await fetch('/api/news/market')

      if (!response.ok) {
        throw new Error('Failed to fetch market news')
      }

      const result = await response.json()

      if (result.success && result.news) {
        setMarketNews(result.news)
        setMarketSentiment(result.sentiment)
        console.log(`✅ Loaded ${result.count} market news items`)
        console.log(`📊 Market Sentiment: ${result.sentiment.aggregate.overall}`)
      }

    } catch (error: any) {
      console.error('❌ Error fetching market news:', error)
      alert(`Could not load the market news: ${error.message}`)
    } finally {
      setIsFetchingNews(false)
    }
  }

  async function fetchFundamentals() {
    const symbol = fundamentalSymbol.trim().toUpperCase()

    if (!symbol) {
      alert('Please enter a stock symbol')
      return
    }

    setIsFetchingFundamentals(true)
    setFundamentalData(null)
    setFundamentalScore(null)

    try {
      console.log(`📊 Fetching fundamentals for ${symbol}...`)

      const response = await fetch(`/api/fundamentals/quote?symbol=${symbol}&exchange=${fundamentalExchange}`)

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to fetch fundamentals')
      }

      const result = await response.json()

      if (result.success && result.data) {
        setFundamentalData(result.data)

        const score = calculateFundamentalScore(result.data)
        setFundamentalScore(score)

        console.log(`✅ ${symbol} fundamentals loaded`)
        console.log(`   Score: ${score.overall}/100 (${score.rating})`)

        fetchMultiLayerNews(symbol)
      } else {
        throw new Error('No data received')
      }

    } catch (error: any) {
      console.error('❌ Error fetching fundamentals:', error)

      let errorMessage = error.message || 'Unknown error'
      let suggestion = 'Try different exchange (NSE/BSE) or check symbol spelling.'

      if (error.message.includes('Failed to fetch fundamental data')) {
        errorMessage = `Could not fetch data for ${symbol}`
        suggestion = 'This could be due to:\n• Invalid symbol name\n• Yahoo Finance API issue\n• Network connectivity\n• Symbol not available on selected exchange\n\nCheck browser console for detailed error logs.'
      }

      alert(`${errorMessage}\n\n${suggestion}`)
    } finally {
      setIsFetchingFundamentals(false)
    }
  }

  // ─── JSX ────────────────────────────────────────────────────────────────────

  const scoreTone = (n: number) => (n >= 70 ? 'var(--vt-up)' : n >= 50 ? 'var(--vt-paper-text)' : 'var(--vt-down)')
  const newsList = newsTab === 'stock' ? stockNews : marketNews

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 12 }}>
        <div className="vt-stack" style={{ gap: 4 }}>
          <h1 className="vt-h1">Fundamentals</h1>
          <div className="vt-muted">Company numbers and recent news for one stock.</div>
        </div>
        <div className="vt-note">
          Information only. Nothing on this page is a tested trading rule, and nothing here tells you what to do with a stock.
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
          <label className="vt-field" style={{ flex: '1 1 200px', maxWidth: 320 }}>Stock symbol
            <input
              type="text"
              value={fundamentalSymbol}
              onChange={(e) => setFundamentalSymbol(e.target.value.toUpperCase())}
              onKeyPress={(e) => e.key === 'Enter' && fetchFundamentals()}
              placeholder="For example RELIANCE or TCS"
              style={{ width: '100%' }}
            />
          </label>
          <label className="vt-field">Exchange
            <select
              value={fundamentalExchange}
              onChange={(e) => setFundamentalExchange(e.target.value as 'NSE' | 'BSE')}
              style={{ width: 100 }}
            >
              <option value="NSE">NSE</option>
              <option value="BSE">BSE</option>
            </select>
          </label>
          <button className="vt-btn-primary" onClick={fetchFundamentals} disabled={isFetchingFundamentals || !fundamentalSymbol}>
            {isFetchingFundamentals ? 'Loading…' : 'Show the numbers'}
          </button>
        </div>
      </section>

      {isFetchingFundamentals && <div className="loading">Loading the company numbers…</div>}

      {fundamentalData && fundamentalScore && !isFetchingFundamentals && (
        <>
          {/* Company and score */}
          <section className="vt-card vt-stack" style={{ gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
              <div>
                <h2 className="vt-h3">{fundamentalData.symbol}</h2>
                <div className="vt-soft">{fundamentalData.companyName}</div>
                {fundamentalData.sector && (
                  <div className="vt-muted vt-small">{fundamentalData.sector} · {getCompanySize(fundamentalData.marketCap)}</div>
                )}
              </div>
              <div className="vt-stack" style={{ gap: 4, alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontWeight: 600 }}>
                    Score <span className="vt-mono" style={{ color: scoreTone(fundamentalScore.overall), fontSize: 19 }}>{fundamentalScore.overall}</span> of 100: {RATING_WORDS[fundamentalScore.rating] ?? 'no description'}
                  </span>
                  <span className="vt-tag vt-tag-off">NOT TESTED</span>
                </div>
                <div className="vt-muted vt-small">The score has not been tested as a way to pick stocks.</div>
              </div>
            </div>

            <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <Stat label="Valuation" value={`${fundamentalScore.valuation}/100`} note="P/E, P/B, dividend yield" />
              <Stat label="Profitability" value={`${fundamentalScore.profitability}/100`} note="ROE, profit margins" />
              <Stat label="Financial health" value={`${fundamentalScore.financial_health}/100`} note="Debt and cash ratios" />
              <Stat label="Growth" value={`${fundamentalScore.growth}/100`} note="Revenue and earnings growth" />
            </div>

            {fundamentalScore.reasons.length > 0 && (
              <More summary={`What moved the score (${fundamentalScore.reasons.length})`}>
                <ul style={{ lineHeight: 1.8 }}>
                  {fundamentalScore.reasons.map((reason: string, idx: number) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              </More>
            )}
            <More summary="What the score and the short names mean">
              The score adds up points for each number below: more points for a low price against profit, high profit, low debt and
              fast growth. Each of the four parts is out of 100 and the total is out of 100. <b>P/E</b> is the share price divided by
              profit per share. <b>P/B</b> is the share price divided by the company&apos;s net assets per share. <b>EPS</b> is profit per
              share. <b>ROE</b> is profit as a share of the owners&apos; money in the business. <b>Debt/Equity</b> is debt divided by the
              owners&apos; money. <b>Current ratio</b> and <b>quick ratio</b> compare what the company can turn into cash soon with what
              it must pay soon. <b>Beta</b> says how much the stock has moved when the market moved: above 1 means more than the market.
            </More>
          </section>

          <div className="vt-chips" role="group" aria-label="Choose what to see">
            <button className="vt-chip" aria-pressed={view === 'numbers'} onClick={() => setView('numbers')}>Numbers</button>
            <button className="vt-chip" aria-pressed={view === 'news'} onClick={() => setView('news')}>News</button>
          </div>

          {view === 'numbers' && (
            <section className="vt-stack" style={{ gap: 16 }}>
              <div className="vt-cards" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                <div className="vt-card vt-stack" style={{ gap: 8 }}>
                  <h3 className="vt-sub">Valuation</h3>
                  <Row label="Market cap">{formatLargeNumber(fundamentalData.marketCap)}</Row>
                  {fundamentalData.peRatio && <Row label="P/E ratio">{fundamentalData.peRatio.toFixed(2)}</Row>}
                  {fundamentalData.pbRatio && <Row label="P/B ratio">{fundamentalData.pbRatio.toFixed(2)}</Row>}
                  {fundamentalData.dividendYield && <Row label="Dividend yield">{(fundamentalData.dividendYield * 100).toFixed(2)}%</Row>}
                  {fundamentalData.eps && <Row label="EPS">₹{fundamentalData.eps.toFixed(2)}</Row>}
                </div>

                <div className="vt-card vt-stack" style={{ gap: 8 }}>
                  <h3 className="vt-sub">Profitability</h3>
                  {fundamentalData.roe && (
                    <Row label="ROE" tone={fundamentalData.roe > 0.15 ? 'vt-up' : undefined}>{(fundamentalData.roe * 100).toFixed(2)}%</Row>
                  )}
                  {fundamentalData.profitMargin && <Row label="Profit margin">{(fundamentalData.profitMargin * 100).toFixed(2)}%</Row>}
                  {fundamentalData.operatingMargin && <Row label="Operating margin">{(fundamentalData.operatingMargin * 100).toFixed(2)}%</Row>}
                </div>

                <div className="vt-card vt-stack" style={{ gap: 8 }}>
                  <h3 className="vt-sub">Financial health</h3>
                  {fundamentalData.debtToEquity !== undefined && (
                    <Row label="Debt/Equity" tone={fundamentalData.debtToEquity < 0.5 ? 'vt-up' : fundamentalData.debtToEquity > 2 ? 'vt-down' : undefined}>
                      {fundamentalData.debtToEquity.toFixed(2)}
                    </Row>
                  )}
                  {fundamentalData.currentRatio && <Row label="Current ratio">{fundamentalData.currentRatio.toFixed(2)}</Row>}
                  {fundamentalData.quickRatio && <Row label="Quick ratio">{fundamentalData.quickRatio.toFixed(2)}</Row>}
                </div>

                <div className="vt-card vt-stack" style={{ gap: 8 }}>
                  <h3 className="vt-sub">Growth</h3>
                  {fundamentalData.revenueGrowth && (
                    <Row label="Revenue growth" tone={fundamentalData.revenueGrowth > 0.15 ? 'vt-up' : fundamentalData.revenueGrowth < 0 ? 'vt-down' : undefined}>
                      {(fundamentalData.revenueGrowth * 100).toFixed(2)}%
                    </Row>
                  )}
                  {fundamentalData.earningsGrowth && (
                    <Row label="Earnings growth" tone={fundamentalData.earningsGrowth > 0.15 ? 'vt-up' : fundamentalData.earningsGrowth < 0 ? 'vt-down' : undefined}>
                      {(fundamentalData.earningsGrowth * 100).toFixed(2)}%
                    </Row>
                  )}
                </div>
              </div>

              <div className="vt-card vt-stack" style={{ gap: 12 }}>
                <h3 className="vt-sub">Market data</h3>
                <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                  {fundamentalData.fiftyTwoWeekHigh && <Stat label="52-week high" value={`₹${fundamentalData.fiftyTwoWeekHigh.toFixed(2)}`} />}
                  {fundamentalData.fiftyTwoWeekLow && <Stat label="52-week low" value={`₹${fundamentalData.fiftyTwoWeekLow.toFixed(2)}`} />}
                  {fundamentalData.beta && <Stat label="Beta" value={fundamentalData.beta.toFixed(2)} />}
                  {fundamentalData.averageVolume && <Stat label="Average volume" value={`${(fundamentalData.averageVolume / 1000000).toFixed(2)}M`} note="shares a day" />}
                </div>
              </div>
            </section>
          )}

          {view === 'news' && (
            <section className="vt-card vt-stack" style={{ gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div className="vt-chips" role="group" aria-label="Choose the news to see">
                  <button
                    className="vt-chip"
                    aria-pressed={newsTab === 'multi'}
                    onClick={() => {
                      setNewsTab('multi')
                      if (!multiLayerNews) fetchMultiLayerNews()
                    }}
                  >
                    Stock, sector and economy
                  </button>
                  <button
                    className="vt-chip"
                    aria-pressed={newsTab === 'stock'}
                    onClick={() => {
                      setNewsTab('stock')
                      if (stockNews.length === 0) fetchStockNews()
                    }}
                  >
                    {fundamentalData.symbol} news
                  </button>
                  <button
                    className="vt-chip"
                    aria-pressed={newsTab === 'market'}
                    onClick={() => {
                      setNewsTab('market')
                      if (marketNews.length === 0) fetchMarketNews()
                    }}
                  >
                    Market news
                  </button>
                </div>
                <button
                  className="vt-btn"
                  onClick={() => {
                    if (newsTab === 'multi') fetchMultiLayerNews()
                    else if (newsTab === 'stock') fetchStockNews()
                    else fetchMarketNews()
                  }}
                  disabled={isFetchingNews}
                >
                  {isFetchingNews ? 'Loading…' : 'Refresh'}
                </button>
              </div>
              <div className="vt-muted vt-small">
                The mood of each headline is worked out by software from its words. It has not been tested as a signal.
              </div>

              {isFetchingNews && <div className="loading">Loading the news…</div>}

              {/* Stock, sector and economy news together */}
              {!isFetchingNews && newsTab === 'multi' && !multiLayerNews && (
                <div className="vt-muted">No news loaded yet. Press Refresh to load it.</div>
              )}
              {!isFetchingNews && newsTab === 'multi' && multiLayerNews && (() => {
                const combined = multiLayerNews.combinedSentiment

                return (
                  <div className="vt-stack" style={{ gap: 16 }}>
                    <div className="vt-stack" style={{ gap: 6 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                        <h3 className="vt-sub">News mood, all three together</h3>
                        <MoodTag mood={combined.overall} />
                      </div>
                      <div className="vt-soft" style={{ fontSize: 14 }}>{combined.reasoning}</div>
                    </div>

                    <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                      <Stat
                        label="Stock news"
                        value={moodWord(multiLayerNews.stockNews.sentiment.aggregate.overall)}
                        tone={moodTone(multiLayerNews.stockNews.sentiment.aggregate.overall)}
                        note={`Mood score ${combined.layers.stock.toFixed(2)}`}
                      />
                      {multiLayerNews.sectorNews && (
                        <Stat
                          label={`Sector news: ${multiLayerNews.sectorNews.sector} / ${multiLayerNews.sectorNews.industry}`}
                          value={moodWord(multiLayerNews.sectorNews.sentiment.aggregate.overall)}
                          tone={moodTone(multiLayerNews.sectorNews.sentiment.aggregate.overall)}
                          note={`Mood score ${combined.layers.sector.toFixed(2)}`}
                        />
                      )}
                      {multiLayerNews.macroNews && (
                        <Stat
                          label={`Economy news${multiLayerNews.macroNews.affectedFactors[0] ? `: ${multiLayerNews.macroNews.affectedFactors[0]}` : ''}`}
                          value={moodWord(multiLayerNews.macroNews.sentiment.aggregate.overall)}
                          tone={moodTone(multiLayerNews.macroNews.sentiment.aggregate.overall)}
                          note={`Mood score ${combined.layers.macro.toFixed(2)}`}
                        />
                      )}
                    </div>

                    <div className="vt-cards" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                      <Headlines title="Stock news" items={multiLayerNews.stockNews.news} />
                      {multiLayerNews.sectorNews && <Headlines title="Sector news" items={multiLayerNews.sectorNews.news} />}
                      {multiLayerNews.macroNews && <Headlines title="Economy news" items={multiLayerNews.macroNews.news} />}
                    </div>
                  </div>
                )
              })()}

              {/* Mood summary for the stock and market lists */}
              {!isFetchingNews && newsTab !== 'multi' && (newsTab === 'stock' ? stockSentiment : marketSentiment) && newsList.length > 0 && (() => {
                const sentiment = newsTab === 'stock' ? stockSentiment : marketSentiment
                const aggregate = sentiment.aggregate

                return (
                  <div className="vt-stack" style={{ gap: 10 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                      <h3 className="vt-sub">News mood</h3>
                      <MoodTag mood={aggregate.overall} />
                    </div>
                    <div className="vt-grid-3" style={{ gap: 10 }}>
                      <Stat label="Positive headlines" value={aggregate.positive} tone="vt-up" />
                      <Stat label="Negative headlines" value={aggregate.negative} tone="vt-down" />
                      <Stat label="Neutral headlines" value={aggregate.neutral} />
                    </div>
                  </div>
                )
              })()}

              {/* The stock or market headlines */}
              {!isFetchingNews && newsTab !== 'multi' && (
                <div className="vt-stack" style={{ gap: 0 }}>
                  {newsList.length === 0 ? (
                    <div className="vt-muted">
                      No news loaded yet. Press {newsTab === 'stock' ? `"${fundamentalData.symbol} news"` : '"Market news"'} or Refresh to load it.
                    </div>
                  ) : (
                    newsList.slice(0, 10).map((item: any, index: number) => (
                      <div
                        key={index}
                        role="link"
                        tabIndex={0}
                        className="vt-stack"
                        style={{ gap: 4, padding: '12px 0', borderTop: index ? '1px solid var(--vt-line-soft)' : undefined, cursor: 'pointer' }}
                        onClick={() => window.open(item.link, '_blank')}
                        onKeyDown={(e) => { if (e.key === 'Enter') window.open(item.link, '_blank') }}
                      >
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 10 }}>
                          <span style={{ flex: '1 1 240px', color: 'var(--vt-link)', fontWeight: 600 }}>{item.title}</span>
                          {item.sentiment && <MoodTag mood={item.sentiment.label} />}
                        </div>
                        {item.snippet && <div className="vt-muted" style={{ fontSize: 14 }}>{item.snippet}</div>}
                        <div className="vt-muted vt-small" style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 14px' }}>
                          <span>{item.source}</span>
                          <span className="vt-mono">{new Date(item.pubDate).toLocaleDateString()} {new Date(item.pubDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          {item.sentiment && item.sentiment.confidence > 0 && (
                            <span>Mood confidence <span className="vt-mono">{item.sentiment.confidence}%</span></span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {!fundamentalData && !isFetchingFundamentals && (
        <div className="vt-card-dashed vt-stack" style={{ gap: 8 }}>
          <div style={{ fontWeight: 600 }}>No stock chosen yet</div>
          <div className="vt-muted">Type a stock symbol above and press Show the numbers.</div>
          <More summary="What you will see">
            <ul style={{ lineHeight: 1.8 }}>
              <li><b>Valuation:</b> market cap, P/E, P/B, dividend yield</li>
              <li><b>Profitability:</b> ROE, profit margin, operating margin</li>
              <li><b>Financial health:</b> debt/equity, current ratio, quick ratio</li>
              <li><b>Growth:</b> revenue growth, earnings growth</li>
              <li><b>Score:</b> 0 to 100, a summary of the numbers. Not tested as a way to pick stocks</li>
              <li><b>News:</b> recent headlines for the stock, its sector and the market</li>
            </ul>
          </More>
        </div>
      )}
    </div>
  )
})
