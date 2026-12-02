'use client'

/**
 * Monthly list: the 20 stocks to hold this month, in three styles.
 *
 * Four views: the practice account at current prices, this month's changes
 * for the style being looked at, how the style has done, and the reader's
 * real Zerodha shares (read only).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { MonthlyPlan, BrokerHoldingRow } from '@/lib/portfolio/service'
import { holdingValue } from '@/lib/portfolio/plan-core'
import CautionNote from './CautionNote'
import { More, Move, SideTag, Stat, Table, shortDay, toneOf } from './vt'
import { plainWords } from '@/lib/today/plain'
import { planGuide } from '@/lib/signals/price-guide'
import type { TrackRecord } from '@/lib/portfolio/signals'
import { FUND_SHARES, MODES, DEFAULT_MODE, PLAN_FUNDS, PORTFOLIO_RULES, type RiskMode } from '@/lib/portfolio/config'
import research from '@/research/results/summary.json'
import fundResearch from '@/research/results/funds.json'

type Mode = RiskMode
const MODE_IDS = Object.keys(MODES) as Mode[]

const MODE_KEY = 'monthlyPlan.mode'
const TREND_KEY = 'monthlyPlan.trendFilter'
const VIEW_KEY = 'monthlyPlan.view'
const VIEWS = [
  { id: 'book', label: 'My practice account' },
  { id: 'plan', label: "This month's changes" },
  { id: 'record', label: 'How it has done' },
  { id: 'zerodha', label: 'My Zerodha shares' },
] as const
type View = (typeof VIEWS)[number]['id']
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
const pct = (n: number, d = 1) => `${n >= 0 ? '+' : ''}${n.toFixed(d)}%`
const signedInr = (n: number) => `${n >= 0 ? '+' : '−'}${inr(Math.abs(n))}`

/** Each style in one short sentence. */
const STYLE_WORDS: Record<Mode, string> = {
  growth: 'The 20 fastest rising stocks. Biggest gains, biggest drops.',
  balanced: 'Rising and steady stocks. Smaller gains, smaller drops.',
  defensive: 'The 20 steadiest stocks. Smallest gains, smallest drops.',
}

/** Sentences from the server in the page's everyday words. */
function tidy(text: string): string {
  return plainWords(text)
    .replace(/^NIFTY 200 is [\d.]+% below its 200-day average: the trend filter holds cash\.$/, 'The market is falling, so this month stays in cash.')
    .replace(/^Trend data unavailable.*$/, 'No market data yet, so this month stays in cash.')
    .replace(/^The market is open but Zerodha is not connected.*$/, 'Zerodha is not connected. These prices are from the last close.')
    .replace(/^Trend filter is on and the market is in a downtrend: move to cash$/, 'The market is falling: move to cash')
    .replace(/Rank fell to (\d+); holdings are kept only down to rank (\d+)/, 'Fell to number $1 on the list. Stocks stay only down to number $2')
    .replace(/^New pick, rank (\d+)$/, 'New, number $1 on the list')
    .replace(/No longer ranked/, 'No longer on the list')
    .replace(/\bRank (\d+)/g, 'Number $1 on the list')
    .replace(/\brank (\d+)/g, 'number $1 on the list')
    .replace(/that rank higher/g, 'higher on the list')
    .replace(/\bThe trend filter\b/g, 'The cash rule')
    .replace(/\bthe trend filter\b/g, 'the cash rule')
    .replace(/No rebalance recorded yet/, 'No monthly update saved yet')
    .replace(/\b(Already|Last) rebalanced\b/g, '$1 updated')
    .replace(/\brebalance\b/g, 'monthly update')
    .replace(/\bpaper\b/g, 'practice')
    .replace(/\bbook\b/g, 'account')
    .replace(/\bsector\b/g, 'industry')
}

/** Text in a table cell that may run to a second line. */
const Wrap = ({ children }: { children: React.ReactNode }) => <div style={{ whiteSpace: 'normal', minWidth: 160, maxWidth: 320 }}>{children}</div>
const statGrid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }

interface Performance {
  book: { mode: Mode; startingCapital: number; points: Array<{ date: string; value: number; type: string }> } | null
  benchmark: Array<{ date: string; value: number }>
}

type PeriodKey = 'full' | 'to2019' | 'since2020' | 'since2022'
interface PeriodStats { cagrPct: number; maxDrawdownPct: number }
interface Edge { excessCagrPct: number; tStat: number }
interface Backtest {
  key: string
  afterTax: Record<PeriodKey, PeriodStats>
  versusBenchmark: { afterTax: Record<PeriodKey, Edge> } | null
  turnoverPctPerYear: number
  taxPctPerYear: number
  chargesPctPerYear: number
  slippagePctPerYear: number
}

/** Past results of a style exactly as the list runs it. */
function backtestFor(mode: Mode, trendFilter: boolean): Backtest | undefined {
  const key = trendFilter ? MODES[mode].researchKeyWithTrendFilter : MODES[mode].researchKey
  return (research.strategies as unknown as Backtest[]).find(s => s.key === key)
}

/** Past results of a style with a share of the account in the three funds. */
function fundBacktest(mode: Mode, share: number): { cagrPct: number; maxDrawdownPct: number } | undefined {
  const byShare = (fundResearch.byModeAndFundSharePct as Record<string, Record<string, { cagrPct: number; maxDrawdownPct: number }>>)[mode]
  return byShare?.[String(Math.round(share * 100))]
}

/** Prices from /api/model-portfolio/live, polled while the market is open. */
interface LiveView {
  brokerConnected: boolean
  marketOpen: boolean
  source: 'live' | 'last close'
  at: string
  lastCloseFor: string[]
  quotes: Record<string, { price: number; previousClose: number | null }>
  cash: number
  brokerHoldings: BrokerHoldingRow[] | null
  cautions?: MonthlyPlan['cautions']
}

