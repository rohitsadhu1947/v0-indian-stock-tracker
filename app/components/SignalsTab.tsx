'use client'

/**
 * Buy and sell list: the steps to do next, then each way of picking trades,
 * one at a time, with its open and finished trades. The app places no orders.
 */

import React, { useCallback, useEffect, useState } from 'react'
import { isWeak } from '@/lib/positional/core'
import type { PositionalRow, PositionalView } from '@/lib/positional/service'
import type { SplitRow, SplitView } from '@/lib/positional/split-service'
import type { DividendRow, DividendView } from '@/lib/positional/dividend-service'
import type { ListingRow, ListingView } from '@/lib/positional/listing-service'
import type { Caution } from '@/lib/positional/caution'
import CautionNote from './CautionNote'
import type { DayTradeView, MonthlyView } from '@/lib/signals/service'
import { sharesFor, type DayTradeSignal, type DayTradeState } from '@/lib/signals/core'
import { DEFAULT_CAPITAL, LOSS_LIMIT_PCT, nextActions, RESULTS_SLOTS } from '@/lib/signals/actions'
import { dividendGuide, listingGuide, splitGuide, type PriceGuide } from '@/lib/signals/price-guide'
import { RESULTS_PLAN, signalPrices, signalState, strengthWords } from '@/lib/signals/signal-plan'
import { actionDay, todayActions } from '@/lib/today/core'
import { monthlyWhat, plainStep, plainText } from '@/lib/today/plain'
import { useUIStore } from '@/lib/stores/ui-store'
import { More, Move, RuleTag, SideTag, Stat, StepRow, Table, dayWithYear as day, rupees, shortDay, signedPct } from './vt'

const AMOUNT_KEY = 'signals.dayTradeAmount'
const POSITION_KEY = 'signals.positionAmount'
const CAPITAL_KEY = 'signals.capital'
const RULE_KEY = 'signals.rule'
/** The Done tick for the monthly update, shared with the dashboard. */
const PLAN_KEY = 'monthly-plan'

const RULES = [
  { id: 'results', label: 'After good results' },
  { id: 'dividends', label: 'Before a dividend' },
  { id: 'splits', label: 'Before a share split' },
  { id: 'listings', label: 'New listings' },
  { id: 'day', label: 'Day trades' },
  { id: 'plan', label: 'Monthly list' },
] as const
type RuleId = (typeof RULES)[number]['id']

const STATE: Record<DayTradeState, { text: string; cls: string }> = {
  waiting: { text: 'Sell at 9:20 am', cls: 'vt-tag vt-tag-paper' },
  open: { text: 'Open', cls: 'vt-tag vt-tag-live' },
  stopped: { text: 'Rose 3%: trade over', cls: 'vt-tag vt-tag-sell' },
  closed: { text: 'Closed at 3:15 pm', cls: 'vt-tag vt-tag-off' },
  missed: { text: 'No prices that day', cls: 'vt-tag vt-tag-off' },
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 12, padding: '6px 0', borderBottom: '1px solid var(--vt-line-soft)', fontSize: 14 }}>
      <div className="vt-muted" style={{ width: 76, flexShrink: 0 }}>{label}</div>
      <div className="vt-soft">{children}</div>
    </div>
  )
}

/**
 * One signal a reader can act on: what to buy and when, the price to sell at, the price to
 * get out at, the last day, and one short reason. The counts are from the tested rule.
 */
function SignalCard({ symbol, amount, price, buyOn, lastDay, why, caution }: {
  symbol: string; amount: number; price: number | null; buyOn: string; lastDay: string | null; why: React.ReactNode; caution?: Caution
}) {
  const shares = sharesFor(amount, price)
  const plan = signalPrices(price)
  return (
    <article className="vt-card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
        <SideTag side="BUY" />
        <RuleTag paper={false} />
        <span className="vt-h3">{symbol}</span>
      </div>
      <Line label="Buy"><b>{buyOn}, after 3 pm</b>, at about <b>{rupees(price)}</b>{shares > 0 && <>. {shares.toLocaleString('en-IN')} shares, about {rupees(amount, 0)}</>}</Line>
      <Line label="Sell at"><b className="vt-up">{rupees(plan?.target)}</b> (+{RESULTS_PLAN.targetPct}%). {RESULTS_PLAN.reachedOf100} of 100 past trades got here</Line>
      <Line label="Get out at"><b className="vt-down">{rupees(plan?.stop)}</b> (−{RESULTS_PLAN.stopPct}%). {RESULTS_PLAN.fellOf100} of 100 ended here</Line>
      <Line label="Or sell on">{lastDay ? <><b>{shortDay(lastDay)}</b>, if neither price comes first</> : 'After about 3 months, if neither price comes first'}</Line>
      <Line label="Why">{why}<CautionNote caution={caution} /></Line>
      <div className="vt-muted vt-small" style={{ marginTop: 8 }}>Work out both prices again from the price you really pay.</div>
    </article>
  )
}

