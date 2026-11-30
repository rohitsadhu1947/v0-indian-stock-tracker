"use client"

/**
 * Today: the dashboard. Short steps for what to buy and sell, then the
 * reader's money, news on their stocks, and what to stay away from. Few
 * words, no app terms. It reads what the other pages already load and
 * places no orders.
 */
import React, { useCallback, useEffect, useState } from 'react'
import type { DayTradeView, MonthlyView } from '@/lib/signals/service'
import type { PositionalView } from '@/lib/positional/service'
import type { SplitView } from '@/lib/positional/split-service'
import type { DividendView } from '@/lib/positional/dividend-service'
import type { ListingView } from '@/lib/positional/listing-service'
import type { BrokerHoldingRow, MonthlyPlan } from '@/lib/portfolio/service'
import type { Brief } from '@/lib/brief/core'
import { DEFAULT_CAPITAL, RESULTS_SLOTS, nextActions } from '@/lib/signals/actions'
import { actionDay, bookSnapshot, ideaGroups, todayActions, topNews } from '@/lib/today/core'
import { moneySummary, plainStep, stepHeadline, type Step } from '@/lib/today/plain'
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
  /** The reader's real holdings at Zerodha. Null when it is not connected. */
  brokerHoldings: BrokerHoldingRow[] | null
  perStock: number
  perDayTrade: number
}

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
const change = (n: number) => `${n >= 0 ? '+' : '−'}${rupees(Math.abs(n))}`
const signed = (n: number, digits = 1) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}%`
const tone = (n: number) => (n > 0 ? 'vt-up' : n < 0 ? 'vt-down' : '')
const longDay = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const shortDay = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const KITE_LOGIN = '/api/auth/kite/login'

function StepRow({ n, step, done, onDone }: { n: number; step: Step; done: boolean; onDone: (done: boolean) => void }) {
  const [why, setWhy] = useState(false)
  return (
    <div className="vt-step" data-done={done}>
      <div className="vt-step-n">{n}</div>
      <div>
        <span className={step.side === 'BUY' ? 'vt-tag vt-tag-buy' : 'vt-tag vt-tag-sell'}>{step.verb.toUpperCase()}</span>
        <div className="vt-step-name">{step.symbol}</div>
      </div>
      <div><div className="vt-step-label">How many</div><div>{step.howMany}</div></div>
      <div><div className="vt-step-label">When</div><div>{step.when}</div></div>
      <label className="vt-done"><input type="checkbox" checked={done} onChange={e => onDone(e.target.checked)} /> Done</label>
      <div className="vt-step-extra">
        {step.then && <>{step.then}. </>}
        <button className="vt-link-btn" style={{ fontSize: 14 }} onClick={() => setWhy(v => !v)} aria-expanded={why}>{why ? 'Hide' : 'Why?'}</button>
        {why && <div style={{ marginTop: 4, color: 'var(--vt-text-2)' }}>{step.why}.</div>}
      </div>
    </div>
  )
}

function Money({ title, note, value, today, todayPct, overall, overallPct, overallLabel }: {
  title: string; note: string; value: number; today: number | null; todayPct?: number | null; overall: number; overallPct: number | null; overallLabel: string
}) {
  return (
    <section className="vt-card vt-stack" style={{ gap: 10 }}>
      <div>
        <div style={{ fontWeight: 600 }}>{title}</div>
        <div className="vt-muted vt-small">{note}</div>
      </div>
      <div className="vt-big">{rupees(value)}</div>
      <div className="vt-stack" style={{ gap: 4, fontSize: 14 }}>
        {today != null && <div className="vt-row"><span className="vt-muted">Today</span><span className={`vt-mono ${tone(today)}`}>{change(today)}{todayPct != null ? ` (${signed(todayPct, 2)})` : ''}</span></div>}
        <div className="vt-row"><span className="vt-muted">{overallLabel}</span><span className={`vt-mono ${tone(overall)}`}>{change(overall)}{overallPct != null ? ` (${signed(overallPct)})` : ''}</span></div>
      </div>
    </section>
  )
}

export function TodayView({ data, go }: { data: TodayData; go: (tab: ActiveTab) => void }) {
  const [done, setDone] = useState<string[]>([])
  const [showPractice, setShowPractice] = useState(false)
  const [showDown, setShowDown] = useState(false)
  const doneKey = `today.done.${data.istDate}`
  useEffect(() => {
    try { setDone(JSON.parse(localStorage.getItem(doneKey) ?? '[]')) } catch { /* no storage */ }
  }, [doneKey])
  const mark = (key: string, on: boolean) => {
    const next = on ? [...new Set([...done, key])] : done.filter(k => k !== key)
    setDone(next)
    try { localStorage.setItem(doneKey, JSON.stringify(next)) } catch { /* no storage */ }
  }

  const when = actionDay(data.istDate, data.istMinutes)
  const dayWord = when.isToday ? 'Today' : shortDay(when.date)
  const dayLabel = when.isToday ? 'today' : `on ${shortDay(when.date)}`
  const actions = data.day
    ? nextActions({ today: data.istDate, dayTrades: data.day.signals, positional: data.positional, splits: data.splits, dividends: data.dividends, listings: data.listings, monthly: data.monthly, perStock: data.perStock, perDayTrade: data.perDayTrade })
    : []
  const todo = todayActions(actions, data.monthly)
  const steps = todo.items.map(a => plainStep(a, dayWord))
  const real = steps.filter(s => s.realMoney), practice = steps.filter(s => !s.realMoney)
  const PLAN_KEY = 'monthly-plan'
  const total = real.length + (todo.plan ? 1 : 0)
  const doneCount = real.filter(s => done.includes(s.key)).length + (todo.plan && done.includes(PLAN_KEY) ? 1 : 0)

  const book = data.plan?.book
  const snapshot = bookSnapshot(data.performance?.book, data.performance?.benchmark ?? [], book?.exists ? book.value : null)
  const practiceToday = book?.exists ? moneySummary(book.holdings) : null
  const zerodha = data.brokerHoldings?.length ? moneySummary(data.brokerHoldings) : null
  const allNews = topNews(data.brief, 8)
  const mine = allNews.filter(n => n.held)
  const news = mine.length ? mine.slice(0, 5) : allNews.slice(0, 3)
  const nextInLine = ideaGroups({ ranking: data.plan?.ranking, modeLabel: data.plan?.modeInfo.label }, 5)[0]?.ideas ?? []
  const avoid = (data.listings?.avoid ?? []).filter(l => l.phase === 'now')

  return (
    <div className="vt-stack" style={{ gap: 32 }}>
      <section className="vt-stack" style={{ gap: 6 }}>
        <div className="vt-muted" style={{ fontSize: 14 }}>{longDay(data.istDate)} · Market {when.marketOpen ? 'open' : 'closed'}</div>
        <h1 className="vt-h1" style={{ fontSize: 34 }}>{stepHeadline(total, doneCount, dayLabel)}</h1>
        {total === 0 && <div className="vt-soft">Most days are like this. You will get a Telegram message in the evening when there is something to do.</div>}
      </section>

      {total > 0 && (
        <section className="vt-stack" aria-label="Steps">
          {todo.plan && (
            <div className="vt-step" data-done={done.includes(PLAN_KEY)}>
              <div className="vt-step-n">1</div>
              <div>
                <span className="vt-tag vt-tag-live">ONCE A MONTH</span>
                <div className="vt-step-name">Monthly update</div>
              </div>
              <div><div className="vt-step-label">What</div><div>{[todo.plan.sells ? `Sell ${todo.plan.sells}` : '', todo.plan.buys ? `${todo.plan.sells ? 'buy' : 'Buy'} ${todo.plan.buys}` : ''].filter(Boolean).join(', ')} {todo.plan.sells + todo.plan.buys === 1 ? 'stock' : 'stocks'}</div></div>
              <div><div className="vt-step-label">When</div><div>{dayWord}, any time</div></div>
              <label className="vt-done"><input type="checkbox" checked={done.includes(PLAN_KEY)} onChange={e => mark(PLAN_KEY, e.target.checked)} /> Done</label>
              <div className="vt-step-extra">{todo.plan.sells > 0 && todo.plan.buys > 0 ? 'Sell first, then buy. ' : ''}<button className="vt-link-btn" style={{ fontSize: 14 }} onClick={() => go('plan')}>See the list</button></div>
            </div>
          )}
          {real.map((s, i) => <StepRow key={s.key} n={i + 1 + (todo.plan ? 1 : 0)} step={s} done={done.includes(s.key)} onDone={on => mark(s.key, on)} />)}
          <div className="vt-muted vt-small">
            This app never places orders. You place them yourself in Kite. Share counts use {rupees(data.perStock)} for each stock.{' '}
            <button className="vt-link-btn vt-small" onClick={() => go('signals')}>Change the amount</button>
          </div>
        </section>
      )}

      {(practice.length > 0 || todo.optional.length > 0) && (
        <section className="vt-card vt-line-list">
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
                  <div style={{ fontWeight: 600 }}>{todo.optional.length} {todo.optional.length === 1 ? 'stock is' : 'stocks are'} down more than 15%</div>
                  <div className="vt-muted vt-small">You do not have to sell. Selling now only limits the loss.</div>
                </div>
                <button className="vt-btn" onClick={() => setShowDown(v => !v)}>{showDown ? 'Hide' : 'Show'}</button>
              </div>
              {showDown && (
                <div className="vt-stack" style={{ gap: 6, marginTop: 10, fontSize: 14 }}>
                  {todo.optional.map(a => <div key={a.key}><b>{a.symbol}</b> <span className="vt-muted">· {plainStep(a, dayWord).why}</span></div>)}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <section className="vt-stack">
        <h2 className="vt-eyebrow">Your money</h2>
        <div className="vt-grid-2">
          {zerodha ? (
            <Money title="At Zerodha" note="Your real shares." value={zerodha.value} today={zerodha.today} overall={zerodha.overall} overallPct={zerodha.overallPct} overallLabel="Since you bought" />
          ) : (
            <section className="vt-card vt-stack" style={{ gap: 10 }}>
              <div style={{ fontWeight: 600 }}>At Zerodha</div>
              <div className="vt-soft">{data.brokerHoldings ? 'No shares in your Zerodha account.' : 'Connect Zerodha to see your real shares here.'}</div>
              {!data.brokerHoldings && <div><a className="vt-btn" href={KITE_LOGIN}>Connect Zerodha</a></div>}
            </section>
          )}
          {book?.exists && practiceToday ? (
            <Money
              title="Practice account" note={`Pretend money that follows the monthly list. ${book.holdings.length} stocks.`} value={book.value}
              today={practiceToday.today} overall={book.value - book.startingCapital} overallPct={snapshot?.sinceStartPct ?? book.pnlPct} overallLabel="Since the start"
            />
          ) : (
            <section className="vt-card vt-stack" style={{ gap: 10 }}>
              <div style={{ fontWeight: 600 }}>Practice account</div>
              <div className="vt-soft">Not started yet. It lets you follow the monthly list with pretend money.</div>
              <div><button className="vt-btn" onClick={() => go('plan')}>Start it</button></div>
            </section>
          )}
        </div>
        <div><button className="vt-link-btn" onClick={() => go('plan')}>See all my stocks</button></div>
      </section>

      <div className="vt-grid-2" style={{ alignItems: 'start' }}>
        <section className="vt-stack">
          <h2 className="vt-eyebrow">{mine.length ? 'News on your stocks' : 'Company news'}</h2>
          <div className="vt-card vt-line-list">
            {news.length ? news.map((n, i) => (
              <div key={i}>
                <b>{n.symbol}</b>{' '}
                {n.url ? <a href={n.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>{n.text}</a> : <span className="vt-soft">{n.text}</span>}
              </div>
            )) : <div className="vt-muted">No company news since the market closed.</div>}
            <div><button className="vt-link-btn" onClick={() => go('brief')}>More news</button></div>
          </div>
        </section>

        <section className="vt-stack">
          <h2 className="vt-eyebrow">Good to know</h2>
          <div className="vt-card vt-line-list">
            {avoid.length > 0 && (
              <div>
                <div style={{ fontWeight: 600 }}>Do not buy these new listings this week</div>
                <div className="vt-soft" style={{ fontSize: 14 }}>{avoid.slice(0, 8).map(l => l.symbol).join(', ')}{avoid.length > 8 ? ` and ${avoid.length - 8} more` : ''}</div>
                <div className="vt-muted vt-small">Early investors can start selling soon. New shares often fall just before that.</div>
              </div>
            )}
            {nextInLine.length > 0 && (
              <div>
                <div style={{ fontWeight: 600 }}>Next in line for the monthly list</div>
                <div className="vt-soft" style={{ fontSize: 14 }}>{nextInLine.map(i => i.symbol).join(', ')}</div>
                <div className="vt-muted vt-small">Nothing to do now. One of these comes in when a stock drops out.</div>
              </div>
            )}
            {!avoid.length && !nextInLine.length && <div className="vt-muted">Nothing to flag.</div>}
            <div><button className="vt-link-btn" onClick={() => go('evidence')}>Why trust these steps?</button></div>
          </div>
        </section>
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
      // The steps are the page; the rest fills in as it arrives and may be missing
      const [signals, plan, performance, brief, live] = await Promise.all([
        json('/api/signals'),
        json(`/api/model-portfolio/plan${mode ? `?mode=${encodeURIComponent(mode)}` : ''}`).catch(() => null),
        json('/api/model-portfolio/performance').catch(() => null),
        json('/api/brief').catch(() => null),
        json('/api/model-portfolio/live').catch(() => null),
      ])
      if (!signals?.success) throw new Error(signals?.error || 'Could not load today\'s steps')
      // The list of who is next needs the ranking in the mode the book follows, which is only known once the plan is back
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
        brokerHoldings: live?.success ? live.brokerHoldings ?? null : null,
        perStock, perDayTrade,
      })
      setError(null)
    } catch (e: any) { setError(e.message) }
  }, [])

  useEffect(() => { load() }, [load])

  if (error && !data) return <div className="error">{error} <button className="vt-btn" style={{ marginLeft: 12 }} onClick={load}>Try again</button></div>
  if (!data) return <div className="loading">Checking what there is to do today…</div>
  return <TodayView data={data} go={setActiveTab} />
}
