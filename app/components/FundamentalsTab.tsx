'use client'

/**
 * Company numbers: the main figures for one company, each with a few words
 * on what it means, plus recent news. Info only.
 */
import React, { memo, useEffect, useState } from 'react'
import { useUIStore } from '@/lib/stores/ui-store'
import { useWatchlistStore } from '@/lib/stores/watchlist-store'
import { useAuthStore } from '@/lib/stores/auth-store'
import {
  calculateFundamentalScore,
  getCompanySize,
  type FundamentalData,
} from '@/lib/fundamentals-utils'
import { More, Stat } from './vt'

type View = 'price' | 'profit' | 'debt' | 'growth' | 'news'
interface Fig { label: string; value: string; note: string; tone?: string }

// The score's rating, said as a plain description of the numbers
const RATING_WORDS: Record<string, string> = {
  EXCELLENT: 'very strong numbers',
  GOOD: 'strong numbers',
  FAIR: 'mixed numbers',
  POOR: 'weak numbers',
  'VERY POOR': 'very weak numbers',
}
const SIZE_WORDS: Record<string, string> = {
  'Mega Cap': 'Very large company',
  'Large Cap': 'Large company',
  'Mid Cap': 'Mid-size company',
  'Small Cap': 'Small company',
  'Micro Cap': 'Very small company',
}

const crore = (n: number) => `₹${(n / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 0 })} crore`
const pct = (n: number) => `${(n * 100).toFixed(1)}%`
const money = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const growthTone = (n: number) => (n > 0.15 ? 'vt-up' : n < 0 ? 'vt-down' : undefined)

/** Every figure the page can show, by group, each with a few words on what it means. */
function figures(d: FundamentalData): Record<Exclude<View, 'news'>, Fig[]> & { extra: Fig[] } {
  const f = (on: unknown, fig: Fig): Fig[] => (on ? [fig] : [])
  return {
    price: [
      ...f(d.peRatio, { label: 'Price to earnings', value: d.peRatio?.toFixed(1) ?? '', note: (d.peRatio ?? 0) > 0 ? `You pay ₹${d.peRatio?.toFixed(0)} for each ₹1 of yearly profit.` : 'The company made a loss.' }),
      ...f(d.pbRatio, { label: 'Price to book', value: d.pbRatio?.toFixed(1) ?? '', note: `You pay ₹${d.pbRatio?.toFixed(1)} for each ₹1 the company owns.` }),
      ...f(d.dividendYield, { label: 'Dividend', value: pct(d.dividendYield ?? 0), note: 'Cash paid to you each year.' }),
      ...f(d.marketCap, { label: 'Company value', value: crore(d.marketCap), note: `${SIZE_WORDS[getCompanySize(d.marketCap)] ?? 'All its shares added up'}.` }),
    ],
    profit: [
      ...f(d.profitMargin, { label: 'Profit margin', value: pct(d.profitMargin ?? 0), note: `Keeps ₹${((d.profitMargin ?? 0) * 100).toFixed(0)} of each ₹100 sold.` }),
      ...f(d.roe, { label: 'Return on equity', value: pct(d.roe ?? 0), note: 'Yearly profit on the owners\' money.', tone: (d.roe ?? 0) > 0.15 ? 'vt-up' : undefined }),
      ...f(d.operatingMargin, { label: 'Operating margin', value: pct(d.operatingMargin ?? 0), note: 'Kept before interest and tax.' }),
      ...f(d.eps, { label: 'Profit per share', value: money(d.eps ?? 0), note: 'Yearly profit for one share.' }),
    ],
    debt: [
      ...f(d.debtToEquity !== undefined, { label: 'Debt to equity', value: d.debtToEquity?.toFixed(2) ?? '', note: 'Debt for each ₹1 of owners\' money.', tone: (d.debtToEquity ?? 1) < 0.5 ? 'vt-up' : (d.debtToEquity ?? 1) > 2 ? 'vt-down' : undefined }),
      ...f(d.currentRatio, { label: 'Current ratio', value: d.currentRatio?.toFixed(2) ?? '', note: 'Cash coming soon for each ₹1 due soon.' }),
      ...f(d.quickRatio, { label: 'Quick ratio', value: d.quickRatio?.toFixed(2) ?? '', note: 'The same, leaving out unsold goods.' }),
    ],
    growth: [
      ...f(d.revenueGrowth, { label: 'Sales growth', value: pct(d.revenueGrowth ?? 0), note: 'Change in sales over a year.', tone: growthTone(d.revenueGrowth ?? 0) }),
      ...f(d.earningsGrowth, { label: 'Profit growth', value: pct(d.earningsGrowth ?? 0), note: 'Change in profit over a year.', tone: growthTone(d.earningsGrowth ?? 0) }),
    ],
    extra: [
      ...f(d.fiftyTwoWeekHigh, { label: '1-year high', value: money(d.fiftyTwoWeekHigh ?? 0), note: 'Top price this year.' }),
      ...f(d.fiftyTwoWeekLow, { label: '1-year low', value: money(d.fiftyTwoWeekLow ?? 0), note: 'Lowest price this year.' }),
      ...f(d.beta, { label: 'Beta', value: d.beta?.toFixed(2) ?? '', note: 'Above 1: swings more than the market.' }),
      ...f(d.averageVolume, { label: 'Shares traded', value: `${((d.averageVolume ?? 0) / 100000).toFixed(1)} lakh`, note: 'On a normal day.' }),
    ],
  }
}