const LIVE_POLL_MS = 15000
const KITE_LOGIN = '/api/auth/kite/login'
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false })
const price = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function MonthlyPlanTab() {
  const [mode, setMode] = useState<Mode>(DEFAULT_MODE)
  const [trendFilter, setTrendFilter] = useState(false)
  // Null: use the share the book already keeps in funds
  const [fundShare, setFundShare] = useState<number | null>(null)
  const [view, setView] = useState<View>('book')
  const [plan, setPlan] = useState<MonthlyPlan | null>(null)
  const [live, setLive] = useState<LiveView | null>(null)
  const [perf, setPerf] = useState<Performance | null>(null)
  const [record, setRecord] = useState<TrackRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    try {
      setTrendFilter(localStorage.getItem(TREND_KEY) === '1')
      const savedView = localStorage.getItem(VIEW_KEY)
      if (VIEWS.some(v => v.id === savedView)) setView(savedView as View)
    } catch { /* storage unavailable */ }
  }, [])

  // Only the latest request may update the page: an earlier mode's answer can arrive later
  const latestLoad = useRef(0)
  const load = useCallback(async (m: Mode, trend: boolean, funds: number | null, quiet = false) => {
    const request = ++latestLoad.current
    if (!quiet) setLoading(true)
    setError(null)
    try {
      const [planRes, perfRes, recordRes] = await Promise.all([
        fetch(`/api/model-portfolio/plan?mode=${m}&trend=${trend ? 1 : 0}${funds == null ? '' : `&funds=${Math.round(funds * 100)}`}`),
        fetch('/api/model-portfolio/performance'),
        fetch('/api/model-portfolio/track-record'),
      ])
      if (planRes.status === 401) { window.location.href = '/login'; return }
      const planJson = await planRes.json()
      if (request !== latestLoad.current) return
      if (!planJson.success) throw new Error(planJson.details || planJson.error || 'Failed to build plan')
      setPlan(planJson.plan)
      const perfJson = await perfRes.json()
      if (perfJson.success) setPerf(perfJson)
      const recordJson = await recordRes.json().catch(() => null)
      if (recordJson?.success) setRecord(recordJson)
    } catch (e: any) {
      // Never leave another mode's plan on screen under this mode's heading
      if (request !== latestLoad.current) return
      setPlan(null)
      setError(e.message.split('\n')[0].slice(0, 200))
    } finally {
      if (request === latestLoad.current) setLoading(false)
    }
  }, [])

  useEffect(() => { load(mode, trendFilter, fundShare) }, [mode, trendFilter, fundShare, load])

  // Open on the style the account follows. A style looked at earlier is only remembered when there is no account yet.
  const followedBook = useRef(false)
  useEffect(() => {
    if (followedBook.current || !plan) return
    followedBook.current = true
    let saved: string | null = null
    try { saved = localStorage.getItem(MODE_KEY) } catch { /* storage unavailable */ }
    const open = plan.book.mode ?? (saved && (MODE_IDS as string[]).includes(saved) ? (saved as Mode) : null)
    if (open && open !== mode) setMode(open)
  }, [plan, mode])

  const loadLive = useCallback(async () => {
    try {
      const json = await fetch('/api/model-portfolio/live').then(r => r.json())
      if (json.success) setLive(json)
    } catch { /* keep the last prices on screen */ }
  }, [])

  // Real holdings once, then fresh prices every few seconds while the market is open
  const connected = plan?.brokerConnected ?? false
  const polling = connected && (plan?.marketOpen ?? false)
  useEffect(() => {
    if (!connected) { setLive(null); return }
    loadLive()
    if (!polling) return
    const timer = setInterval(() => { if (!document.hidden) loadLive() }, LIVE_POLL_MS)
    return () => clearInterval(timer)
  }, [connected, polling, loadLive])

  const chooseMode = (m: Mode) => {
    setMode(m)
    setMessage(null)
    try { localStorage.setItem(MODE_KEY, m) } catch { /* ignore */ }
  }

  const chooseView = (v: View) => {
    setView(v)
    try { localStorage.setItem(VIEW_KEY, v) } catch { /* ignore */ }
    window.scrollTo({ top: 0 })
  }

  const toggleTrend = (on: boolean) => {
    setTrendFilter(on)
    try { localStorage.setItem(TREND_KEY, on ? '1' : '0') } catch { /* ignore */ }
  }

  const post = async (url: string, body: object, done: (json: any) => string) => {
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Failed')
      setMessage(done(json))
      await Promise.all([load(mode, trendFilter, fundShare, true), loadLive()])
    } catch (e: any) {
      setMessage(`Not done. ${tidy(String(e.message))}`)
    } finally {
      setBusy(false)
    }
  }

  const runAction = () => {
    if (!plan) return
    const { kind, orders } = plan.action
    const what =
      kind === 'start' ? `Start your practice account with the ${MODES[mode].label} list?`
      : kind === 'switch' ? `Switch your practice account from ${MODES[plan.book.mode!].label} to ${MODES[mode].label}?`
      : `Save this month's changes as practice trades?`
    const ok = window.confirm(
      `${what}\n\n${orders.length} practice ${orders.length === 1 ? 'trade' : 'trades'} at ${plan.prices.source === 'live' ? 'live' : 'last close'} prices, with costs.\n` +
      `No real orders are placed.`
    )
    if (!ok) return
    post('/api/model-portfolio/rebalance', { mode, trendFilter, fundShare: plan.fundShare * 100 },
      json => `Saved ${json.fills.length} practice trades. Your account is worth ${inr(json.value)}.`)
  }

  const trade = (symbol: string, side: 'BUY' | 'SELL', held: number) => {
    const answer = window.prompt(
      side === 'SELL'
        ? `Sell how many ${symbol}? You hold ${held}. This is a practice trade.`
        : `Buy how many more ${symbol}? This is a practice trade.`,
      side === 'SELL' ? String(held) : ''
    )
    if (answer === null) return
    const qty = Number(answer.trim())
    if (!Number.isInteger(qty) || qty <= 0) { setMessage('Not done. Enter a whole number of shares.'); return }
    post('/api/model-portfolio/trade', { symbol, side, qty },
      json => `${side === 'SELL' ? 'Sold' : 'Bought'} ${json.fill.qty} ${symbol} at ${price(json.fill.fillPrice)}. Costs ${inr(json.fill.charges)}. Cash is now ${inr(json.cash)}.`)
  }

  const plain = backtestFor(mode, false)
  const filtered = backtestFor(mode, true)
  const shownFundShare = fundShare ?? plan?.fundShare ?? 0
  const noFunds = fundBacktest(mode, 0), withFunds = fundBacktest(mode, shownFundShare)

  const stylePicker = (
    <section className="vt-card vt-stack">
      <div className="vt-eyebrow">Pick a style to look at</div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {MODE_IDS.map(m => (
          <button key={m} className="vt-pick" onClick={() => chooseMode(m)} aria-pressed={mode === m}>
            <div style={{ fontWeight: 600 }}>
              {MODES[m].label}
              {plan?.book.mode === m && <span className="vt-tag vt-tag-live" style={{ marginLeft: 8 }}>YOURS</span>}
            </div>
            <div className="vt-muted vt-small" style={{ marginTop: 4 }}>{STYLE_WORDS[m]}</div>
          </button>
        ))}
      </div>
      <div className="vt-muted vt-small">Looking does not change your account.</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px 28px', alignItems: 'flex-end' }}>
        <label className="vt-field">Keep some money in gold, bond and US funds
          <select value={Math.round(shownFundShare * 100)} onChange={e => setFundShare(Number(e.target.value) / 100)}>
            {FUND_SHARES.map(s => <option key={s} value={Math.round(s * 100)}>{s === 0 ? 'None' : `${Math.round(s * 100)}%`}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer', fontSize: 14, minHeight: 38 }}>
          <input type="checkbox" checked={trendFilter} onChange={e => toggleTrend(e.target.checked)} />
          Move to cash when the market is falling
        </label>
      </div>
      <More summary="More on these two">
        <p>
          <b>Funds:</b> split equally between {PLAN_FUNDS.map(f => f.label.toLowerCase().replace('us nasdaq', 'US Nasdaq')).join(', ')}. They soften the drops.
          {noFunds && withFunds && shownFundShare > 0 && (
            <> In the past, {Math.round(shownFundShare * 100)}% in funds took the gain from {noFunds.cagrPct.toFixed(1)}% to {withFunds.cagrPct.toFixed(1)}% a
              year. The biggest drop went from {noFunds.maxDrawdownPct.toFixed(0)}% to {withFunds.maxDrawdownPct.toFixed(0)}%.</>
          )}
          {' '}Gold and the US fund had unusually good years then.
        </p>
        <p style={{ marginTop: 8 }}>
          <b>Cash rule:</b> holds cash while NIFTY 200 is below its 200-day average.
          {plain && filtered && (
            <> In the past it took the gain from {plain.afterTax.full.cagrPct.toFixed(1)}% to {filtered.afterTax.full.cagrPct.toFixed(1)}% a
              year. The biggest drop went from {plain.afterTax.full.maxDrawdownPct.toFixed(0)}% to {filtered.afterTax.full.maxDrawdownPct.toFixed(0)}%.</>
          )}
          {trendFilter && shownFundShare > 0 && ' We have not checked the two settings together.'}
        </p>
      </More>
      {plan && plan.book.exists && shownFundShare !== plan.book.fundShare && (
        <div className="vt-note">Your account keeps {Math.round(plan.book.fundShare * 100)}% in funds now. The changes below would alter that.</div>
      )}
    </section>
  )

  const ready = plan && !loading
  return (
    <div className="vt-stack" style={{ gap: 16 }}>
      <section className="vt-stack" style={{ gap: 12 }}>
        <div className="vt-stack" style={{ gap: 4 }}>
          <h1 className="vt-h1">Monthly list</h1>
          <div className="vt-muted">Once a month, hold the {PORTFOLIO_RULES.topN} strongest stocks. Here is the list and your practice account.</div>
        </div>
        <div className="vt-chips">
          {VIEWS.map(v => (
            <button key={v.id} className="vt-chip" aria-pressed={view === v.id} onClick={() => chooseView(v.id)}>{v.label}</button>
          ))}
        </div>
        <More summary="How this works">
          The app picks from the {PORTFOLIO_RULES.universeSize} most traded stocks. You hold the {PORTFOLIO_RULES.topN} in equal amounts.
          At most {PORTFOLIO_RULES.maxPerSector} come from one industry. A stock you hold stays until it falls below
          number {PORTFOLIO_RULES.exitRank} on the list. Your practice account changes only when you save.
        </More>
      </section>

      {loading && <div className="loading">Loading the monthly list…</div>}
      {error && (
        <div className="error">
          Could not load the monthly list. Please try again.
          <More summary="Details">{error}</More>
        </div>
      )}
      {message && <div className="vt-card" style={{ borderColor: 'var(--vt-link)' }}>{message}</div>}

      {ready && view === 'book' && (
        <>
          <PriceStatus plan={plan} live={live} />
          <HoldingsCard plan={plan} live={live} busy={busy} onTrade={trade} onOpenPlan={() => chooseView('plan')} />
          <NextStep plan={plan} onOpenPlan={() => chooseView('plan')} />
        </>
      )}

      {view === 'plan' && stylePicker}
      {ready && view === 'plan' && (
        <>
          <div className="vt-cards" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div className="vt-card" style={{ padding: 16 }}>
              <div className="vt-stat-label">Market direction</div>
              {plan.regime ? (
                <>
                  <div className={plan.regime.invested ? 'vt-up' : 'vt-down'} style={{ fontSize: 19, fontWeight: 600 }}>{plan.regime.invested ? 'Rising' : 'Falling'}</div>
                  <div className="vt-muted vt-small">NIFTY 200 is {Math.abs(plan.regime.distancePct).toFixed(1)}% {plan.regime.distancePct >= 0 ? 'above' : 'below'} its 200-day average.</div>
                </>
              ) : <div className="vt-muted vt-small">Not enough data yet.</div>}
            </div>
            <div className="vt-card" style={{ padding: 16 }}>
              <div className="vt-stat-label">This month</div>
              <div style={{ fontSize: 19, fontWeight: 600 }}>{plan.exposure.invested ? 'In stocks' : 'In cash'}</div>
              <div className="vt-muted vt-small">
                {plan.exposure.invested ? `The list uses prices from ${shortDay(plan.asOf)}.`
                  : plan.regime ? 'The market is falling, so the cash rule holds cash.'
                  : 'No market data yet, so the cash rule holds cash.'}
              </div>
            </div>
            <div className="vt-card" style={{ padding: 16, borderColor: plan.freshness.ok ? undefined : 'var(--vt-paper-line)' }}>
              <div className="vt-stat-label">Prices</div>
              <div className={plan.freshness.ok ? 'vt-up' : ''} style={{ fontSize: 19, fontWeight: 600, color: plan.freshness.ok ? undefined : 'var(--vt-paper-text)' }}>{plan.freshness.ok ? 'Up to date' : 'Old'}</div>
              <div className="vt-muted vt-small">{plan.freshness.latestDate ? `Last prices are from ${shortDay(plan.freshness.latestDate)}.` : 'No prices yet.'}</div>
            </div>
          </div>

          <ActionCard plan={plan} busy={busy} onRun={runAction} />
          <PicksCard plan={plan} />
        </>
      )}

      {view === 'record' && (
        <>
          <div className="vt-chips" aria-label="Style">
            {MODE_IDS.map(m => (
              <button key={m} className="vt-chip" aria-pressed={mode === m} onClick={() => chooseMode(m)}>
                {MODES[m].label}{plan?.book.mode === m ? ' (yours)' : ''}
              </button>
            ))}
          </div>
          <PastCard mode={mode} trendFilter={trendFilter} />
          {ready && <LiveRecordCard record={record} mode={mode} />}
          {ready && <PerformanceCard perf={perf} />}
        </>
      )}

      {ready && view === 'zerodha' && (
        <>
          <PriceStatus plan={plan} live={live} />
          <BrokerHoldingsCard plan={plan} live={live} />
        </>
      )}
    </div>
  )
}

/** One line on the account view about the monthly update, with a way to the changes. */
function NextStep({ plan, onOpenPlan }: { plan: MonthlyPlan; onOpenPlan: () => void }) {
  const { book, action } = plan
  if (!book.exists) return null
  const sells = book.holdings.filter(h => !h.keep).length
  const text = action.kind !== 'rebalance'
    ? `You are looking at ${MODES[plan.mode].label}. Your account follows ${MODES[book.mode!].label}.`
    : action.canExecute
      ? `This month's changes are ready: ${action.orders.length} ${action.orders.length === 1 ? 'trade' : 'trades'}.`
      : sells > 0 ? `Nothing to do now. Next month would sell ${sells} of your stocks.` : 'Nothing to do now. Next month would keep every stock.'
  return (
    <section className="vt-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div><strong>Monthly update</strong><div className="vt-muted" style={{ fontSize: 14 }}>{text}</div></div>
      <button className="vt-btn-primary" onClick={onOpenPlan}>See this month&apos;s changes</button>
    </section>
  )
}

const monthYear = (d: number) =>
  new Date(Date.UTC(Math.floor(d / 10000), Math.floor(d / 100) % 100 - 1, 1)).toLocaleString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })

