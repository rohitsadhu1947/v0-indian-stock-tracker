'use client'

import React, { memo, useState, useCallback } from 'react'
import { useMarketStore } from '@/lib/stores/market-store'
import { More, Move, Stat, Table, rupees, toneOf } from './vt'

interface MacroData {
  usMarket: { sp500: number; sp500Change: number; dow: number; dowChange: number; nasdaq: number; nasdaqChange: number; direction: string }
  commodities: { crudePrice: number; crudeChange: number; crudeLabel?: string; wtiPrice?: number; wtiChange?: number; brentPrice?: number; brentChange?: number; goldPrice: number; goldChange: number }
  currency: { usdInr: number; usdInrChange: number }
  volatility: { indiaVix: number; vixTrend: string }
  asianMarkets: { nikkeiChange: number; hangSengChange: number; direction: string }
  yields: { us10y: number; us10yChange: number }
  overallSentiment: string
  sentimentScore: number
  sectorImpacts: Record<string, number>
  timestamp: string
  sentimentEmoji?: string
}

const SECTIONS = [
  { id: 'sectors', label: 'Sectors' },
  { id: 'global', label: 'World markets' },
  { id: 'flows', label: 'Big investors' },
  { id: 'stocks', label: 'Stocks' },
  { id: 'news', label: 'News' },
] as const
type SectionId = (typeof SECTIONS)[number]['id']

const words = (s: string | null | undefined) => (s || '').replace(/_/g, ' ').toLowerCase()
const num = (n: number, digits = 2) => n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const crore = (n: number) => `₹${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 0 })} crore`
const upDown = (n: number, digits = 1) => `${n >= 0 ? 'up' : 'down'} ${Math.abs(n).toFixed(digits)}%`
const boughtSold = (n: number) => `${n >= 0 ? 'bought' : 'sold'} ${crore(n)}`
const FEAR: Record<string, string> = { LOW: 'low', MODERATE: 'medium', HIGH: 'high', EXTREME: 'very high' }
const CASE: Record<string, string> = { Bull: 'Good case', Bear: 'Bad case' }
const levels = (rows: any[]) => rows.map(r => r.value.toLocaleString('en-IN')).join(', ')