/** Why the score is what it is, with the short forms spelled out. */
const plainReason = (text: string) => text
  .replace(/P\/E ratio/g, 'price to earnings')
  .replace(/P\/B ratio/g, 'price to book')
  .replace(/\bROE\b/g, 'return on equity')
  .replace(/liquidity position/g, 'cash position')
  .replace(/liquidity/g, 'cash')
  .replace(/ - /g, ': ')
  .replace(/^./, c => c.toUpperCase())

const moodWord = (mood: string) => (mood === 'POSITIVE' ? 'Good' : mood === 'NEGATIVE' ? 'Bad' : 'Neutral')

function MoodTag({ mood }: { mood: string }) {
  const cls = mood === 'POSITIVE' ? 'vt-tag vt-tag-buy' : mood === 'NEGATIVE' ? 'vt-tag vt-tag-sell' : 'vt-tag vt-tag-off'
  return <span className={cls}>{moodWord(mood).toUpperCase()}</span>
}

function Figures({ items }: { items: Fig[] }) {
  if (!items.length) return <div className="vt-muted">No numbers for this.</div>
  return (
    <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
      {items.slice(0, 4).map(x => <Stat key={x.label} label={x.label} value={x.value} tone={x.tone} note={x.note} />)}
    </div>
  )
}