/**
 * A practice signal with a fixed sell day. These rules were not tested with a sell price or a
 * get-out price, so the card gives the day to sell and where past trades ended, and says so.
 */
function PracticeCard({ symbol, amount, price, buyOn, sellOn, guide, why }: {
  symbol: string; amount: number; price: number | null; buyOn: string; sellOn: string; guide: PriceGuide | null; why: React.ReactNode
}) {
  const shares = sharesFor(amount, price)
  const pct = (to: number) => (price ? signedPct((to / price - 1) * 100) : '')
  return (
    <article className="vt-card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
        <SideTag side="BUY" />
        <RuleTag paper />
        <span className="vt-h3">{symbol}</span>
      </div>
      <Line label="Buy"><b>{buyOn}, after 3 pm</b>, at about <b>{rupees(price)}</b>{shares > 0 && <>. {shares.toLocaleString('en-IN')} shares, about {rupees(amount, 0)}</>}</Line>
      <Line label="Sell on"><b>{sellOn}</b>, after 3 pm, at whatever the price is</Line>
      {guide && <Line label="Usual price then"><b>{rupees(guide.typical)}</b> ({pct(guide.typical)}). {Math.round(guide.wonPct)} of 100 past trades made money</Line>}
      {guide && <Line label="Range">Half of past trades ended between {rupees(guide.bad)} and {rupees(guide.good)}</Line>}
      <Line label="Get out at">No tested price. The trade is short, so the sell day is the way out</Line>
      <Line label="Why">{why}</Line>
    </article>
  )
}

/** The signals the app follows on its own, folded away and named so they do not read as the reader's trades. */
function Followed({ count, tally, children }: { count: number; tally: { trades: number; wins: number; avgNetPct: number }; children: React.ReactNode }) {
  return (
    <More summary={`Earlier signals the app is following (${count})`}>
      <div className="vt-stack" style={{ gap: 10 }}>
        <div>These are not your trades. The app follows each signal it gave to see how it does.</div>
        <Tally open={count} tally={tally} />
        {children}
      </div>
    </More>
  )
}

function DayTradeCard({ s, amount, today }: { s: DayTradeSignal; amount: number; today: string }) {
  const planPrice = s.entryPrice ?? s.referencePrice
  const shares = sharesFor(amount, planPrice)
  const pnl = s.movePct != null && s.entryPrice ? (s.movePct / 100) * s.entryPrice * shares : null
  return (
    <article className="vt-card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
        <SideTag side="SHORT" />
        <span className="vt-h3">{s.symbol}</span>
        <span className={STATE[s.state].cls}>{STATE[s.state].text}</span>
      </div>
      <div className="vt-muted vt-small" style={{ marginBottom: 6 }}>{s.tradeDate === today ? 'Today' : day(s.tradeDate)}. {plainText(s.reason)}.</div>
      <Line label="How many">{shares > 0 ? <><b>{shares.toLocaleString('en-IN')}</b> shares, about {rupees(amount, 0)}</> : 'Set an amount first'}</Line>
      <Line label="Sell">
        {s.entryPrice ? <>Sold at <b>{rupees(s.entryPrice)}</b> at 9:20 am</> : <>At <b>9:20 am</b>. Last price {rupees(s.referencePrice)}</>}
      </Line>
      <Line label="Buy back"><b>At 3:15 pm</b> the same day, at whatever the price is</Line>
      <Line label="Get out at"><b className="vt-down">{rupees(s.stopPrice)}</b>. Buy back at once if it rises this far (3% above your sell price)</Line>
      {s.state !== 'waiting' && s.state !== 'missed' && (
        <Line label={s.state === 'open' ? 'Now' : 'Result'}>
          {rupees(s.lastPrice)} <Move pct={s.movePct} digits={2} />
          {pnl != null && <span className="vt-mono"> ({pnl >= 0 ? '+' : '−'}{rupees(Math.abs(pnl), 0)})</span>}
          <span className="vt-muted"> before costs of about 0.3%</span>
        </Line>
      )}
    </article>
  )
}

