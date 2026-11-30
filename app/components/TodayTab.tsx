"use client"

/**
 * Today: the one page to open each day. What to buy and sell from the tested
 * rules, the book at a glance, news on the reader's stocks, and a few things
 * to look at. It reads what the other pages already load and places no orders.
 */
import React, { useCallback, useEffect, useState } from 'react'
import type { DayTradeView, MonthlyView } from '@/lib/signals/service'
import type { PositionalView } from '@/lib/positional/service'
import type { SplitView } from '@/lib/positional/split-service'
import type { DividendView } from '@/lib/positional/dividend-service'
import type { ListingView } from '@/lib/positional/listing-service'
import type { MonthlyPlan } from '@/lib/portfolio/service'
import type { Brief } from '@/lib/brief/core'
import { DEFAULT_CAPITAL, RESULTS_SLOTS, nextActions, type Action } from '@/lib/signals/actions'
import { actionDay, bookSnapshot, headline, ideaGroups, todayActions, topNews } from '@/lib/today/core'
import { isPlanFund } from '@/lib/portfolio/plan-core'
import { useUIStore, type ActiveTab } from '@/lib/stores/ui-store'

export interface TodayData {
  /** IST date and minutes past midnight when the page was built. */
  istDate: string
  istMinutes: number
  day: DayTradeView | null
  monthly: MonthlyView | null
  positional: PositionalView | null
  splits: SplitView | null
  dividends: DividendView | null
  listings: ListingView | null
  plan: MonthlyPlan | null
  performance: { book: { startingCapital: number; points: Array<{ date: string; value: number }> } | null; benchmark: Array<{ date: string; value: number }> } | null
  brief: Brief | null
  perStock: number
  perDayTrade: number
}

const rupees = (n: number | null | undefined, digits = 0) => (n == null ? 'n/a' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: digits })}`)
const signed = (n: number, digits = 1) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}%`
const longDay = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const shortDay = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const SIDE: Record<Action['side'], { verb: string; tag: string; label: string }> = {
  BUY: { verb: 'Buy', tag: 'vt-tag vt-tag-buy', label: 'BUY' },
  SELL: { verb: 'Sell', tag: 'vt-tag vt-tag-sell', label: 'SELL' },
  SHORT: { verb: 'Sell short', tag: 'vt-tag vt-tag-sell', label: 'SELL SHORT' },
}
const SHOWN = 6

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <span className="vt-muted">{label}: <span className="vt-mono" style={{ color: 'var(--vt-text)' }}>{children}</span></span>
}

