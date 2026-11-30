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
  { id: 'summary', label: 'Summary' },
  { id: 'flows', label: 'Flows and sectors' },
  { id: 'levels', label: 'Levels and cases' },
  { id: 'stocks', label: 'Indices and stocks' },
  { id: 'global', label: 'World markets' },
] as const
type SectionId = (typeof SECTIONS)[number]['id']

const NotTested = () => <span className="vt-tag vt-tag-off">NOT TESTED</span>
const words = (s: string | null | undefined) => (s || '').replace(/_/g, ' ')
const num = (n: number, digits = 2) => n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const crores = (n: number) => `${n >= 0 ? '+' : '−'}₹${Math.abs(n).toLocaleString('en-IN')} Cr`
const moodTone = (s: string | null | undefined) => (s?.includes('BULLISH') ? 'vt-up' : s?.includes('BEARISH') ? 'vt-down' : undefined)
const TILES: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }

function Head({ title, tested = true, right }: { title: string; tested?: boolean; right?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
      <h2 className="vt-h3">{title}</h2>
      {!tested && <NotTested />}
      {right && <span style={{ marginLeft: 'auto' }}>{right}</span>}
    </div>
  )
}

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
  const [section, setSection] = useState<SectionId>('summary')

  const fetchMacro = useCallback(async () => {
    setMacroLoading(true)
    try {
      const res = await fetch('/api/market/global')
      const data = await res.json()
      if (data.success && data.macro) setMacro(data.macro)
    } catch { /* ignore */ }
    finally { setMacroLoading(false) }
  }, [])

  async function fetchMarketDashboard() {
    setIsFetchingMarketDashboard(true)
    setMarketDashboard(null)
    try {
      const response = await fetch('/api/market/dashboard')
      if (!response.ok) throw new Error('Failed to fetch market dashboard')
      const result = await response.json()
      if (result.success && result.data) {
        setMarketDashboard(result.data)
      }
    } catch (error: any) {
      console.error('Error fetching market dashboard:', error)
      alert(`Failed to fetch market dashboard: ${error.message}`)
    } finally {
      setIsFetchingMarketDashboard(false)
    }
  }

  const mn = marketDashboard?.morningNote
  const sentiment = marketDashboard?.marketSentiment

  // World markets load the first time that section is opened
  const chooseSection = (id: SectionId) => {
    setSection(id)
    if (id === 'global' && !macro && !macroLoading) fetchMacro()
  }

  const riskTag = (r: string) => (r === 'EXTREME' ? 'vt-tag vt-tag-sell' : r === 'HIGH' || r === 'MODERATE' ? 'vt-tag vt-tag-paper' : 'vt-tag vt-tag-buy')

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 className="vt-h1">Market</h1>
          <p className="vt-muted">Indices, big investor flows, sectors and world markets for today.</p>
          <p className="vt-muted vt-small" style={{ marginTop: 4 }}>Information only. Nothing here has been tested as a way to trade.</p>
        </div>
        <button className="vt-btn-primary" onClick={fetchMarketDashboard} disabled={isFetchingMarketDashboard}>
          {isFetchingMarketDashboard ? 'Loading...' : 'Refresh'}
        </button>
      </section>

      {isFetchingMarketDashboard && <div className="loading">Loading the market data. This can take a little while.</div>}

      {marketDashboard && sentiment && !isFetchingMarketDashboard && (
        <>
          <div className="vt-chips">
            {SECTIONS.map(s => (
              <button key={s.id} className="vt-chip" aria-pressed={section === s.id} onClick={() => chooseSection(s.id)}>{s.label}</button>
            ))}
          </div>

          {section === 'summary' && (
            <>
              <section className="vt-card vt-stack">
                <Head title="Market mood" tested={false} />
                <div style={TILES}>
                  <Stat label="Mood" value={words(sentiment.overall)} tone={moodTone(sentiment.overall)} />
                  <Stat label="Mood score" value={sentiment.score} note="out of 100" />
                  {mn?.marketSnapshot?.regime && (
                    <Stat label="Market phase" value={words(mn.marketSnapshot.regime.label)} note={`${mn.marketSnapshot.regime.confidence}% sure`} />
                  )}
                  {mn?.marketSnapshot?.vix && (
                    <Stat label="India VIX" value={mn.marketSnapshot.vix.value.toFixed(1)} note={<span className={riskTag(mn.marketSnapshot.vix.riskLevel)}>{mn.marketSnapshot.vix.riskLevel}</span>} />
                  )}
                </div>
                {sentiment.recommendation && <p className="vt-soft">{sentiment.recommendation}</p>}
                {sentiment.signals && sentiment.signals.length > 0 && (
                  <div className="vt-note vt-stack" style={{ gap: 6 }}>
                    {sentiment.signals.map((s: string, i: number) => <div key={i}>{s}</div>)}
                  </div>
                )}
                {mn && (mn.marketSnapshot?.crude || mn.marketSnapshot?.usdInr || mn.marketSnapshot?.gold) && (
                  <div className="vt-divider" style={TILES}>
                    {mn.marketSnapshot.crude && (
                      <MacroChip label={`Crude oil (${mn.marketSnapshot.crude.label})`} value={`$${mn.marketSnapshot.crude.price.toFixed(1)}`} change={mn.marketSnapshot.crude.change} />
                    )}
                    {mn.marketSnapshot.usdInr && (
                      <MacroChip label="US dollar in rupees" value={mn.marketSnapshot.usdInr.rate.toFixed(2)} change={mn.marketSnapshot.usdInr.change} />
                    )}
                    {mn.marketSnapshot.gold && (
                      <MacroChip label="Gold" value={`$${mn.marketSnapshot.gold.price.toFixed(0)}`} change={mn.marketSnapshot.gold.change} />
                    )}
                    {mn.fxCommodities?.usMarkets && (
                      <MacroChip label="S&P 500 (US)" value={mn.fxCommodities.usMarkets.direction} change={mn.fxCommodities.usMarkets.sp500Change} />
                    )}
                  </div>
                )}
                <More summary="What these numbers mean">
                  The mood and its score are the app's own reading of today's data. They are an opinion, not a tested rule.
                  India VIX shows how big a daily swing the options market expects. A higher number means bigger swings.
                </More>
              </section>

              {mn?.keyDrivers && mn.keyDrivers.drivers.length > 0 && mn.keyDrivers.drivers[0] !== 'No significant drivers detected' && (
                <section className="vt-card vt-stack">
                  <Head title="What is moving the market" />
                  <div>
                    {mn.keyDrivers.drivers.map((d: string, i: number) => (
                      <div key={i} className="vt-soft" style={{ padding: '8px 0', borderBottom: '1px solid var(--vt-line-soft)', fontSize: 14 }}>{d}</div>
                    ))}
                  </div>
                  <div className="vt-muted vt-small">Source: {mn.keyDrivers.source}</div>
                </section>
              )}

              {mn?.geopolitical && mn.geopolitical.riskLevel !== 'LOW' && (
                <section className="vt-card vt-stack">
                  <Head title="World events" right={<span className={riskTag(mn.geopolitical.riskLevel)}>{mn.geopolitical.riskLevel} RISK</span>} />
                  <p className="vt-soft">{mn.geopolitical.summary}</p>
                  <div>
                    {mn.geopolitical.events.map((e: any, i: number) => (
                      <div key={i} className="vt-row" style={{ padding: '8px 0', borderBottom: '1px solid var(--vt-line-soft)' }}>
                        <span><span className="vt-muted vt-small">{e.type}</span> {e.title}</span>
                        <span className={`vt-mono ${toneOf(e.sentimentImpact) ?? ''}`} style={{ whiteSpace: 'nowrap' }}>
                          {e.sentimentImpact > 0 ? '+' : ''}{e.sentimentImpact}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="vt-muted vt-small">The number on the right is how much the app moved its mood score for that event.</div>
                </section>
              )}
            </>
          )}

          {section === 'flows' && (
            <>
              {mn?.institutionalFlows && mn.institutionalFlows.signal && (
                <section className="vt-card vt-stack">
                  <Head title="Big investor flows" />
                  <div style={TILES}>
                    {mn.institutionalFlows.fiiNet !== null && (
                      <Stat
                        label="Foreign funds (FII), net today" value={crores(mn.institutionalFlows.fiiNet)} tone={toneOf(mn.institutionalFlows.fiiNet)}
                        note={`${mn.institutionalFlows.fiiTrend}, ${mn.institutionalFlows.fiiConsecutiveDays} days in a row`}
                      />
                    )}
                    {mn.institutionalFlows.diiNet !== null && (
                      <Stat
                        label="Indian funds (DII), net today" value={crores(mn.institutionalFlows.diiNet)} tone={toneOf(mn.institutionalFlows.diiNet)}
                        note={`${mn.institutionalFlows.diiTrend}, ${mn.institutionalFlows.diiConsecutiveDays} days in a row`}
                      />
                    )}
                    <Stat
                      label="App's reading of the flows" value={words(mn.institutionalFlows.signal)} tone={moodTone(mn.institutionalFlows.signal)}
                      note={<>{mn.institutionalFlows.confidence}% sure <NotTested /></>}
                    />
                  </div>
                  <p className="vt-soft">{mn.institutionalFlows.summary}</p>
                  <More summary="What FII and DII mean">
                    FII are foreign funds. DII are Indian funds such as mutual funds and insurers. Net means what they bought minus what they sold, in crore rupees.
                    A plus number means they bought more than they sold.
                  </More>
                </section>
              )}

              {mn?.sectorCalls && mn.sectorCalls.calls.length > 0 && (
                <section className="vt-card vt-stack">
                  <Head title="Sectors today" tested={false} />
                  <div className="vt-muted vt-small">The label on each sector is the app's opinion. It has not been tested as a way to trade.</div>
                  <div className="vt-cards" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                    {mn.sectorCalls.calls.map((c: any, i: number) => (
                      <div key={i} className="vt-stat vt-stack" style={{ gap: 6 }}>
                        <div className="vt-row" style={{ alignItems: 'center' }}>
                          <b>{c.sector}</b>
                          <Move pct={c.change} digits={2} />
                        </div>
                        <div><span className="vt-tag vt-tag-off">{c.call}</span></div>
                        <div className="vt-muted vt-small">{c.rationale}</div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {!(mn?.institutionalFlows && mn.institutionalFlows.signal) && !(mn?.sectorCalls && mn.sectorCalls.calls.length > 0) && (
                <div className="vt-card-dashed vt-muted">No flow or sector data in this update.</div>
              )}
            </>
          )}

          {section === 'levels' && (
            <>
              {mn?.technicalLevels && (mn.technicalLevels.nifty || mn.technicalLevels.bankNifty) && (
                <section className="vt-card vt-stack">
                  <Head title="Price levels" tested={false} />
                  <div className="vt-grid-2">
                    {mn.technicalLevels.nifty && (
                      <LevelsCard title="NIFTY" supports={mn.technicalLevels.nifty.supports} resistances={mn.technicalLevels.nifty.resistances} />
                    )}
                    {mn.technicalLevels.bankNifty && (
                      <LevelsCard title="BANK NIFTY" supports={mn.technicalLevels.bankNifty.supports} resistances={mn.technicalLevels.bankNifty.resistances} />
                    )}
                  </div>
                  <More summary="What support and resistance mean">
                    Support is a price below the index where falls have paused before. Resistance is a price above it where rises have paused before.
                    They are worked out from past prices. The index can go through them.
                  </More>
                </section>
              )}

              {mn?.riskScenarios && mn.riskScenarios.length > 0 && (
                <section className="vt-card vt-stack">
                  <Head title="Three cases for NIFTY" tested={false} />
                  <div className="vt-muted vt-small">The chances and the NIFTY levels are the app's guesses. They have not been checked against what happened later.</div>
                  <div className="vt-cards" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                    {mn.riskScenarios.map((s: any, i: number) => (
                      <div key={i} className="vt-stat vt-stack" style={{ gap: 8 }}>
                        <div className="vt-row" style={{ alignItems: 'center' }}>
                          <b className={s.label === 'Bull' ? 'vt-up' : s.label === 'Bear' ? 'vt-down' : undefined}>
                            {s.label === 'Bull' ? 'Good case' : s.label === 'Bear' ? 'Bad case' : 'Middle case'}
                          </b>
                          <span className="vt-mono">{s.probability}% chance</span>
                        </div>
                        <div className="vt-small">NIFTY at <span className="vt-mono">{s.niftyTarget}</span></div>
                        <div className="vt-small">
                          <div className="vt-muted">What would lead to it</div>
                          {s.triggers.map((t: string, j: number) => <div key={j} className="vt-soft">{t}</div>)}
                        </div>
                        <div className="vt-small">
                          <div className="vt-muted">Effect on sectors</div>
                          {s.sectorImplications.map((si: string, j: number) => <div key={j} className="vt-soft">{si}</div>)}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {mn?.playbook && (mn.playbook.dos.length > 0 || mn.playbook.donts.length > 0) && (
                <section className="vt-card vt-stack">
                  <Head title="The app's notes for today" tested={false} />
                  <div className="vt-note">These lines are written by the app from today's data. They are opinions. None of them is a tested rule, so do not trade on them.</div>
                  <div className="vt-grid-2">
                    <div className="vt-stack" style={{ gap: 6 }}>
                      <h3 className="vt-sub">It suggests</h3>
                      {mn.playbook.dos.map((d: string, i: number) => (
                        <div key={i} className="vt-soft" style={{ fontSize: 14, paddingBottom: 6, borderBottom: '1px solid var(--vt-line-soft)' }}>{d}</div>
                      ))}
                    </div>
                    <div className="vt-stack" style={{ gap: 6 }}>
                      <h3 className="vt-sub">It warns against</h3>
                      {mn.playbook.donts.map((d: string, i: number) => (
                        <div key={i} className="vt-soft" style={{ fontSize: 14, paddingBottom: 6, borderBottom: '1px solid var(--vt-line-soft)' }}>{d}</div>
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {!(mn?.technicalLevels && (mn.technicalLevels.nifty || mn.technicalLevels.bankNifty)) && !(mn?.riskScenarios && mn.riskScenarios.length > 0) && !(mn?.playbook && (mn.playbook.dos.length > 0 || mn.playbook.donts.length > 0)) && (
                <div className="vt-card-dashed vt-muted">No levels or cases in this update.</div>
              )}
            </>
          )}

          {section === 'global' && (
            <section className="vt-card vt-stack">
              <Head
                title="World markets"
                right={macro && (
                  <span className="vt-tag vt-tag-off">
                    {words(macro.overallSentiment)} ({macro.sentimentScore > 0 ? '+' : ''}{macro.sentimentScore})
                  </span>
                )}
              />

              {macroLoading && !macro && <div className="loading">Loading world market data...</div>}
              {!macroLoading && !macro && <div className="vt-muted">No world market data came back. Try again.</div>}

              {macro && (
                <>
                  <div style={TILES}>
                    <GlobalCard label="S&P 500 (US)" value={macro.usMarket.sp500.toLocaleString(undefined, { maximumFractionDigits: 0 })} change={macro.usMarket.sp500Change} />
                    <GlobalCard label="Nasdaq (US)" value={macro.usMarket.nasdaq.toLocaleString(undefined, { maximumFractionDigits: 0 })} change={macro.usMarket.nasdaqChange} />
                    <GlobalCard label="Dow Jones (US)" value={macro.usMarket.dow.toLocaleString(undefined, { maximumFractionDigits: 0 })} change={macro.usMarket.dowChange} />
                    <GlobalCard label={`Crude oil (${macro.commodities.crudeLabel || 'Brent'})`} value={`$${macro.commodities.crudePrice.toFixed(2)}`} change={macro.commodities.crudeChange} />
                    <GlobalCard label="Gold" value={`$${macro.commodities.goldPrice.toFixed(0)}`} change={macro.commodities.goldChange} />
                    <GlobalCard label="US dollar in rupees" value={`₹${macro.currency.usdInr.toFixed(2)}`} change={macro.currency.usdInrChange} />
                    <GlobalCard label="India VIX" value={macro.volatility.indiaVix.toFixed(2)} change={0} subtitle={macro.volatility.vixTrend} />
                    <GlobalCard label="Nikkei (Japan)" value={`${macro.asianMarkets.nikkeiChange >= 0 ? '+' : ''}${macro.asianMarkets.nikkeiChange.toFixed(2)}%`} change={macro.asianMarkets.nikkeiChange} />
                    <GlobalCard label="Hang Seng (Hong Kong)" value={`${macro.asianMarkets.hangSengChange >= 0 ? '+' : ''}${macro.asianMarkets.hangSengChange.toFixed(2)}%`} change={macro.asianMarkets.hangSengChange} />
                    <GlobalCard label="US 10 year bond yield" value={`${macro.yields.us10y.toFixed(2)}%`} change={macro.yields.us10yChange} />
                  </div>

                  {(Math.abs(macro.usMarket.sp500Change) > 1 || Math.abs(macro.commodities.crudeChange) > 2 || macro.volatility.indiaVix > 20) && (
                    <div className="vt-stack vt-soft" style={{ gap: 6, fontSize: 14 }}>
                      {Math.abs(macro.usMarket.sp500Change) > 1 && (
                        <div>
                          US markets are {macro.usMarket.sp500Change > 0 ? 'up' : 'down'} {Math.abs(macro.usMarket.sp500Change).toFixed(1)}%. Foreign funds often {macro.usMarket.sp500Change > 1 ? 'buy' : 'sell'} in India after a day like that, but not always.
                        </div>
                      )}
                      {Math.abs(macro.commodities.crudeChange) > 2 && (
                        <div>
                          Crude oil is {macro.commodities.crudeChange > 0 ? 'up' : 'down'} {Math.abs(macro.commodities.crudeChange).toFixed(1)}%. Oil is a big cost for fuel retailers and airlines, so this {macro.commodities.crudeChange > 0 ? 'raises' : 'lowers'} their costs.
                        </div>
                      )}
                      {macro.volatility.indiaVix > 20 && (
                        <div>
                          India VIX is at {macro.volatility.indiaVix.toFixed(1)}. {macro.volatility.indiaVix > 25 ? 'That is very high. Expect large daily swings.' : 'That is higher than usual. Expect bigger daily swings.'}
                        </div>
                      )}
                    </div>
                  )}

                  {macro.sectorImpacts && Object.keys(macro.sectorImpacts).length > 0 && (
                    <div className="vt-divider vt-stack" style={{ gap: 10 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                        <h3 className="vt-sub">Effect on Indian sectors</h3>
                        <NotTested />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8 }}>
                        {Object.entries(macro.sectorImpacts).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([sector, impact]) => (
                          <Stat key={sector} label={sector} value={`${impact > 0 ? '+' : ''}${impact}`} tone={impact > 10 ? 'vt-up' : impact < -10 ? 'vt-down' : undefined} />
                        ))}
                      </div>
                      <More summary="What this score is">
                        The app turns the world market numbers above into one score for each sector. Above zero is meant as a help for the sector and below zero as a drag.
                        The score is the app's own formula and has not been tested.
                      </More>
                    </div>
                  )}

                  <div>
                    <button className="vt-btn vt-small" onClick={() => fetchMacro()} disabled={macroLoading}>
                      {macroLoading ? 'Loading...' : 'Refresh world markets'}
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

          {section === 'stocks' && (
            <>
              {marketDashboard.indices && marketDashboard.indices.length > 0 && (
                <section className="vt-card vt-stack">
                  <Head title="Indices" />
                  <div style={TILES}>
                    {marketDashboard.indices.map((index: any, idx: number) => (
                      <Stat
                        key={idx} label={index.name} value={num(index.current)}
                        note={<><Move pct={index.changePercent} digits={2} /> <span className="vt-mono">High {num(index.high)}, low {num(index.low)}</span></>}
                      />
                    ))}
                  </div>
                </section>
              )}

              {marketDashboard.marketBreadth && (
                <section className="vt-card vt-stack">
                  <Head title="NIFTY 50 stocks up and down" />
                  <div style={TILES}>
                    <Stat label="Stocks up" value={marketDashboard.marketBreadth.advancers} tone="vt-up" />
                    <Stat label="Stocks down" value={marketDashboard.marketBreadth.decliners} tone="vt-down" />
                    <Stat
                      label="Up for each one down" value={marketDashboard.marketBreadth.advanceDeclineRatio.toFixed(2)}
                      note={words(marketDashboard.marketBreadth.sentiment)}
                    />
                  </div>
                </section>
              )}

              {marketDashboard.stockSpotlight && marketDashboard.stockSpotlight.length > 0 && (
                <section className="vt-card vt-stack">
                  <Head title="Stocks in the news" tested={false} />
                  <div className="vt-muted vt-small">The label and the view on each stock are the app's opinion. They are not tested signals. For tested rules, see the Signals page.</div>
                  {marketDashboard.stockSpotlight.map((stock: any, idx: number) => (
                    <div key={idx} className="vt-divider vt-stack" style={{ gap: 8 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                        <h3 className="vt-h3">{stock.symbol}</h3>
                        <span className="vt-tag vt-tag-off">{stock.signal.replace('_', ' ')}</span>
                        <span className="vt-muted vt-small">{stock.sector}</span>
                        <span style={{ marginLeft: 'auto' }}>
                          <span className="vt-mono">{rupees(stock.current)}</span> <Move pct={stock.changePercent} digits={2} />
                        </span>
                      </div>
                      <p className="vt-soft" style={{ fontSize: 14 }}>{stock.analysis}</p>
                      <p className="vt-muted vt-small">App's view: {stock.recommendation}</p>
                    </div>
                  ))}
                </section>
              )}

              {marketDashboard.topGainers && marketDashboard.topLosers && (
                <div className="vt-grid-2">
                  <section className="vt-card vt-stack">
                    <Head title="Biggest rises" />
                    <MoversTable rows={marketDashboard.topGainers.slice(0, 5)} />
                  </section>
                  <section className="vt-card vt-stack">
                    <Head title="Biggest falls" />
                    <MoversTable rows={marketDashboard.topLosers.slice(0, 5)} />
                  </section>
                </div>
              )}
            </>
          )}

          <div className="vt-muted vt-small">
            Last updated: {new Date(marketDashboard.timestamp).toLocaleString()}
            {mn?.generatedAt && ` | Note written: ${new Date(mn.generatedAt).toLocaleTimeString()}`}
          </div>
        </>
      )}

      {!marketDashboard && !isFetchingMarketDashboard && (
        <div className="vt-card-dashed vt-stack">
          <h2 className="vt-h3">No market data loaded yet</h2>
          <p className="vt-muted">Press Refresh to load today's market data.</p>
          <More summary="What you will see">
            <ul>
              <li>Summary: the app's reading of the market mood, India VIX, crude oil, the dollar and gold, and the main news.</li>
              <li>Flows and sectors: what foreign and Indian funds bought and sold, and how each sector moved.</li>
              <li>Levels and cases: support and resistance for NIFTY and BANK NIFTY, and three cases for NIFTY.</li>
              <li>Indices and stocks: the indices, how many stocks rose and fell, and the biggest movers.</li>
              <li>World markets: US and Asian markets, oil, gold and bond yields.</li>
            </ul>
          </More>
        </div>
      )}
    </div>
  )
})

// ─── Sub-components ──────────────────────────────────────────────────────────

function MacroChip({ label, value, change }: { label: string; value: string; change: number }) {
  return <Stat label={label} value={value} note={<Move pct={change} />} />
}

function GlobalCard({ label, value, change, subtitle }: { label: string; value: string; change: number; subtitle?: string }) {
  return (
    <Stat
      label={label} value={value}
      note={(change !== 0 || subtitle) && (
        <>
          {change !== 0 && (Math.abs(change) > 0.3 ? <Move pct={change} digits={2} /> : <span className="vt-mono">{change >= 0 ? '+' : '−'}{Math.abs(change).toFixed(2)}%</span>)}
          {subtitle && <span> {subtitle}</span>}
        </>
      )}
    />
  )
}

function MoversTable({ rows }: { rows: any[] }) {
  return (
    <Table
      head={['Stock', 'Price', 'Change', 'Shares traded']} numeric={[1, 3]} keys={rows.map((r, i) => r.symbol + i)}
      rows={rows.map(stock => [
        <b key="s">{stock.symbol}</b>,
        rupees(stock.current),
        <Move key="m" pct={stock.changePercent} digits={2} />,
        `${(stock.volume / 100000).toFixed(1)} lakh`,
      ])}
    />
  )
}

function LevelsCard({ title, supports, resistances }: { title: string; supports: any[]; resistances: any[] }) {
  return (
    <div className="vt-stat vt-stack" style={{ gap: 10 }}>
      <h3 className="vt-sub">{title}</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16 }}>
        <div>
          <div className="vt-eyebrow vt-up" style={{ fontSize: 12 }}>Support</div>
          {supports.map((s: any, i: number) => (
            <div key={i} className="vt-row" style={{ padding: '5px 0', borderBottom: '1px solid var(--vt-line-soft)' }}>
              <span className="vt-muted">{s.label}</span>
              <span className="vt-mono">{s.value.toLocaleString('en-IN')}</span>
            </div>
          ))}
        </div>
        <div>
          <div className="vt-eyebrow vt-down" style={{ fontSize: 12 }}>Resistance</div>
          {resistances.map((r: any, i: number) => (
            <div key={i} className="vt-row" style={{ padding: '5px 0', borderBottom: '1px solid var(--vt-line-soft)' }}>
              <span className="vt-muted">{r.label}</span>
              <span className="vt-mono">{r.value.toLocaleString('en-IN')}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