/** How the chosen style did in the past, from the research run (scripts/research/run.ts). */
function PastCard({ mode, trendFilter }: { mode: Mode; trendFilter: boolean }) {
  const strategy = backtestFor(mode, trendFilter)
  const nifty500 = research.indices.find(i => i.key === 'nifty-500')
  const label = MODES[mode].label
  if (!strategy || !strategy.versusBenchmark) {
    return <section className="vt-card vt-muted">No past results for {label} yet.</section>
  }
  const rows: Array<[string, Record<PeriodKey, PeriodStats>]> = [
    [`${label}${trendFilter ? ', with the cash rule' : ''}`, strategy.afterTax],
    ['All 500 stocks, equal amounts', research.benchmark.afterTax as Record<PeriodKey, PeriodStats>],
    ...(nifty500 ? [['NIFTY 500, price only', nifty500.priceReturn as Record<PeriodKey, PeriodStats>] as [string, Record<PeriodKey, PeriodStats>]] : []),
  ]
  const edge = strategy.versusBenchmark.afterTax
  // With many methods tried, some look good by chance: 2 is weak, 3 is the bar
  const sure = (t: number) => (Math.abs(t) >= 3 ? 'Very' : Math.abs(t) >= 2 ? 'Fairly' : 'Not sure')
  const columns: Array<[PeriodKey, string]> = [
    ['full', 'All years'],
    ['to2019', '2011 to 2019'],
    ['since2020', 'Since 2020'],
    ['since2022', 'Since 2022'],
  ]
  const years = Math.round((research.dataThrough - research.dataFrom) / 10000)
  const all = strategy.afterTax.full
  return (
    <section className="vt-card vt-stack">
      <div>
        <h3 className="vt-h3">How {label} did in the past{trendFilter ? ', with the cash rule' : ''}</h3>
        <div className="vt-muted" style={{ fontSize: 14 }}>We checked {years} years of prices, {monthYear(research.dataFrom)} to {monthYear(research.dataThrough)}.</div>
      </div>
      <div style={statGrid}>
        <Stat label="Gain a year" value={`${all.cagrPct.toFixed(1)}%`} note="after costs and tax" />
        <Stat label="Biggest drop" value={`${all.maxDrawdownPct.toFixed(0)}%`} tone="vt-down" />
        <Stat label="Against all 500 stocks" value={`${pct(edge.full.excessCagrPct)} a year`} tone={toneOf(edge.full.excessCagrPct)} />
        <Stat label="How sure we are" value={sure(edge.full.tStat)} />
      </div>
      <div className="vt-note">
        At its worst it lost {Math.abs(all.maxDrawdownPct).toFixed(0)}% of its value. The past does not promise the future.
      </div>
      <More summary="By period">
        <Table
          head={['', ...columns.map(c => c[1])]}
          keys={rows.map(r => r[0])}
          rows={rows.map(([name, r]) => [
            <Wrap key="n">{name}</Wrap>,
            ...columns.map(([key]) => <>{r[key].cagrPct.toFixed(1)}% a year <span className="vt-muted">(drop {r[key].maxDrawdownPct.toFixed(0)}%)</span></>),
          ])}
        />
        <p style={{ marginTop: 8 }}>
          Since 2022: {pct(edge.since2022.excessCagrPct)} a year against all 500 stocks. How sure we are: {sure(edge.since2022.tStat).toLowerCase()}.
        </p>
      </More>
      <More summary="How we checked">
        Each month we picked from the 500 most traded stocks of that day. We took off costs and tax, and added dividends.
        Tax took about {strategy.taxPctPerYear.toFixed(1)}% a year and costs about {(strategy.chargesPctPerYear + strategy.slippagePctPerYear).toFixed(1)}%.
        The NIFTY 500 row has no dividends, costs or tax.
        We tried {research.strategies.length} methods, so the best one is partly luck.
      </More>
    </section>
  )
}