function ActionCard({ a }: { a: Action }) {
  const side = SIDE[a.side]
  return (
    <article className="vt-card vt-stack" style={{ gap: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <span className={side.tag}>{side.label}</span>
        <span className={a.paper ? 'vt-tag vt-tag-paper' : 'vt-tag vt-tag-live'}>{a.paper ? 'PAPER' : 'LIVE RULE'}</span>
        <span className="vt-muted vt-small">{a.rule}</span>
        <span className="vt-soft vt-small" style={{ marginLeft: 'auto' }}>{a.when}</span>
      </div>
      <div>
        <h3 className="vt-h3">{side.verb} {a.symbol}</h3>
        <div className="vt-soft">{a.why}.</div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 20px', fontSize: 14 }}>
        {a.shares != null && <Fact label="Shares">{a.shares.toLocaleString('en-IN')}</Fact>}
        {a.price != null && <Fact label="Price to plan with">{rupees(a.price, 2)}</Fact>}
        {a.side !== 'SELL' && <Fact label="Stop">{a.stop != null ? rupees(a.stop, 2) : 'none'}</Fact>}
        {a.guide && <Fact label={`Middle past trade ended at (${a.guide.when})`}>{rupees(a.guide.typical, 2)}</Fact>}
      </div>
      {(a.exit || (a.stop != null && a.stopNote)) && (
        <div className="vt-muted vt-small">
          {a.exit}{a.exit && a.stop != null && a.stopNote ? '. ' : ''}{a.stop != null && a.stopNote ? `Stop: ${a.stopNote}` : ''}
        </div>
      )}
    </article>
  )
}

export function TodayView({ data, go }: { data: TodayData; go: (tab: ActiveTab) => void }) {
  const [showAll, setShowAll] = useState(false)
  const [showOptional, setShowOptional] = useState(false)
  const when = actionDay(data.istDate, data.istMinutes)
  const actions = data.day
    ? nextActions({ today: data.istDate, dayTrades: data.day.signals, positional: data.positional, splits: data.splits, dividends: data.dividends, listings: data.listings, monthly: data.monthly, perStock: data.perStock, perDayTrade: data.perDayTrade })
    : []
  const todo = todayActions(actions, data.monthly)
  const book = data.plan?.book
  const snapshot = bookSnapshot(data.performance?.book, data.performance?.benchmark ?? [], book?.exists ? book.value : null)
  const news = topNews(data.brief)
  const ideas = ideaGroups({ ranking: data.plan?.ranking, modeLabel: data.plan?.modeInfo.label, exitRank: data.monthly?.exitRank, holdings: book?.holdings, brief: data.brief })
  const avoid = data.listings?.avoid ?? []
  const paperOpen = (data.positional?.open.length ?? 0) + (data.splits?.open.length ?? 0) + (data.dividends?.open.length ?? 0) + (data.listings?.open.length ?? 0)
  const stocks = book?.holdings.filter(h => !isPlanFund(h.symbol)) ?? []
  const fundValue = (book?.holdings ?? []).filter(h => isPlanFund(h.symbol)).reduce((t, h) => t + h.value, 0)
  const shown = showAll ? todo.items : todo.items.slice(0, SHOWN)
  const dayLabel = when.isToday ? 'today' : `on ${shortDay(when.date)}`

  return (
    <div className="vt-stack" style={{ gap: 28 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <div className="vt-muted" style={{ fontSize: 14 }}>
          {longDay(data.istDate)} · {when.marketOpen ? 'Market open' : 'Market closed'}
          {data.day ? ` · prices are ${data.day.prices === 'live' ? 'live' : 'the last close'}` : ''}
        </div>
        <h1 className="vt-h1">{headline(todo.count, dayLabel)}</h1>
        <div className="vt-muted">Everything here comes from a rule that was tested on 15 years of NSE data. The app places no orders: you place them with your broker.</div>
      </section>

      <div className="vt-split">
        <section className="vt-wide vt-stack" aria-labelledby="today-actions">
          <h2 id="today-actions" className="vt-eyebrow">Buys and sells, in the order to do them</h2>

          {todo.plan && (
            <article className="vt-card vt-stack">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <span className="vt-tag vt-tag-live">LIVE RULE</span>
                <span className="vt-muted vt-small">Monthly Plan · {todo.plan.modeLabel}</span>
                <span className="vt-soft vt-small" style={{ marginLeft: 'auto' }}>Next session, any time</span>
              </div>
              <div>
                <h3 className="vt-h3">{todo.plan.kind === 'start' ? 'Start the Monthly Plan' : 'Place this month\'s plan orders'}</h3>
                <div className="vt-soft">The plan reviews its 20 stocks once a month. These are the changes it asks for. Place the sells first.</div>
              </div>
              <div className="vt-grid-3">
                <div className="vt-stat"><div className="vt-stat-label">Stocks to sell</div><div className="vt-stat-value">{todo.plan.sells}</div></div>
                <div className="vt-stat"><div className="vt-stat-label">Stocks to buy</div><div className="vt-stat-value">{todo.plan.buys}</div></div>
                <div className="vt-stat"><div className="vt-stat-label">Money moving</div><div className="vt-stat-value">{rupees(todo.plan.buyValue + todo.plan.sellValue)}</div></div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button className="vt-btn-primary" onClick={() => go('plan')}>See the order list</button>
                <button className="vt-btn" onClick={() => go('evidence')}>Why this rule</button>
              </div>
            </article>
          )}
          {todo.planBlocked && (
            <div className="vt-card-dashed vt-small vt-muted">The Monthly Plan has orders but they cannot be placed now: {todo.planBlocked}</div>
          )}

          {shown.map(a => <ActionCard key={a.key} a={a} />)}
          {todo.items.length > SHOWN && (
            <button className="vt-btn" onClick={() => setShowAll(v => !v)}>{showAll ? 'Show fewer' : `Show all ${todo.items.length}`}</button>
          )}

          {!todo.count && (
            <div className="vt-card vt-stack" style={{ gap: 6 }}>
              <h3 className="vt-h3">No rule has a buy or a sell {dayLabel}</h3>
              <div className="vt-soft">That is normal. The Monthly Plan trades once a month and the other rules wait for results, splits and dividends. The evening Telegram message tells you when something comes up.</div>
            </div>
          )}

          {todo.optional.length > 0 && (
            <div className="vt-card-dashed vt-stack" style={{ gap: 10 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{todo.optional.length} optional: past the loss limit</div>
                  <div className="vt-muted vt-small">The tested rule has no stop. These are here only if you want to cap a loss.</div>
                </div>
                <button className="vt-btn" onClick={() => setShowOptional(v => !v)}>{showOptional ? 'Hide' : 'Show'}</button>
              </div>
              {showOptional && (
                <div className="vt-scroll-x">
                  <table className="vt-table">
                    <thead><tr><th>Stock</th><th>Rule</th><th>Last price</th><th>Why</th></tr></thead>
                    <tbody>
                      {todo.optional.map(a => (
                        <tr key={a.key}><td style={{ fontWeight: 600 }}>{a.symbol}</td><td className="vt-muted">{a.rule}</td><td className="vt-mono">{rupees(a.price, 2)}</td><td className="vt-soft">{a.why}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {avoid.length > 0 && (
            <div className="vt-card vt-stack" style={{ gap: 10 }}>
              <div>
                <div style={{ fontWeight: 600 }}>Do not buy now: {avoid.length} new {avoid.length === 1 ? 'listing' : 'listings'}</div>
                <div className="vt-muted vt-small">Early investors can start selling on these dates. In testing new listings fell in the 5 sessions before.</div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {avoid.slice(0, 12).map(l => <span key={`${l.symbol}-${l.lockDate}`} className="vt-tag vt-tag-off">{l.symbol} · {shortDay(l.lockDate)}</span>)}
                {avoid.length > 12 && <button className="vt-link-btn vt-small" onClick={() => go('signals')}>and {avoid.length - 12} more</button>}
              </div>
            </div>
          )}
        </section>

        <aside className="vt-side vt-stack">
          <h2 className="vt-eyebrow">Your book</h2>
          <section className="vt-card vt-stack" style={{ gap: 16 }}>
            {book?.exists ? (
              <>
                <div>
                  <div className="vt-muted vt-small">Paper book value</div>
                  <div className="vt-mono" style={{ fontSize: 28 }}>{rupees(book.value)}</div>
                  <div className={`vt-small ${book.pnl >= 0 ? 'vt-up' : 'vt-down'}`}>{rupees(Math.abs(book.pnl))} {book.pnl >= 0 ? 'gain' : 'loss'} on holdings ({signed(book.pnlPct)})</div>
                </div>
                {snapshot && (
                  <div className="vt-grid-2" style={{ gap: 12 }}>
                    <div>
                      <div className="vt-stat-label">Since {shortDay(snapshot.startedOn)}, against NIFTY 500</div>
                      <div className="vt-stat-value">{snapshot.againstIndexPct == null ? 'n/a' : signed(snapshot.againstIndexPct)}</div>
                    </div>
                    <div>
                      <div className="vt-stat-label">Down from its high</div>
                      <div className="vt-stat-value">{signed(snapshot.fromHighPct)}</div>
                    </div>
                  </div>
                )}
                <div className="vt-divider vt-stack" style={{ gap: 8 }}>
                  <div className="vt-row"><span className="vt-muted">{data.plan?.book.mode ? `${data.plan.book.mode[0].toUpperCase()}${data.plan.book.mode.slice(1)} plan, ${stocks.length} stocks` : `${stocks.length} stocks`}</span><span className="vt-mono">{rupees(book.invested - fundValue)}</span></div>
                  {fundValue > 0 && <div className="vt-row"><span className="vt-muted">Gold, bond and US funds</span><span className="vt-mono">{rupees(fundValue)}</span></div>}
                  <div className="vt-row"><span className="vt-muted">Cash</span><span className="vt-mono">{rupees(book.cash)}</span></div>
                  <div className="vt-row"><span className="vt-muted">Paper trades open in other rules</span><span className="vt-mono">{paperOpen}</span></div>
                </div>
              </>
            ) : (
              <div className="vt-soft">You have not started a book yet. Open the Monthly Plan to start one on paper.</div>
            )}
            <button className="vt-link-btn" style={{ textAlign: 'left' }} onClick={() => go('plan')}>Open My book</button>
          </section>

          <section className="vt-card-dashed vt-stack" style={{ gap: 8 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600 }}>How to read this page</h3>
            <div className="vt-small vt-soft"><span className="vt-tag vt-tag-live">LIVE RULE</span> A rule that passed testing. Its orders are meant to be placed with money.</div>
            <div className="vt-small vt-soft"><span className="vt-tag vt-tag-paper">PAPER</span> A newer rule. The app tracks it without money until it has a record.</div>
            <div className="vt-small vt-muted">The Look up pages are information. Nothing on them has been tested as a way to trade, so they never put a buy or sell here.</div>
            <button className="vt-link-btn vt-small" style={{ textAlign: 'left' }} onClick={() => go('evidence')}>See how each rule tested</button>
          </section>
        </aside>
      </div>

      <div className="vt-split">
        <section className="vt-wide vt-stack" aria-labelledby="today-news">
          <h2 id="today-news" className="vt-eyebrow">News</h2>
          <div className="vt-card vt-stack">
            {data.brief ? (
              <>
                <div className="vt-stack" style={{ gap: 6 }}>
                  <div className="vt-muted vt-small">The market on {shortDay(data.brief.asOf)}</div>
                  {data.brief.summary.slice(0, 3).map((line, i) => <div key={i} className="vt-soft">{line}</div>)}
                </div>
                <div className="vt-divider vt-stack" style={{ gap: 12 }}>
                  <div className="vt-muted vt-small">Company filings since the close{news.some(n => n.held) ? ', your stocks first' : ''}</div>
                  {news.length ? news.map((n, i) => (
                    <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'baseline' }}>
                      <span style={{ fontWeight: 600, minWidth: 110 }}>{n.symbol}{n.held && <span className="vt-tag vt-tag-live" style={{ marginLeft: 6 }}>HELD</span>}</span>
                      <span className="vt-soft" style={{ minWidth: 0 }}>
                        {n.url ? <a href={n.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>{n.text}</a> : n.text}
                        <span className="vt-muted vt-small"> · {n.category}</span>
                      </span>
                    </div>
                  )) : <div className="vt-muted">{data.brief.filingsAvailable ? 'No material filings since the close.' : 'Filings are not being collected yet.'}</div>}
                </div>
                <button className="vt-link-btn" style={{ textAlign: 'left' }} onClick={() => go('brief')}>Open the full morning brief</button>
              </>
            ) : <div className="vt-muted">The brief is not ready yet.</div>}
          </div>
        </section>

        <aside className="vt-side vt-stack" aria-labelledby="today-ideas">
          <h2 id="today-ideas" className="vt-eyebrow">Ideas to look at</h2>
          {ideas.length ? ideas.map(g => (
            <section key={g.title} className="vt-card vt-stack" style={{ gap: 10 }}>
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <h3 style={{ fontSize: 16, fontWeight: 600 }}>{g.title}</h3>
                  {!g.tested && <span className="vt-tag vt-tag-off">NOT TESTED</span>}
                </div>
                <div className="vt-muted vt-small">{g.about}</div>
              </div>
              {g.ideas.map(i => (
                <div key={i.symbol} className="vt-row"><span style={{ fontWeight: 600 }}>{i.symbol}</span><span className="vt-muted" style={{ textAlign: 'right' }}>{i.note}</span></div>
              ))}
            </section>
          )) : <div className="vt-card vt-muted">Nothing to show yet.</div>}
          <div className="vt-muted vt-small">Ideas are not actions. A stock moves to the list on the left only when a tested rule calls for it.</div>
        </aside>
      </div>
    </div>
  )
}

const POSITION_KEY = 'signals.positionAmount'
const AMOUNT_KEY = 'signals.dayTradeAmount'
const MODE_KEY = 'monthlyPlan.mode'

export default function TodayTab() {
  const setActiveTab = useUIStore(s => s.setActiveTab)
  const [data, setData] = useState<TodayData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const json = async (url: string) => {
      const res = await fetch(url)
      if (res.status === 401) { window.location.href = '/login'; throw new Error('Signed out') }
      return res.json().catch(() => null)
    }
    let perStock = DEFAULT_CAPITAL / RESULTS_SLOTS, perDayTrade = 50000, mode = ''
    try {
      const p = Number(localStorage.getItem(POSITION_KEY)); if (p >= 1000) perStock = p
      const d = Number(localStorage.getItem(AMOUNT_KEY)); if (d >= 1000) perDayTrade = d
      mode = localStorage.getItem(MODE_KEY) ?? ''
    } catch { /* no storage */ }
    try {
      // The signals are the page; the rest fills in as it arrives and may be missing
      const [signals, plan, performance, brief] = await Promise.all([
        json('/api/signals'),
        json(`/api/model-portfolio/plan${mode ? `?mode=${encodeURIComponent(mode)}` : ''}`).catch(() => null),
        json('/api/model-portfolio/performance').catch(() => null),
        json('/api/brief').catch(() => null),
      ])
      if (!signals?.success) throw new Error(signals?.error || 'Could not load today\'s actions')
      // The ideas need the ranking in the mode the book follows, which is only known once the plan is back
      let planData: MonthlyPlan | null = plan?.success ? plan.plan : null
      if (planData?.book.mode && planData.book.mode !== planData.mode) {
        const again = await json(`/api/model-portfolio/plan?mode=${planData.book.mode}`).catch(() => null)
        if (again?.success) planData = again.plan
      }
      const now = new Date(Date.now() + 5.5 * 3600 * 1000)
      setData({
        istDate: now.toISOString().slice(0, 10), istMinutes: now.getUTCHours() * 60 + now.getUTCMinutes(),
        day: signals.day ?? null, monthly: signals.monthly ?? null, positional: signals.positional ?? null, splits: signals.splits ?? null,
        dividends: signals.dividends ?? null, listings: signals.listings ?? null,
        plan: planData,
        performance: performance?.success ? performance : null,
        brief: brief?.success ? brief.brief : null,
        perStock, perDayTrade,
      })
      setError(null)
    } catch (e: any) { setError(e.message) }
  }, [])

  useEffect(() => { load() }, [load])

  if (error && !data) return <div className="error">{error} <button className="vt-btn" style={{ marginLeft: 12 }} onClick={load}>Try again</button></div>
  if (!data) return <div className="loading">Working out what there is to do today…</div>
  return <TodayView data={data} go={setActiveTab} />
}