/** The first three headlines of one kind of news */
function Headlines({ title, items }: { title: string; items: any[] }) {
  return (
    <div className="vt-stack" style={{ gap: 8 }}>
      <h4 className="vt-sub">{title}</h4>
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
  // Which group of figures is on screen
  const [view, setView] = useState<View>('price')
  const [problem, setProblem] = useState('')

  // ─── Functions ─────────────────────────────────────────────────────────────

  async function fetchMultiLayerNews(symbol?: string) {
    const targetSymbol = symbol || fundamentalSymbol.trim().toUpperCase()

    if (!targetSymbol) {
      alert('Type a company name first.')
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
      alert('Could not load the news. Try again.')
    } finally {
      setIsFetchingNews(false)
    }
  }

  async function fetchStockNews(symbol?: string) {
    const targetSymbol = symbol || fundamentalSymbol.trim().toUpperCase()

    if (!targetSymbol) {
      alert('Type a company name first.')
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
      alert('Could not load the news. Try again.')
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
      alert('Could not load the market news. Try again.')
    } finally {
      setIsFetchingNews(false)
    }
  }

  async function fetchFundamentals() {
    const symbol = fundamentalSymbol.trim().toUpperCase()

    if (!symbol) {
      setProblem('Type a company name first.')
      return
    }
    setProblem('')

    setIsFetchingFundamentals(true)
    setFundamentalData(null)
    setFundamentalScore(null)

    try {
      console.log(`📊 Fetching fundamentals for ${symbol}...`)

      const response = await fetch(`/api/fundamentals/quote?symbol=${symbol}&exchange=${fundamentalExchange}`)

      if (!response.ok) {
        const errorData = await response.json().catch(() => null)
        throw new Error(errorData?.error || `Could not get numbers for ${symbol}.`)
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

      const message = /No data received|Failed to fetch/.test(error.message || '') ? `Could not get numbers for ${symbol}.` : error.message
      setProblem(`${message} Check the spelling, try the other exchange, or try again later.`)
    } finally {
      setIsFetchingFundamentals(false)
    }
  }

  // ─── JSX ────────────────────────────────────────────────────────────────────

  const scoreTone = (n: number) => (n >= 70 ? 'var(--vt-up)' : n >= 50 ? 'var(--vt-paper-text)' : 'var(--vt-down)')
  const newsList = newsTab === 'stock' ? stockNews : marketNews
  const figs = fundamentalData ? figures(fundamentalData) : null
  // The four to show first: one from each group where there is one
  const headline = figs ? [figs.price[0], figs.profit[0], figs.debt[0], figs.growth[0], figs.profit[1], figs.price[3]].filter(Boolean).slice(0, 4) : []
  const price = fundamentalData ? stockData[fundamentalData.symbol]?.current : undefined
  const VIEWS: Array<[View, string]> = [['price', 'Price'], ['profit', 'Profit'], ['debt', 'Debt'], ['growth', 'Growth'], ['news', 'News']]

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 12 }}>
        <div className="vt-stack" style={{ gap: 4 }}>
          <h1 className="vt-h1">Company numbers</h1>
          <div className="vt-soft">Type a company. See its main numbers.</div>
          <div className="vt-muted vt-small">Info only. Do not trade on this.</div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
          <label className="vt-field" style={{ flex: '1 1 200px', maxWidth: 320 }}>Company
            <input
              type="text"
              value={fundamentalSymbol}
              onChange={(e) => setFundamentalSymbol(e.target.value.toUpperCase())}
              onKeyPress={(e) => e.key === 'Enter' && fetchFundamentals()}
              placeholder="RELIANCE"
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
            {isFetchingFundamentals ? 'Loading…' : 'Show'}
          </button>
        </div>
      </section>

      {isFetchingFundamentals && <div className="loading">Getting the numbers…</div>}

      {fundamentalData && fundamentalScore && figs && !isFetchingFundamentals && (
        <>
          <section className="vt-card vt-stack" style={{ gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 className="vt-h3">{fundamentalData.companyName}</h2>
                <div className="vt-muted vt-small">{[fundamentalData.symbol, fundamentalData.sector].filter(Boolean).join(' · ')}</div>
              </div>
              {price != null && <div className="vt-big">{money(price)}</div>}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <span style={{ fontWeight: 600 }}>
                Overall: {RATING_WORDS[fundamentalScore.rating] ?? 'no description'} (<span className="vt-mono" style={{ color: scoreTone(fundamentalScore.overall) }}>{fundamentalScore.overall}</span> of 100)
              </span>
              <span className="vt-tag vt-tag-off">INFO ONLY</span>
            </div>

            <Figures items={headline} />

            <More summary="More">
              <div className="vt-stack" style={{ gap: 10 }}>
                <div>The overall score adds up four parts, each out of 100. We never checked if it picks good stocks.</div>
                <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                  <Stat label="Price" value={fundamentalScore.valuation} />
                  <Stat label="Profit" value={fundamentalScore.profitability} />
                  <Stat label="Debt" value={fundamentalScore.financial_health} />
                  <Stat label="Growth" value={fundamentalScore.growth} />
                </div>
                {fundamentalScore.reasons.length > 0 && (
                  <ul style={{ lineHeight: 1.8 }}>
                    {fundamentalScore.reasons.map((reason: string, idx: number) => (
                      <li key={idx}>{plainReason(reason)}</li>
                    ))}
                  </ul>
                )}
              </div>
            </More>
          </section>

          <div className="vt-chips" role="group" aria-label="Choose what to see">
            {VIEWS.map(([id, label]) => (
              <button key={id} className="vt-chip" aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>
            ))}
          </div>

          {view !== 'news' && (
            <section className="vt-card vt-stack" style={{ gap: 12 }}>
              <Figures items={figs[view]} />
              {view === 'price' && figs.extra.length > 0 && (
                <More summary="More">
                  <Figures items={figs.extra} />
                </More>
              )}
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
                    All
                  </button>
                  <button
                    className="vt-chip"
                    aria-pressed={newsTab === 'stock'}
                    onClick={() => {
                      setNewsTab('stock')
                      if (stockNews.length === 0) fetchStockNews()
                    }}
                  >
                    {fundamentalData.symbol}
                  </button>
                  <button
                    className="vt-chip"
                    aria-pressed={newsTab === 'market'}
                    onClick={() => {
                      setNewsTab('market')
                      if (marketNews.length === 0) fetchMarketNews()
                    }}
                  >
                    Market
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
              <div className="vt-muted vt-small">Software guesses if each headline is good or bad. Do not trade on it.</div>

              {isFetchingNews && <div className="loading">Getting the news…</div>}

              {/* Company, industry and economy news together */}
              {!isFetchingNews && newsTab === 'multi' && !multiLayerNews && (
                <div className="vt-muted">No news yet. Press Refresh.</div>
              )}
              {!isFetchingNews && newsTab === 'multi' && multiLayerNews && (
                <div className="vt-stack" style={{ gap: 16 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                    <h3 className="vt-sub">The news overall</h3>
                    <MoodTag mood={multiLayerNews.combinedSentiment.overall} />
                  </div>
                  <div className="vt-cards" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                    <Headlines title="Company" items={multiLayerNews.stockNews.news} />
                    {multiLayerNews.sectorNews && <Headlines title="Its industry" items={multiLayerNews.sectorNews.news} />}
                    {multiLayerNews.macroNews && <Headlines title="The economy" items={multiLayerNews.macroNews.news} />}
                  </div>
                </div>
              )}

              {/* Good and bad count for the company and market lists */}
              {!isFetchingNews && newsTab !== 'multi' && (newsTab === 'stock' ? stockSentiment : marketSentiment) && newsList.length > 0 && (() => {
                const aggregate = (newsTab === 'stock' ? stockSentiment : marketSentiment).aggregate
                return (
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                    <MoodTag mood={aggregate.overall} />
                    <span className="vt-soft" style={{ fontSize: 14 }}>{aggregate.positive} good, {aggregate.negative} bad, {aggregate.neutral} neutral</span>
                  </div>
                )
              })()}

              {/* The company or market headlines */}
              {!isFetchingNews && newsTab !== 'multi' && (
                <div className="vt-stack" style={{ gap: 0 }}>
                  {newsList.length === 0 ? (
                    <div className="vt-muted">No news yet. Press Refresh.</div>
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
                        <div className="vt-muted vt-small">{item.source} · {new Date(item.pubDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {problem && !isFetchingFundamentals && <div className="vt-note" role="alert">{problem}</div>}

      {!fundamentalData && !isFetchingFundamentals && !problem && (
        <div className="vt-card-dashed vt-muted">Type a company name above to start.</div>
      )}
    </div>
  )
})