/** Where the prices on the page come from, and a warning when they are old during trading hours. */
function PriceStatus({ plan, live }: { plan: MonthlyPlan; live: LiveView | null }) {
  const source = live?.source ?? plan.prices.source
  const at = live?.at ?? plan.prices.at
  const isLive = source === 'live'
  const onClose = (live?.lastCloseFor ?? plan.prices.lastCloseFor).filter(s => plan.book.holdings.some(h => h.symbol === s))
  const warn = plan.marketOpen && !isLive
  const text = isLive
    ? `Prices are live. Updated ${timeOf(at)}.${onClose.length > 0 ? ` No live price for ${onClose.join(', ')}.` : ''}`
    : warn ? 'Prices are from the last close and may be far from now. Connect Zerodha for live prices.'
    : plan.brokerConnected ? 'Prices are from the last close. Zerodha sent no prices.'
    : 'Prices are from the last close. Connect Zerodha for live prices.'
  return (
    <div className={warn ? 'vt-note' : 'vt-muted'} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 14 }}>
      <span>{text}</span>
      {!plan.brokerConnected && <a href={KITE_LOGIN} className="vt-btn" style={{ whiteSpace: 'nowrap' }}>Connect Zerodha</a>}
    </div>
  )
}

/** The practice account as it stands: what was bought, at what price, and what it is worth now. */
function HoldingsCard({ plan, live, busy, onTrade, onOpenPlan }: {
  plan: MonthlyPlan; live: LiveView | null; busy: boolean; onTrade: (symbol: string, side: 'BUY' | 'SELL', held: number) => void; onOpenPlan: () => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  const cautions = plan.cautions ?? {}
  const { book } = plan
  if (!book.exists) {
    return (
      <section className="vt-card vt-stack">
        <h3 className="vt-h3">My practice account</h3>
        <div className="vt-muted">Not started yet. It begins with {inr(book.startingCapital)} of pretend money.</div>
        <div><button className="vt-btn-primary" onClick={onOpenPlan}>Pick a style to start</button></div>
      </section>
    )
  }

  // Latest prices from the poll, when there are any
  const rows = book.holdings.map(h => {
    const quote = live?.quotes[h.symbol]
    return quote ? { ...h, price: quote.price, previousClose: quote.previousClose, ...holdingValue(h.qty, h.avgPrice, quote.price, quote.previousClose) } : h
  })
  const cash = live?.cash ?? book.cash
  const invested = rows.reduce((sum, h) => sum + h.value, 0)
  const value = cash + invested
  const total = value - book.startingCapital
  const before = rows.reduce((sum, h) => sum + h.qty * (h.previousClose ?? h.price), 0)
  const today = invested - before

  return (
    <section className="vt-card vt-stack">
      <div>
        <h3 className="vt-h3">My practice account</h3>
        <div className="vt-muted" style={{ fontSize: 14 }}>Pretend money, following the {MODES[book.mode!].label} list. Started with {inr(book.startingCapital)}.</div>
      </div>
      <div style={statGrid}>
        <Stat label="Worth now" value={inr(value)} />
        <Stat label="Today" value={before > 0 ? signedInr(today) : 'n/a'} tone={toneOf(today)} note={before > 0 ? pct(today / before * 100, 2) : undefined} />
        <Stat label="Since the start" value={signedInr(total)} tone={toneOf(total)} note={pct(total / book.startingCapital * 100)} />
        <Stat label="Cash" value={inr(cash)} />
      </div>

      {rows.length === 0 ? (
        <div className="vt-muted">No shares right now. It is all in cash.</div>
      ) : (
        <>
          <Table
            head={['Stock', 'Shares', 'Bought at', 'Now', 'Profit or loss', 'Next month']}
            numeric={[1, 2, 3, 4]}
            limit={40}
            keys={rows.map(h => h.symbol)}
            rows={rows.map(h => [
              <><span style={{ fontWeight: 600 }}>{h.symbol}</span><CautionNote caution={cautions[h.symbol]} /></>,
              h.qty,
              price(h.avgPrice),
              price(h.price),
              <span className={toneOf(h.pnl)}>{signedInr(h.pnl)} ({pct(h.pnlPct)})</span>,
              <>
                {h.keep ? 'Keep' : <span style={{ color: 'var(--vt-paper-text)', fontWeight: 600 }}>Sell</span>}
                <button className="vt-link-btn vt-small" style={{ marginLeft: 10 }} aria-expanded={open === h.symbol} onClick={() => setOpen(open === h.symbol ? null : h.symbol)}>
                  {open === h.symbol ? 'Close' : 'Change'}
                </button>
                {open === h.symbol && (
                  <Wrap>
                    {!h.keep && h.note && <div className="vt-muted vt-small" style={{ margin: '6px 0' }}>{tidy(h.note)}.</div>}
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                      <button className="vt-btn vt-small" style={{ padding: '4px 10px' }} disabled={busy} onClick={() => onTrade(h.symbol, 'SELL', h.qty)}>Exit</button>
                      <button className="vt-btn vt-small" style={{ padding: '4px 10px' }} disabled={busy} onClick={() => onTrade(h.symbol, 'BUY', h.qty)}>Buy more</button>
                    </div>
                  </Wrap>
                )}
              </>,
            ])}
          />
          <div className="vt-muted vt-small">Exit and Buy more are practice trades. The next monthly update brings the account back to the list.</div>
        </>
      )}
    </section>
  )
}

/** What the style being looked at would hold this month. */
function PicksCard({ plan }: { plan: MonthlyPlan }) {
  const [wide, setWide] = useState(false)
  const label = MODES[plan.mode].label
  const heldCount = plan.picks.filter(p => p.held).length

  return (
    <section className="vt-card vt-stack">
      <div>
        <h3 className="vt-h3">The {label} list this month</h3>
        <div className="vt-muted" style={{ fontSize: 14 }}>
          Chosen on prices from {shortDay(plan.asOf)}.{plan.book.exists && ` You hold ${heldCount} of these ${plan.picks.length}.`}
        </div>
      </div>
      {plan.action.skippedUnaffordable.length > 0 && (
        <div className="vt-muted vt-small">Left out because one share costs too much: {plan.action.skippedUnaffordable.join(', ')}.</div>
      )}
      <div className="vt-chips">
        <button className="vt-chip" aria-pressed={wide} onClick={() => setWide(w => !w)}>More columns</button>
      </div>
      <RankingTable rows={plan.picks} mode={plan.mode} wide={wide} />
      {wide && (
        <div className="vt-muted vt-small">
          The 6 and 12 month prices show where past stocks on this list stood, with a good and a bad case. They are not prices to sell at.
        </div>
      )}
      <More summary={`Top ${plan.ranking.length}, in order`}>
        <RankingTable rows={plan.ranking} numbered wide={wide} />
      </More>
    </section>
  )
}

const dayMonth = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

function RankingTable({ rows, numbered, mode, wide }: { rows: MonthlyPlan['ranking']; numbered?: boolean; mode?: Mode; wide: boolean }) {
  const guide = (close: number, horizon: 'sixMonths' | 'twelveMonths') => {
    const g = mode ? planGuide(close, mode, horizon) : null
    return g ? <>{price(g.typical)} <span className="vt-muted vt-small">({price(g.good)} / {price(g.bad)})</span></> : ''
  }
  const head = [
    ...(numbered ? ['No.'] : []), 'Stock', 'Industry', '12-month rise', rows[0]?.lastDate ? `Price on ${dayMonth(rows[0].lastDate)}` : 'Price', 'On the list', 'You hold it',
    ...(wide ? ['Price swings', 'Score', 'Traded a day'] : []),
    ...(wide && mode ? ['6 months later', '12 months later'] : []),
  ]
  const first = numbered ? 1 : 0
  return (
    <Table
      head={head}
      numeric={[first + 2, first + 3, ...(wide ? [first + 6, first + 7, first + 8, first + 9, first + 10] : [])]}
      limit={numbered ? 30 : 40}
      keys={rows.map(r => r.symbol)}
      rows={rows.map(r => [
        ...(numbered ? [r.rank] : []),
        <span style={{ fontWeight: 600 }}>{r.symbol}</span>,
        r.industry,
        <Move pct={r.momentumPct} />,
        price(r.lastClose),
        r.selected ? 'Yes' : '',
        r.held ? 'Yes' : '',
        ...(wide ? [r.volatilityPct == null ? '' : `${r.volatilityPct.toFixed(0)}%`, r.scorePct.toFixed(0), `₹${r.tradedValueCr.toFixed(0)} Cr`] : []),
        ...(wide && mode ? [guide(r.lastClose, 'sixMonths'), guide(r.lastClose, 'twelveMonths')] : []),
      ])}
    />
  )
}

/** The trades that would take the account to the style being looked at. Nothing happens until the button is pressed. */
function ActionCard({ plan, busy, onRun }: { plan: MonthlyPlan; busy: boolean; onRun: () => void }) {
  const cautions = plan.cautions ?? {}
  const { action, book } = plan
  const label = MODES[plan.mode].label
  const sells = action.orders.filter(o => o.side === 'SELL').length
  const buys = action.orders.length - sells
  const counts = action.orders.length === 0 ? 'none' : [sells ? `sell ${sells}` : '', buys ? `buy ${buys}` : ''].filter(Boolean).join(', ')
  const title =
    action.kind === 'start' ? `Start your practice account with ${label}`
    : action.kind === 'switch' ? `Switch from ${MODES[book.mode!].label} to ${label}: ${counts}`
    : `This month's changes: ${counts}`
  const intro =
    action.kind === 'start' ? `Buys the ${label} list in equal amounts with ${inr(book.startingCapital)} of pretend money.`
    : action.kind === 'switch' ? `Your account follows ${MODES[book.mode!].label}. Leave this alone if you only wanted to look.`
    : ''
  const button = action.kind === 'start' ? 'Start practice account' : action.kind === 'switch' ? `Switch to ${label}` : 'Save these as practice trades'
  const blocked = !action.blocked ? null : !plan.freshness.ok ? 'Prices are old, so nothing can be saved yet.' : tidy(action.blocked)

  return (
    <section className="vt-card vt-stack" style={{ borderColor: action.kind === 'switch' ? 'var(--vt-paper-line)' : undefined }}>
      <div>
        <h3 className="vt-h3">{title}</h3>
        {intro && <div className="vt-muted" style={{ fontSize: 14 }}>{intro}</div>}
      </div>
      {action.notes.map(n => <div key={n} className="vt-note">{tidy(n)}</div>)}
      {blocked && (
        <div style={{ fontWeight: 600 }}>
          Not available now. {blocked}
          {action.orders.length > 0 && ' The list below only shows what it would do today.'}
        </div>
      )}

      {action.orders.length > 0 && (
        <>
          <Table
            head={['Action', 'Stock', 'Shares', 'Price', 'Amount', 'Why']}
            numeric={[2, 3, 4]}
            limit={50}
            keys={action.orders.map(o => o.side + o.symbol)}
            rows={action.orders.map(o => [
              <SideTag side={o.side} />,
              <><span style={{ fontWeight: 600 }}>{o.symbol}</span><CautionNote caution={cautions[o.symbol]} /></>,
              o.qty,
              price(o.price),
              inr(o.value),
              <Wrap>{tidy(o.why)}</Wrap>,
            ])}
          />
          <div className="vt-muted vt-small">
            {plan.prices.source === 'live' ? 'Live prices.' : 'Last close prices.'} Costs about {inr(action.estimatedCosts)}. Cash left after: {inr(action.cashAfter)}.
          </div>
        </>
      )}

      {action.canExecute && (
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="vt-btn-primary" onClick={onRun} disabled={busy}>{busy ? 'Saving…' : button}</button>
          <span className="vt-muted vt-small">Practice only. No real orders are placed.</span>
        </div>
      )}
    </section>
  )
}

/** The user's real Zerodha shares, read only, placed against the lists. */
function BrokerHoldingsCard({ plan, live }: { plan: MonthlyPlan; live: LiveView | null }) {
  const [wide, setWide] = useState(false)
  const cautions = live?.cautions ?? {}
  const rows = live?.brokerHoldings
  const value = rows?.reduce((sum, h) => sum + h.value, 0) ?? 0
  const cost = rows?.reduce((sum, h) => sum + h.cost, 0) ?? 0
  const mine = plan.book.mode ?? plan.mode
  const styles = wide ? [mine, ...MODE_IDS.filter(m => m !== mine)] : [mine]
  const sorted = rows?.slice().sort((a, b) => b.value - a.value) ?? []

  return (
    <section className="vt-card vt-stack">
      <div>
        <h3 className="vt-h3">My Zerodha shares</h3>
        <div className="vt-muted" style={{ fontSize: 14 }}>This only reads your account. It never places orders.</div>
      </div>
      {!plan.brokerConnected ? (
        <div className="vt-muted">Connect Zerodha to see your real shares here. <a href={KITE_LOGIN}>Connect Zerodha</a></div>
      ) : !live ? (
        <div className="loading">Loading your shares…</div>
      ) : !rows ? (
        <div className="vt-muted">Zerodha did not send your shares. Try connecting again.</div>
      ) : rows.length === 0 ? (
        <div className="vt-muted">Your Zerodha account has no shares.</div>
      ) : (
        <>
          <div style={statGrid}>
            <Stat label="Worth now" value={inr(value)} />
            <Stat label="Profit or loss" value={signedInr(value - cost)} tone={toneOf(value - cost)} note={cost > 0 ? pct((value / cost - 1) * 100) : undefined} />
          </div>
          <div className="vt-chips">
            <button className="vt-chip" aria-pressed={wide} onClick={() => setWide(w => !w)}>More columns</button>
          </div>
          <Table
            head={['Stock', 'Shares', 'Bought at', 'Now', 'Profit or loss', ...styles.map(m => `On ${MODES[m].label} list?`), ...(wide ? ['Today'] : [])]}
            numeric={[1, 2, 3, 4]}
            limit={40}
            keys={sorted.map(h => h.exchange + h.symbol)}
            rows={sorted.map(h => [
              <><span style={{ fontWeight: 600 }}>{h.symbol}</span><CautionNote caution={cautions[h.symbol]} /></>,
              h.quantity,
              price(h.averagePrice),
              price(h.lastPrice),
              <span className={toneOf(h.pnl)}>{signedInr(h.pnl)} ({pct(h.pnlPct)})</span>,
              ...styles.map(m => {
                const rank = plan.modeRanks[h.symbol]?.[m]
                const pick = plan.modePicks[m].includes(h.symbol)
                return pick ? <span className="vt-up" style={{ fontWeight: 600 }}>Yes</span> : <span className="vt-muted">{rank ? `No (number ${rank})` : 'No'}</span>
              }),
              ...(wide ? [<Move pct={h.dayChangePct} digits={2} />] : []),
            ])}
          />
          <div className="vt-muted vt-small">The list was chosen on prices from {shortDay(plan.asOf)}.</div>
        </>
      )}
    </section>
  )
}

const INDEX_NAMES: Record<string, string> = {
  'IDX:NIFTY 500': 'NIFTY 500',
  'IDX:NIFTY500 EW': 'NIFTY 500, equal amounts',
}
const dayOf = (d: number) => `${String(d).slice(0, 4)}-${String(d).slice(4, 6)}-${String(d).slice(6, 8)}`

/**
 * How the style's own list has done since the app started saving it. Each
 * month's list is frozen at the month end and scored the same way as the past results.
 */
function LiveRecordCard({ record, mode }: { record: TrackRecord | null; mode: Mode }) {
  const live = record?.modes[mode]
  const label = MODES[mode].label
  if (!record || !live) {
    return (
      <section className="vt-card vt-stack" style={{ gap: 6 }}>
        <h3 className="vt-h3">The {label} list since we started keeping score</h3>
        <div className="vt-muted">Nothing saved yet. The app saves each month&apos;s list, then keeps score.</div>
      </section>
    )
  }

  const scored = live.picks.filter(p => p.benchmarkPct != null)
  const ahead = scored.filter(p => p.returnPct > p.benchmarkPct!).length
  const late = live.recorded.filter(r => (Date.parse(r.recordedAt) - Date.parse(r.signalDate)) / 86400000 > 5)
  const drop = live.afterTax.maxDrawdownPct
  const filterGain = live.withTrendFilterAfterTax.returnPct

  return (
    <section className="vt-card vt-stack">
      <div>
        <h3 className="vt-h3">The {label} list since {shortDay(dayOf(live.started))}</h3>
        <div className="vt-muted" style={{ fontSize: 14 }}>
          {live.signals} {live.signals === 1 ? 'month' : 'months'} so far. Too short to judge: it needs a year or more.
        </div>
      </div>
      <div style={statGrid}>
        <Stat label="This list" value={live.afterTax.returnPct == null ? 'n/a' : pct(live.afterTax.returnPct, 2)} tone={toneOf(live.afterTax.returnPct)} note="after costs" />
        <Stat label="Biggest drop" value={drop == null ? 'n/a' : `${(Math.abs(drop) < 0.05 ? 0 : drop).toFixed(1)}%`} />
        {record.benchmarks.slice(0, 2).map(b => (
          <Stat key={b} label={INDEX_NAMES[b] ?? b} value={live.benchmarks[b] == null ? 'n/a' : pct(live.benchmarks[b]!, 2)} tone={toneOf(live.benchmarks[b])} />
        ))}
      </div>
      <More summary={`Every stock picked (${live.picks.length})`}>
        {scored.length > 0 && <p style={{ marginBottom: 8 }}>{ahead} of {scored.length} are ahead of the NIFTY 500 so far.</p>}
        <Table
          head={['Stock', 'Picked', 'Bought at', 'Now or sold at', 'Gain', 'NIFTY 500', 'Status']}
          numeric={[2, 3]}
          keys={live.picks.map(p => `${p.symbol}-${p.signalDate}`)}
          rows={live.picks.map(p => [
            <span style={{ fontWeight: 600 }}>{p.symbol}</span>,
            dayOf(p.signalDate),
            p.entryPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 }),
            p.lastPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 }),
            <Move pct={p.returnPct} />,
            p.benchmarkPct == null ? '' : pct(p.benchmarkPct),
            p.exitDate ? `Sold ${dayOf(p.exitDate)}` : 'Held',
          ])}
        />
      </More>
      <More summary="How we keep score">
        Each list is saved at the month end and never changed. Stocks are bought the next trading day, with costs.
        Tax and dividends are not counted yet.
        {filterGain != null && ` With the cash rule the gain is ${pct(filterGain, 2)}.`}
        {late.length > 0 && ` The list for ${late.map(r => r.signalDate).join(', ')} was saved late, on ${late[0].recordedAt}.`}
      </More>
    </section>
  )
}