/** The top of one way of picking trades: the idea in a sentence, then three small boxes. */
function RuleHead({ paper, title, sure, idea, boxes, asOf }: {
  paper: boolean; title: string; sure: string; idea: string; boxes: Array<[string, string]>; asOf?: string | null
}) {
  return (
    <div className="vt-stack" style={{ gap: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <RuleTag paper={paper} />
        <h2 className="vt-h3">{title}</h2>
        <span className="vt-muted vt-small" style={{ marginLeft: 'auto' }}>How sure we are: {sure}</span>
      </div>
      <div className="vt-soft">{idea}{paper ? ' Practice only. No real money yet.' : ''}</div>
      <div className="vt-grid-3">
        {boxes.map(([label, text]) => <Stat key={label} label={label} value={<span style={{ fontFamily: 'var(--vt-sans)', fontSize: 14 }}>{text}</span>} />)}
      </div>
      {asOf && <div className="vt-muted vt-small">Worked out on {day(asOf)}.</div>}
    </div>
  )
}

/** How the trades have gone so far, as four figures. */
function Tally({ open, tally }: { open: number; tally: { trades: number; wins: number; avgNetPct: number } }) {
  return (
    <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
      <Stat label="Being followed" value={open} />
      <Stat label="Ended" value={tally.trades} />
      <Stat label="Made money" value={tally.trades ? `${tally.wins} of ${tally.trades}` : 'n/a'} />
      <Stat label="Average gain" value={tally.trades ? signedPct(tally.avgNetPct) : 'n/a'} tone={tally.trades ? (tally.avgNetPct >= 0 ? 'vt-up' : 'vt-down') : undefined} />
    </div>
  )
}

const Sub = ({ children }: { children: React.ReactNode }) => <h3 className="vt-sub">{children}</h3>
const Empty = ({ children }: { children: React.ReactNode }) => <div className="vt-muted" style={{ fontSize: 14 }}>{children}</div>
const sellTag = (text: string) => <span className="vt-tag vt-tag-sell">{text}</span>
const OPEN_HEAD = ['Stock', 'Signal on', 'Price then', 'Now', 'Change', 'Sell on']

interface ClosedRow { symbol: string; signalDate: string; entryDate: string | null; entryPrice: number | null; exitDate: string | null; exitPrice: number | null; netPct: number | null }
function ClosedTrades({ rows }: { rows: ClosedRow[] }) {
  if (!rows.length) return null
  return (
    <More summary={`Signals that have ended (${rows.length})`}>
      <Table
        head={['Stock', 'Signal on', 'Price then', 'Ended on', 'Price at the end', 'Change']} numeric={[2, 4]} keys={rows.map(r => r.symbol + r.signalDate)}
        rows={rows.map(r => [<b key="s" style={{ color: 'var(--vt-text)' }}>{r.symbol}</b>, r.entryDate && day(r.entryDate), rupees(r.entryPrice), r.exitDate && day(r.exitDate), rupees(r.exitPrice), <Move key="m" pct={r.netPct} />])}
      />
    </More>
  )
}

export default function SignalsTab() {
  const setActiveTab = useUIStore(s => s.setActiveTab)
  const [dayView, setDayView] = useState<DayTradeView | null>(null)
  const [monthly, setMonthly] = useState<MonthlyView | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [amount, setAmount] = useState(50000)
  const [positional, setPositional] = useState<PositionalView | null | undefined>(undefined)
  const [splits, setSplits] = useState<SplitView | null | undefined>(undefined)
  const [dividends, setDividends] = useState<DividendView | null | undefined>(undefined)
  const [listings, setListings] = useState<ListingView | null | undefined>(undefined)
  const [cautions, setCautions] = useState<Record<string, Caution>>({})
  const [positionAmount, setPositionAmount] = useState(DEFAULT_CAPITAL / RESULTS_SLOTS)
  const [capital, setCapital] = useState(DEFAULT_CAPITAL)
  const [rule, setRule] = useState<RuleId>('results')
  const [done, setDone] = useState<string[]>([])
  const [showPractice, setShowPractice] = useState(false)
  const [showDown, setShowDown] = useState(false)

  useEffect(() => {
    try { const saved = Number(localStorage.getItem(AMOUNT_KEY)); if (saved >= 1000) setAmount(saved) } catch { /* no storage */ }
    try { const saved = Number(localStorage.getItem(POSITION_KEY)); if (saved >= 1000) setPositionAmount(saved) } catch { /* no storage */ }
    try { const saved = Number(localStorage.getItem(CAPITAL_KEY)); if (saved >= 20000) setCapital(saved) } catch { /* no storage */ }
    try { const saved = localStorage.getItem(RULE_KEY); if (RULES.some(r => r.id === saved)) setRule(saved as RuleId) } catch { /* no storage */ }
  }, [])
  const changeAmount = (value: number) => {
    setAmount(value)
    try { localStorage.setItem(AMOUNT_KEY, String(value)) } catch { /* no storage */ }
  }
  const changePositionAmount = (value: number) => {
    setPositionAmount(value)
    try { localStorage.setItem(POSITION_KEY, String(value)) } catch { /* no storage */ }
  }
  // The capital for results buys sets the amount per stock: one twentieth each, as the tested book holds 20
  const changeCapital = (value: number) => {
    setCapital(value)
    try { localStorage.setItem(CAPITAL_KEY, String(value)) } catch { /* no storage */ }
    if (value >= 20000) changePositionAmount(Math.round(value / RESULTS_SLOTS))
  }
  const chooseRule = (id: RuleId) => {
    setRule(id)
    try { localStorage.setItem(RULE_KEY, id) } catch { /* no storage */ }
  }

  const load = useCallback(async (part?: 'day') => {
    try {
      const res = await fetch(`/api/signals${part ? '?part=day' : ''}`)
      if (res.status === 401) { window.location.href = '/login'; return }
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Could not load the list. Please try again.')
      setDayView(json.day)
      if (!part) { setMonthly(json.monthly); setPositional(json.positional); setSplits(json.splits); setDividends(json.dividends); setListings(json.listings); setCautions(json.cautions ?? {}) }
      setError(null)
    } catch (e: any) { setError(e.message) }
  }, [])

  useEffect(() => { load() }, [load])
  // While a day trade is waiting or open on the trade date, refresh its prices every 30 seconds
  const now = new Date(Date.now() + 5.5 * 3600 * 1000)
  const today = now.toISOString().slice(0, 10)
  const active = (dayView?.signals ?? []).some(s => s.tradeDate === today && (s.state === 'open' || s.state === 'waiting'))
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => load('day'), 30000)
    return () => clearInterval(timer)
  }, [active, load])

  // Done ticks live under the same key as the dashboard's, so a tick on one page shows on the other
  const doneKey = `today.done.${today}`
  useEffect(() => {
    try { setDone(JSON.parse(localStorage.getItem(doneKey) ?? '[]')) } catch { /* no storage */ }
  }, [doneKey])
  const mark = (key: string, on: boolean) => {
    const next = on ? [...new Set([...done, key])] : done.filter(k => k !== key)
    setDone(next)
    try { localStorage.setItem(doneKey, JSON.stringify(next)) } catch { /* no storage */ }
  }

  const buys = monthly?.orders.filter(o => o.side === 'BUY') ?? [], sells = monthly?.orders.filter(o => o.side === 'SELL') ?? []
  const actions = dayView ? nextActions({ today, dayTrades: dayView.signals, positional, splits, dividends, listings, monthly, perStock: positionAmount, perDayTrade: amount }) : []
  const when = actionDay(today, now.getUTCHours() * 60 + now.getUTCMinutes())
  const dayWord = when.isToday ? 'Today' : shortDay(when.date)
  // The monthly update is one row here; its orders are a list on their own page
  const todo = todayActions(actions, monthly)
  const steps = todo.items.map(a => plainStep(a, dayWord))
  const real = steps.filter(s => s.realMoney), practice = steps.filter(s => !s.realMoney)
  const total = real.length + (todo.plan ? 1 : 0)
  const loadingRest = positional === undefined || monthly === undefined
  const toPast = () => setActiveTab('evidence')
  const pastLink = <button className="vt-link-btn vt-small" onClick={toPast}>See all the checks</button>
  const priceNote = (prices: string) => (prices === 'live' ? 'Prices are live.' : 'Prices are from the last close.')
  const counts: Record<RuleId, number | null> = {
    results: positional ? positional.fresh.length + positional.open.length : null,
    dividends: dividends ? dividends.fresh.length + dividends.open.length : null,
    splits: splits ? splits.fresh.length + splits.open.length : null,
    listings: listings ? listings.fresh.length + listings.open.length : null,
    day: dayView ? dayView.signals.length : null,
    plan: monthly ? monthly.orders.length : null,
  }

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Buy and sell list</h1>
        <div className="vt-muted">This app never places orders, so you place these yourself in Kite.</div>
      </section>

      {error && <div className="error">{error}</div>}
      {!dayView && !error && <div className="loading">Loading your list…</div>}

      {dayView && (
        <section className="vt-stack" aria-labelledby="signals-next">
          <h2 id="signals-next" className="vt-eyebrow">To do</h2>
          {todo.plan && (
            <div className="vt-step" data-done={done.includes(PLAN_KEY)}>
              <div className="vt-step-n">1</div>
              <div>
                <span className="vt-tag vt-tag-live">ONCE A MONTH</span>
                <div className="vt-step-name">Monthly update</div>
              </div>
              <div><div className="vt-step-label">What</div><div>{monthlyWhat(todo.plan.sells, todo.plan.buys)}</div></div>
              <div><div className="vt-step-label">When</div><div>{dayWord}, any time</div></div>
              <label className="vt-done"><input type="checkbox" checked={done.includes(PLAN_KEY)} onChange={e => mark(PLAN_KEY, e.target.checked)} /> Done</label>
              <div className="vt-step-extra">{todo.plan.sells > 0 && todo.plan.buys > 0 ? 'Sell first, then buy. ' : ''}<button className="vt-link-btn" style={{ fontSize: 14 }} onClick={() => setActiveTab('plan')}>See the list</button></div>
            </div>
          )}
          {real.map((s, i) => (
            <div key={s.key} className="vt-stack" style={{ gap: 4 }}>
              <StepRow n={i + 1 + (todo.plan ? 1 : 0)} step={s} done={done.includes(s.key)} onDone={on => mark(s.key, on)} />
              {cautions[s.symbol] && <div style={{ fontSize: 15, paddingLeft: 4 }}><CautionNote caution={cautions[s.symbol]} /></div>}
            </div>
          ))}
          {total === 0 && (
            loadingRest
              ? <div className="loading">Loading the rest…</div>
              : <div className="vt-card vt-soft">Nothing to buy or sell {when.isToday ? 'today' : `on ${dayWord}`}. New steps come each evening after 8:30 pm.</div>
          )}

          {(practice.length > 0 || todo.optional.length > 0) && (
            <div className="vt-card vt-line-list">
              {practice.length > 0 && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{practice.length} practice {practice.length === 1 ? 'trade' : 'trades'}</div>
                      <div className="vt-muted vt-small">We are still trying these out. No real money yet.</div>
                    </div>
                    <button className="vt-btn" onClick={() => setShowPractice(v => !v)}>{showPractice ? 'Hide' : 'Show'}</button>
                  </div>
                  {showPractice && (
                    <div className="vt-stack" style={{ gap: 6, marginTop: 10, fontSize: 14 }}>
                      {practice.map(s => <div key={s.key}><b>{s.verb} {s.symbol}</b> <span className="vt-muted">· {s.howMany} · {s.when}{s.then ? ` · ${s.then}` : ''}</span></div>)}
                    </div>
                  )}
                </div>
              )}
              {todo.optional.length > 0 && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{todo.optional.length} {todo.optional.length === 1 ? 'stock is' : 'stocks are'} down more than {LOSS_LIMIT_PCT}%</div>
                      <div className="vt-muted vt-small">You do not have to sell. Selling now only limits the loss.</div>
                    </div>
                    <button className="vt-btn" onClick={() => setShowDown(v => !v)}>{showDown ? 'Hide' : 'Show'}</button>
                  </div>
                  {showDown && (
                    <div className="vt-stack" style={{ gap: 6, marginTop: 10, fontSize: 14 }}>
                      {todo.optional.map(a => <div key={a.key}><b>{a.symbol}</b> <span className="vt-muted">· {plainStep(a, dayWord).why} · now {rupees(a.price)}</span></div>)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <More summary="Change amounts">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <label className="vt-field">Money for each stock (₹)
                <input type="number" min={1000} step={5000} value={positionAmount} onChange={e => changePositionAmount(Number(e.target.value))} />
              </label>
              <label className="vt-field">Total money for results buys (₹)
                <input type="number" min={20000} step={50000} value={capital} onChange={e => changeCapital(Number(e.target.value))} />
              </label>
              <label className="vt-field">Money for each day trade (₹)
                <input type="number" min={1000} step={5000} value={amount} onChange={e => changeAmount(Number(e.target.value))} />
              </label>
            </div>
            <div style={{ marginTop: 8 }}>Changing the total splits it across {RESULTS_SLOTS} stocks.</div>
          </More>
        </section>
      )}

      {dayView && (
        <section className="vt-stack" aria-labelledby="signals-rules">
          <h2 id="signals-rules" className="vt-eyebrow">Ways we pick trades</h2>
          <div className="vt-chips" role="group" aria-label="Choose one">
            {RULES.map(r => (
              <button key={r.id} className="vt-chip" aria-pressed={rule === r.id} onClick={() => chooseRule(r.id)}>
                {r.label}{counts[r.id] != null && <span className="vt-count">{counts[r.id]}</span>}
              </button>
            ))}
          </div>

          {rule === 'results' && (positional ? (
            <div className="vt-card vt-stack" style={{ gap: 18 }}>
              <RuleHead
                paper={false} title="After good results" sure="fairly sure" asOf={positional.asOf}
                idea="Buy a stock that jumps 8% or more on heavy trading after good results."
                boxes={[['Buy', 'The next trading day, after 3 pm'], ['Sell at', `${RESULTS_PLAN.targetPct}% up, or after about 3 months`], ['Get out at', `${RESULTS_PLAN.stopPct}% down`]]}
              />

              <Sub>New signals ({positional.fresh.length})</Sub>
              {positional.fresh.length === 0
                ? <Empty>No new signal today. They come a few a week, in the weeks when companies report results.</Empty>
                : (
                  <div className="vt-cards">
                    {positional.fresh.map((r: PositionalRow) => {
                      const price = r.lastPrice ?? r.signalClose
                      const strength = strengthWords(r.strengthRank)
                      return (
                        <SignalCard key={r.symbol + r.signalDate} symbol={r.symbol} amount={positionAmount} price={price} caution={cautions[r.symbol]}
                          buyOn={dayWord} lastDay={r.exitAbout}
                          why={<>
                            It rose {r.jumpPct}% after its results{r.resultsDate ? ` on ${shortDay(r.resultsDate)}` : ''}, on {r.turnoverRatio} times its normal trading.
                            {strength && ` ${strength}.`} In our 15-year check, stocks that did this kept rising for about 3 months.
                          </>} />
                      )
                    })}
                  </div>
                )}
              {positional.skippedWeak.length > 0 && (
                <Empty>No signal for {positional.skippedWeak.map(r => r.symbol).join(', ')}. They jumped on results but have been weak for 12 months.</Empty>
              )}

              <More summary={`Earlier signals the app is following (${positional.open.length})`}>
                <div className="vt-stack" style={{ gap: 10 }}>
                  <div>These are not your trades. The app gave these signals in the last 3 months and follows each one to see how it does.</div>
                  {positional.open.length === 0 ? <Empty>None right now.</Empty> : (
                    <Table
                      head={['Stock', 'Signal on', 'Price then', 'Now', 'Change', 'Sell at', 'Get out at', 'Where it is']} numeric={[2, 3, 5, 6]} keys={positional.open.map(r => r.symbol + r.signalDate)}
                      rows={positional.open.map(r => {
                        const plan = signalPrices(r.entryPrice)
                        const state = signalState(r.entryPrice, r.lastPrice)
                        return [
                          <span key="s"><b>{r.symbol}</b>{isWeak(r.strengthRank) && <> <span className="vt-tag vt-tag-paper">Weak</span></>}<CautionNote caution={cautions[r.symbol]} /></span>,
                          r.entryDate && day(r.entryDate), rupees(r.entryPrice), rupees(r.lastPrice), <Move key="m" pct={r.movePct} />,
                          rupees(plan?.target), rupees(plan?.stop),
                          state === 'at sell price' ? <span key="w" className="vt-tag vt-tag-buy">At its sell price</span>
                            : state === 'at get-out price' ? sellTag('At its get-out price')
                              : r.sessionsHeld != null && r.sessionsHeld >= positional.holdSessions - 1 ? sellTag('Last day is next')
                                : r.exitAbout ? `Open until ${shortDay(r.exitAbout)}` : '',
                        ]
                      })}
                    />
                  )}
                  <div>"Where it is" looks at the latest price only. A stock that touched a price earlier and came back still shows as open.</div>
                </div>
              </More>
              <ClosedTrades rows={positional.closed} />
              <More summary="How it did in the past">
                We checked this on 15 years of prices, {RESULTS_PLAN.trades.toLocaleString('en-IN')} trades.
                Of every 100, {RESULTS_PLAN.reachedOf100} reached the sell price, {RESULTS_PLAN.fellOf100} fell to the get-out price and {RESULTS_PLAN.timedOutOf100} were sold on the last day.
                It made {RESULTS_PLAN.yearlyPct}% a year, with a biggest drop of {RESULTS_PLAN.biggestDropPct}%.
                Holding every trade for the full 3 months, with no sell or get-out price, made {RESULTS_PLAN.heldYearlyPct}% a year, but with a biggest drop of {RESULTS_PLAN.heldBiggestDropPct}%.
                The sell price is where most past trades got to. It is not a promise.
                {positional.open.some(r => isWeak(r.strengthRank)) && ' Stocks marked Weak got their signal before a newer check. They would not get one now.'}
                {' '}{priceNote(positional.prices)} {pastLink}
              </More>
            </div>
          ) : <div className={positional === undefined ? 'loading' : 'error'}>{positional === undefined ? 'Loading…' : 'This could not be loaded. Please try again.'}</div>)}

          {rule === 'dividends' && (dividends ? (
            <div className="vt-card vt-stack" style={{ gap: 18 }}>
              <RuleHead
                paper title="Before a dividend" sure="not sure" asOf={dividends.asOf}
                idea="Buy when a big dividend is announced and sell just before the date."
                boxes={[['Buy', 'The next trading day, after 3 pm'], ['Sell on', 'The trading day before the date, after 3 pm'], ['Get out at', 'No tested price']]}
              />
              <Sub>New signals ({dividends.fresh.length})</Sub>
              {dividends.fresh.length === 0 ? <Empty>No big dividend announced right now.</Empty> : (
                <>
                  <div className="vt-cards">
                    {dividends.fresh.map((r: DividendRow) => {
                      const price = r.lastPrice ?? r.signalClose
                      return (
                        <PracticeCard key={r.symbol + r.signalDate} symbol={r.symbol} amount={positionAmount} price={price}
                          buyOn={dayWord} sellOn={shortDay(r.sellOn)} guide={dividendGuide(price)}
                          why={<>It pays a dividend of {rupees(r.amount)} a share on {shortDay(r.exDate)}, which is {r.yieldPct}% of the price. Shares often rise in the days before a big dividend. Sell before the date, because the price drops by about the dividend on it.</>} />
                      )
                    })}
                  </div>
                </>
              )}
              <Followed count={dividends.open.length} tally={dividends.tally}>
              {dividends.open.length === 0 ? <Empty>None right now.</Empty> : (
                <Table
                  head={OPEN_HEAD} numeric={[2, 3]} keys={dividends.open.map(r => r.symbol + r.signalDate)}
                  rows={dividends.open.map(r => [
                    <b key="s">{r.symbol}</b>, r.entryDate && day(r.entryDate), rupees(r.entryPrice), rupees(r.lastPrice), <Move key="m" pct={r.movePct} />,
                    r.sellOn <= today ? sellTag('Sell today, after 3 pm') : day(r.sellOn),
                  ])}
                />
              )}
              </Followed>
              <ClosedTrades rows={dividends.closed} />
              <More summary="How it did in the past">
                Over 15 years this beat the market by 2% to 3.3% a trade.
                It is weak now. Dividends are announced later than before, and since 2023 the gain is about 0.5%.
                Practice only. No real money yet. {pastLink}
              </More>
            </div>
          ) : <div className={dividends === undefined ? 'loading' : 'error'}>{dividends === undefined ? 'Loading…' : 'This could not be loaded. Please try again.'}</div>)}

          {rule === 'splits' && (splits ? (
            <div className="vt-card vt-stack" style={{ gap: 18 }}>
              <RuleHead
                paper title="Before a share split" sure="not sure yet" asOf={splits.asOf}
                idea="Buy when a share split date is announced and sell just before it."
                boxes={[['Buy', 'The next trading day, after 3 pm'], ['Sell on', 'The trading day before the split, after 3 pm'], ['Get out at', 'No tested price']]}
              />
              <Sub>New signals ({splits.fresh.length})</Sub>
              {splits.fresh.length === 0 ? <Empty>No new share split announced. They come once or twice a month.</Empty> : (
                <>
                  <div className="vt-cards">
                    {splits.fresh.map((r: SplitRow) => {
                      const price = r.lastPrice ?? r.signalClose
                      return (
                        <PracticeCard key={r.symbol + r.signalDate} symbol={r.symbol} amount={positionAmount} price={price}
                          buyOn={dayWord} sellOn={shortDay(r.sellOn)} guide={splitGuide(price)}
                          why={<>Its shares split on {shortDay(r.exDate)}: {r.split}. Shares often rise in the days before a split and lag after it, so sell the day before.</>} />
                      )
                    })}
                  </div>
                </>
              )}
              <Followed count={splits.open.length} tally={splits.tally}>
              {splits.open.length === 0 ? <Empty>None right now.</Empty> : (
                <Table
                  head={OPEN_HEAD} numeric={[2, 3]} keys={splits.open.map(r => r.symbol + r.signalDate)}
                  rows={splits.open.map(r => [
                    <b key="s">{r.symbol}</b>, r.entryDate && day(r.entryDate), rupees(r.entryPrice), rupees(r.lastPrice), <Move key="m" pct={r.movePct} />,
                    r.sellOn <= today ? sellTag('Sell today, after 3 pm') : day(r.sellOn),
                  ])}
                />
              )}
              </Followed>
              <ClosedTrades rows={splits.closed} />
              <More summary="How it did in the past">
                Over 231 share splits in 15 years, this beat the market by about 2.1% a trade.
                Just over half the trades made money. The worst lost 19%.
                That is only about 15 trades a year, so it is practice only for now. {pastLink}
              </More>
            </div>
          ) : <div className={splits === undefined ? 'loading' : 'error'}>{splits === undefined ? 'Loading…' : 'This could not be loaded. Please try again.'}</div>)}

          {rule === 'listings' && (listings ? (
            <div className="vt-card vt-stack" style={{ gap: 18 }}>
              <RuleHead
                paper title="New listings" sure="sure of the warning, not of the buy" asOf={listings.asOf}
                idea="Stay away before early investors can sell, then try a buy."
                boxes={[['Buy', '3 trading days after the 30-day date, after 3 pm'], ['Sell on', `${listings.holdSessions} trading days later, after 3 pm`], ['Get out at', 'No tested price']]}
              />
              <Sub>Do not buy now ({listings.avoid.length})</Sub>
              {listings.avoid.length === 0 ? <Empty>No new listing to stay away from right now.</Empty> : (
                <>
                  <Empty>Early investors can start selling soon. New shares often fall just before that.</Empty>
                  <Table
                    head={['Stock', 'Listed on', 'Selling starts', 'What to do']} keys={listings.avoid.map(a => a.symbol + a.days)}
                    rows={listings.avoid.map(a => [
                      <span key="s"><b>{a.symbol}</b>{a.name && <span className="vt-muted"> {a.name}</span>}</span>, day(a.listedOn), day(a.lockDate),
                      a.phase === 'now' ? sellTag(`Do not buy before ${shortDay(a.lockDate)}`) : 'The risky week starts soon',
                    ])}
                  />
                </>
              )}
              <Sub>New practice signals ({listings.fresh.length})</Sub>
              {listings.fresh.length === 0 ? <Empty>No new practice buy right now.</Empty> : (
                <>
                  <div className="vt-cards">
                    {listings.fresh.map((r: ListingRow) => {
                      const price = r.lastPrice ?? r.signalClose
                      return (
                        <PracticeCard key={r.symbol + r.signalDate} symbol={r.symbol} amount={positionAmount} price={price}
                          buyOn={dayWord} sellOn={`About ${shortDay(r.sellAbout)}`} guide={listingGuide(price)}
                          why={<>{r.name ? `${r.name}. ` : ''}It listed on {shortDay(r.listedOn)}. Early investors could sell from {shortDay(r.lockDate)}, and that selling is now past. New shares often recover in the month after it.</>} />
                      )
                    })}
                  </div>
                </>
              )}
              <Followed count={listings.open.length} tally={listings.tally}>
              {listings.open.length === 0 ? <Empty>None right now.</Empty> : (
                <Table
                  head={OPEN_HEAD} numeric={[2, 3]} keys={listings.open.map(r => r.symbol + r.signalDate)}
                  rows={listings.open.map(r => [
                    <b key="s">{r.symbol}</b>, r.entryDate && day(r.entryDate), rupees(r.entryPrice), rupees(r.lastPrice), <Move key="m" pct={r.movePct} />,
                    r.sessionsHeld != null && r.sessionsHeld >= listings.holdSessions - 1 ? sellTag('Sell next trading day, after 3 pm') : day(r.sellAbout),
                  ])}
                />
              )}
              </Followed>
              <ClosedTrades rows={listings.closed} />
              <More summary="How it did in the past">
                In 543 new listings, shares lagged the market by about 1.6% in the week before early investors could sell.
                The practice buy beat the market by about 2.3%, but only 52% of trades made money.
                It is weak: a few big winners made most of the gain. Practice only.
                The app cannot yet spot companies split off from another, which have no such dates. {pastLink}
              </More>
            </div>
          ) : <div className={listings === undefined ? 'loading' : 'error'}>{listings === undefined ? 'Loading…' : 'This could not be loaded. Please try again.'}</div>)}

          {rule === 'day' && (
            <div className="vt-card vt-stack" style={{ gap: 18 }}>
              <RuleHead
                paper title="Day trades" sure="not sure"
                idea="A bet that a stock falls today: sell first, buy back later."
                boxes={[['Sell first', 'At 9:20 am, at the market price'], ['Buy back', 'At 3:15 pm the same day'], ['Get out at', '3% above your sell price']]}
              />
              {dayView.signals.length === 0
                ? <Empty>No day trades right now. Most days have none.</Empty>
                : <div className="vt-cards">{dayView.signals.map(s => <DayTradeCard key={`${s.signal}-${s.symbol}-${s.tradeDate}`} s={s} amount={amount} today={today} />)}</div>}
              <More summary="How it did in the past">
                These made about 0.2% to 0.3% a trade after costs, over 11 years.
                They have been weak since 2025, so keep the amount small.
                Your broker may not allow this on every stock.{' '}
                {dayView.prices === 'live' ? `Prices are live as of ${dayView.at.slice(11)}.` : 'Zerodha is not connected, so prices are from the last close.'} {pastLink}
              </More>
            </div>
          )}

          {rule === 'plan' && (
            <div className="vt-card vt-stack" style={{ gap: 18 }}>
              {monthly === undefined && <div className="loading">Loading…</div>}
              {monthly === null && <div className="error">The monthly list could not be loaded. Please try again.</div>}
              {monthly && (
                <>
                  <RuleHead
                    paper={false} title={`Monthly list (${monthly.modeLabel})`} sure="more than any other" asOf={monthly.asOf}
                    idea="Hold the stocks with the biggest 12-month rise, and update once a month."
                    boxes={[['Buy', 'Any time in market hours. Sell first'], ['Sell if it falls', 'No rule. It holds through drops'], ['Sell', `At a month end, if it slips below number ${monthly.exitRank} on the list`]]}
                  />
                  {monthly.blocked && <div className="vt-note">{plainText(monthly.blocked)}</div>}
                  {monthly.orders.length === 0
                    ? <Empty>Nothing to buy or sell now. The next monthly update is after the month&apos;s last trading day.</Empty>
                    : (
                      <Table
                        head={['Do', 'Stock', 'Shares', 'Price', 'Value', 'Why']} numeric={[2, 3, 4]} keys={[...sells, ...buys].map(o => `${o.side}-${o.symbol}`)}
                        rows={[...sells, ...buys].map(o => [
                          <SideTag key="a" side={o.side} />, <span key="s"><b>{o.symbol}</b><CautionNote caution={cautions[o.symbol]} /></span>, o.qty, rupees(o.price), rupees(o.value, 0),
                          <span key="w" style={{ whiteSpace: 'normal' }}>{plainText(o.why)}</span>,
                        ])}
                      />
                    )}
                  <div className="vt-muted vt-small">{priceNote(monthly.prices)}</div>
                  <div><button className="vt-btn" onClick={() => setActiveTab('plan')}>Open the monthly list</button></div>
                </>
              )}
            </div>
          )}
        </section>
      )}

      <div className="vt-muted vt-small">Other ways to trade lost money when we checked past prices, so they are not here.</div>
    </div>
  )
}