export default memo(function MarketTab() {
  const {
    marketDashboard,
    setMarketDashboard,
    isFetchingMarketDashboard,
    setIsFetchingMarketDashboard,
  } = useMarketStore()

  // Global Macro state
  const [macro, setMacro] = useState<MacroData | null>(null)
  const [macroLoading, setMacroLoading] = useState(false)
  const [section, setSection] = useState<SectionId>('sectors')

  const fetchMacro = useCallback(async () => {
    setMacroLoading(true)
    try {
      const res = await fetch('/api/market/global')
      const data = await res.json()
      if (data.success && data.macro) setMacro(data.macro)
    } catch { /* ignore */ }
    finally { setMacroLoading(false) }
  }, [])

  const [loadError, setLoadError] = useState<string | null>(null)

  async function fetchMarketDashboard() {
    setIsFetchingMarketDashboard(true)
    setMarketDashboard(null)
    setLoadError(null)
    try {
      const response = await fetch('/api/market/dashboard')
      if (!response.ok) throw new Error('Failed to fetch market dashboard')
      const result = await response.json()
      if (result.success && result.data) {
        setMarketDashboard(result.data)
      }
    } catch (error: any) {
      console.error('Error fetching market dashboard:', error)
      setLoadError('Could not load the market. Try again in a minute.')
    } finally {
      setIsFetchingMarketDashboard(false)
    }
  }

  const mn = marketDashboard?.morningNote
  const sentiment = marketDashboard?.marketSentiment

  // World markets load the first time that view is opened
  const chooseSection = (id: SectionId) => {
    setSection(id)
    if (id === 'global' && !macro && !macroLoading) fetchMacro()
  }

  const indices: any[] = marketDashboard?.indices ?? []
  const nifty = indices.find(i => /nifty 50$/i.test(i.name)) ?? indices[0]
  const us = mn?.fxCommodities?.usMarkets
  const flows = mn?.institutionalFlows
  const vix = mn?.marketSnapshot?.vix
  const sectors: any[] = mn?.sectorCalls?.calls ?? []
  const drivers: string[] = (mn?.keyDrivers?.drivers ?? []).filter((d: string) => d !== 'No significant drivers detected')
  const events: any[] = mn?.geopolitical && mn.geopolitical.riskLevel !== 'LOW' ? mn.geopolitical.events : []
  const cases: any[] = mn?.riskScenarios ?? []
  const tech = mn?.technicalLevels

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 className="vt-h1">Market</h1>
          <p className="vt-muted">Info only. Do not trade on this page.</p>
        </div>
        <button className="vt-btn-primary" onClick={fetchMarketDashboard} disabled={isFetchingMarketDashboard}>
          {isFetchingMarketDashboard ? 'Loading…' : marketDashboard ? 'Refresh' : 'Load the market'}
        </button>
      </section>

      {isFetchingMarketDashboard && <div className="loading">Loading the market. This can take a minute.</div>}
      {loadError && !isFetchingMarketDashboard && <div className="error">{loadError}</div>}

      {marketDashboard && sentiment && !isFetchingMarketDashboard && (
        <>
          <section className="vt-card vt-stack" style={{ gap: 8 }}>
            <h2 className="vt-eyebrow">In short</h2>
            <div className="vt-line-list">
              {nifty && <div>Indian market ({nifty.name}): <b className={toneOf(nifty.changePercent)}>{upDown(nifty.changePercent)}</b> today</div>}
              {us && <div>US market: <b className={toneOf(us.sp500Change)}>{upDown(us.sp500Change)}</b> overnight</div>}
              {flows && flows.fiiNet !== null && <div>Big foreign funds (FII) <b>{boughtSold(flows.fiiNet)}</b></div>}
              {vix && <div>Fear level: <b>{FEAR[vix.riskLevel] ?? words(vix.riskLevel)}</b></div>}
            </div>
          </section>

          <div className="vt-chips">
            {SECTIONS.map(s => (
              <button key={s.id} className="vt-chip" aria-pressed={section === s.id} onClick={() => chooseSection(s.id)}>{s.label}</button>
            ))}
          </div>

          {section === 'sectors' && (
            <section className="vt-card vt-stack">
              <h2 className="vt-h3">Sectors</h2>
              {sectors.length === 0 ? <div className="vt-muted">No sector numbers in this update.</div> : (
                <Table
                  head={['Sector', 'Today']} keys={sectors.map((c, i) => c.sector + i)} limit={8}
                  rows={sectors.map(c => [<b key="s">{c.sector}</b>, <Move key="m" pct={c.change} digits={2} />])}
                />
              )}
            </section>
          )}

          {section === 'global' && (
            <section className="vt-card vt-stack">
              <h2 className="vt-h3">World markets</h2>
              {macroLoading && !macro && <div className="loading">Loading world markets…</div>}
              {!macroLoading && !macro && <div className="vt-muted">No world numbers came back. Try again.</div>}
              {macro && (
                <>
                  <Table
                    head={['Market', 'Now', 'Change']} numeric={[1]} limit={4}
                    keys={['sp', 'nikkei', 'oil', 'usd', 'nasdaq', 'dow', 'hk', 'gold', 'us10']}
                    rows={[
                      ['US (S&P 500)', macro.usMarket.sp500.toLocaleString(undefined, { maximumFractionDigits: 0 }), <Move key="m" pct={macro.usMarket.sp500Change} digits={2} />],
                      ['Japan (Nikkei)', 'n/a', <Move key="m" pct={macro.asianMarkets.nikkeiChange} digits={2} />],
                      [`Oil (${macro.commodities.crudeLabel || 'Brent'})`, `$${macro.commodities.crudePrice.toFixed(2)}`, <Move key="m" pct={macro.commodities.crudeChange} digits={2} />],
                      ['US dollar', `₹${macro.currency.usdInr.toFixed(2)}`, <Move key="m" pct={macro.currency.usdInrChange} digits={2} />],
                      ['US (Nasdaq)', macro.usMarket.nasdaq.toLocaleString(undefined, { maximumFractionDigits: 0 }), <Move key="m" pct={macro.usMarket.nasdaqChange} digits={2} />],
                      ['US (Dow Jones)', macro.usMarket.dow.toLocaleString(undefined, { maximumFractionDigits: 0 }), <Move key="m" pct={macro.usMarket.dowChange} digits={2} />],
                      ['Hong Kong (Hang Seng)', '', <Move key="m" pct={macro.asianMarkets.hangSengChange} digits={2} />],
                      ['Gold', `$${macro.commodities.goldPrice.toFixed(0)}`, <Move key="m" pct={macro.commodities.goldChange} digits={2} />],
                      ['US 10-year bond rate', `${macro.yields.us10y.toFixed(2)}%`, <Move key="m" pct={macro.yields.us10yChange} digits={2} />],
                    ]}
                  />
                  <div>
                    <button className="vt-btn vt-small" onClick={() => fetchMacro()} disabled={macroLoading}>
                      {macroLoading ? 'Loading…' : 'Refresh world markets'}
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

          {section === 'flows' && (
            <section className="vt-card vt-stack">
              <h2 className="vt-h3">Big investors</h2>
              {!flows || (flows.fiiNet === null && flows.diiNet === null) ? <div className="vt-muted">No numbers today. The exchange did not share them with the app.</div> : (
                <>
                  <div className="vt-grid-2">
                    {flows.fiiNet !== null && (
                      <Stat
                        label="Big foreign funds (FII)" value={boughtSold(flows.fiiNet)} tone={toneOf(flows.fiiNet)}
                        note={flows.fiiConsecutiveDays > 1 ? `${words(flows.fiiTrend)} ${flows.fiiConsecutiveDays} days in a row` : undefined}
                      />
                    )}
                    {flows.diiNet !== null && (
                      <Stat
                        label="Big Indian funds (DII)" value={boughtSold(flows.diiNet)} tone={toneOf(flows.diiNet)}
                        note={flows.diiConsecutiveDays > 1 ? `${words(flows.diiTrend)} ${flows.diiConsecutiveDays} days in a row` : undefined}
                      />
                    )}
                  </div>
                  <div className="vt-muted vt-small">Buying minus selling, for today.</div>
                </>
              )}
            </section>
          )}

          {section === 'stocks' && (
            <>
              {marketDashboard.marketBreadth && (
                <section className="vt-card vt-stack">
                  <h2 className="vt-h3">The 50 biggest stocks today</h2>
                  <div className="vt-grid-2">
                    <Stat label="Went up" value={marketDashboard.marketBreadth.advancers} tone="vt-up" />
                    <Stat label="Went down" value={marketDashboard.marketBreadth.decliners} tone="vt-down" />
                  </div>
                </section>
              )}

              {marketDashboard.topGainers && marketDashboard.topLosers && (
                <div className="vt-grid-2">
                  <section className="vt-card vt-stack">
                    <h2 className="vt-h3">Biggest rises</h2>
                    <MoversTable rows={marketDashboard.topGainers.slice(0, 5)} />
                  </section>
                  <section className="vt-card vt-stack">
                    <h2 className="vt-h3">Biggest falls</h2>
                    <MoversTable rows={marketDashboard.topLosers.slice(0, 5)} />
                  </section>
                </div>
              )}

              {indices.length > 0 && (
                <section className="vt-card vt-stack">
                  <h2 className="vt-h3">Market averages</h2>
                  <Table
                    head={['Name', 'Now', 'Today']} numeric={[1]} keys={indices.map((x, i) => x.name + i)} limit={4}
                    rows={indices.map(x => [<b key="n">{x.name}</b>, num(x.current), <Move key="m" pct={x.changePercent} digits={2} />])}
                  />
                </section>
              )}
            </>
          )}

          {section === 'news' && (
            <section className="vt-card vt-stack">
              <h2 className="vt-h3">News moving the market</h2>
              {drivers.length === 0 && events.length === 0 ? <div className="vt-muted">No big news in this update.</div> : (
                <div className="vt-line-list">
                  {drivers.slice(0, 5).map((d, i) => <div key={`d${i}`} className="vt-soft">{d}</div>)}
                  {events.slice(0, 3).map((e, i) => <div key={`e${i}`} className="vt-soft">{e.title}</div>)}
                </div>
              )}
              {drivers.length > 5 && (
                <More summary="More news">
                  <div className="vt-line-list">{drivers.slice(5).map((d, i) => <div key={i}>{d}</div>)}</div>
                </More>
              )}
            </section>
          )}

          <More summary="What the app's model thinks (info only)">
            <div className="vt-stack" style={{ gap: 6 }}>
              <div>These are guesses. We have not checked them against the past. Do not trade on them.</div>
              <div>Mood: {words(sentiment.overall).replace('bullish', 'positive').replace('bearish', 'negative')} ({sentiment.score} out of 100).</div>
              {tech?.nifty && <div>NIFTY: falls have paused near {levels(tech.nifty.supports)}. Rises have paused near {levels(tech.nifty.resistances)}.</div>}
              {tech?.bankNifty && <div>BANK NIFTY: falls have paused near {levels(tech.bankNifty.supports)}. Rises have paused near {levels(tech.bankNifty.resistances)}.</div>}
              {cases.map((s, i) => <div key={i}>{CASE[s.label] ?? 'Middle case'}: {s.probability}% chance, NIFTY at {s.niftyTarget}.</div>)}
            </div>
          </More>

          <div className="vt-muted vt-small">Updated {new Date(marketDashboard.timestamp).toLocaleString()}</div>
        </>
      )}

      {!marketDashboard && !isFetchingMarketDashboard && !loadError && (
        <div className="vt-card-dashed vt-muted">Nothing loaded yet. Press "Load the market".</div>
      )}
    </div>
  )
})

function MoversTable({ rows }: { rows: any[] }) {
  return (
    <Table
      head={['Stock', 'Price', 'Change']} numeric={[1]} keys={rows.map((r, i) => r.symbol + i)}
      rows={rows.map(stock => [<b key="s">{stock.symbol}</b>, rupees(stock.current), <Move key="m" pct={stock.changePercent} digits={2} />])}
    />
  )
}