function PerformanceCard({ perf }: { perf: Performance | null }) {
  const book = perf?.book
  const first = book?.points[0]
  const last = book?.points[book.points.length - 1]
  if (!perf || !book || !first || !last) {
    return (
      <section className="vt-card vt-stack" style={{ gap: 6 }}>
        <h3 className="vt-h3">Your practice account against NIFTY 500</h3>
        <div className="vt-muted">This starts with your first practice trades.</div>
      </section>
    )
  }

  const bench = perf.benchmark
  const benchStart = bench.find(x => x.date >= first.date)
  const benchEnd = bench[bench.length - 1]
  const benchRet = benchStart && benchEnd && benchEnd.date > benchStart.date
    ? ((benchEnd.value - benchStart.value) / benchStart.value) * 100 : null
  const mine = ((last.value - book.startingCapital) / book.startingCapital) * 100
  return (
    <section className="vt-card vt-stack">
      <div>
        <h3 className="vt-h3">Your practice account against NIFTY 500</h3>
        <div className="vt-muted" style={{ fontSize: 14 }}>{MODES[book.mode]?.label ?? book.mode} list, since {shortDay(first.date)}.</div>
      </div>
      <div style={statGrid}>
        <Stat label="Worth now" value={inr(last.value)} />
        <Stat label="Your gain" value={pct(mine, 2)} tone={toneOf(mine)} />
        <Stat label="NIFTY 500, same days" value={benchRet === null ? 'Too early' : pct(benchRet, 2)} tone={toneOf(benchRet)} />
      </div>
      <div className="vt-muted vt-small">Judge it over a year or more, not weeks. Every style had losing years.</div>
    </section>
  )
}
