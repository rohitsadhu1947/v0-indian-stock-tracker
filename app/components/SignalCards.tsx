/**
 * The cards for one signal, and the two blocks every page leads with: the new
 * signals as cards, and a short note on earlier signals that end today.
 * Shared by the dashboard and the buy and sell list so both read the same.
 */
'use client'

import React, { useState } from 'react'
import type { PositionalRow, PositionalView } from '@/lib/positional/service'
import type { SplitRow, SplitView } from '@/lib/positional/split-service'
import type { DividendRow, DividendView } from '@/lib/positional/dividend-service'
import type { ListingRow, ListingView } from '@/lib/positional/listing-service'
import type { Caution } from '@/lib/positional/caution'
import CautionNote from './CautionNote'
import { sharesFor, type DayTradeSignal, type DayTradeState } from '@/lib/signals/core'
import type { Action } from '@/lib/signals/actions'
import { DIVIDEND_PLAN, LISTING_PLAN, RESULTS_PLAN, SPLIT_PLAN, eventPrices, signalPrices, strengthWords, type EventPlan } from '@/lib/signals/signal-plan'
import { plainStep, plainText } from '@/lib/today/plain'
import { Move, RuleTag, SideTag, dayWithYear as day, rupees, shortDay, signedPct } from './vt'

const STATE: Record<DayTradeState, { text: string; cls: string }> = {
  waiting: { text: 'Sell at 9:20 am', cls: 'vt-tag vt-tag-paper' },
  open: { text: 'Open', cls: 'vt-tag vt-tag-live' },
  stopped: { text: 'Rose 3%: trade over', cls: 'vt-tag vt-tag-sell' },
  closed: { text: 'Closed at 3:15 pm', cls: 'vt-tag vt-tag-off' },
  missed: { text: 'No prices that day', cls: 'vt-tag vt-tag-off' },
}

export function Line({ label, children }: { label: string; children: React.ReactNode }) {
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
export function SignalCard({ symbol, amount, price, buyOn, lastDay, why, caution }: {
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
 * A practice signal with a fixed sell day: buy, the sell price, the get-out price, the sell day
 * and why. The two prices are a tested pair, with the counts from that test beside them.
 */
export function PracticeCard({ symbol, amount, price, buyOn, sellOn, plan, why }: {
  symbol: string; amount: number; price: number | null; buyOn: string; sellOn: string; plan: EventPlan; why: React.ReactNode
}) {
  const shares = sharesFor(amount, price)
  const prices = eventPrices(price, plan)
  return (
    <article className="vt-card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
        <SideTag side="BUY" />
        <RuleTag paper />
        <span className="vt-h3">{symbol}</span>
      </div>
      <Line label="Buy"><b>{buyOn}, after 3 pm</b>, at about <b>{rupees(price)}</b>{shares > 0 && <>. {shares.toLocaleString('en-IN')} shares, about {rupees(amount, 0)}</>}</Line>
      <Line label="Sell at"><b className="vt-up">{rupees(prices?.target)}</b> (+{plan.targetPct}%). {plan.reachedOf100} of 100 past trades got here</Line>
      <Line label="Get out at"><b className="vt-down">{rupees(prices?.stop)}</b> (−{plan.stopPct}%). {plan.fellOf100} of 100 ended here</Line>
      <Line label="Or sell on"><b>{sellOn}</b>, after 3 pm, if neither price comes first. {plan.soldOnDayOf100} of 100 ended this way</Line>
      <Line label="Why">{why}</Line>
      <div className="vt-muted vt-small" style={{ marginTop: 8 }}>Practice only. Work out both prices again from the price you really pay.</div>
    </article>
  )
}

export function DayTradeCard({ s, amount, today }: { s: DayTradeSignal; amount: number; today: string }) {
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


interface Views {
  positional: PositionalView | null | undefined
  dividends: DividendView | null | undefined
  splits: SplitView | null | undefined
  listings: ListingView | null | undefined
  dayTrades: readonly DayTradeSignal[]
}

/** Day trades still waiting for their 9:20 am sell, for today or later. */
const waitingDayTrades = (dayTrades: readonly DayTradeSignal[], today: string) => dayTrades.filter(s => s.state === 'waiting' && s.tradeDate >= today)

/** How many new signals there are: real money ones, and practice ones. */
export function newSignalCount(v: Views, today: string): { real: number; practice: number } {
  return {
    real: v.positional?.fresh.length ?? 0,
    practice: (v.dividends?.fresh.length ?? 0) + (v.splits?.fresh.length ?? 0) + (v.listings?.fresh.length ?? 0) + waitingDayTrades(v.dayTrades, today).length,
  }
}

/** Every new signal as a card: real money first, then practice. Nothing is folded away. */
export function NewSignals({ views, today, dayWord, perStock, perDayTrade, cautions = {} }: {
  views: Views; today: string; dayWord: string; perStock: number; perDayTrade: number; cautions?: Record<string, Caution>
}) {
  const { positional, dividends, splits, listings } = views
  const count = newSignalCount(views, today)
  if (count.real + count.practice === 0) {
    return <div className="vt-card vt-soft">No new signal {dayWord === 'Today' ? 'today' : `for ${dayWord}`}. New ones come in the evening, after 8:30 pm.</div>
  }
  return (
    <div className="vt-cards">
      {positional?.fresh.map((r: PositionalRow) => {
        const price = r.lastPrice ?? r.signalClose
        const strength = strengthWords(r.strengthRank)
        return (
          <SignalCard key={`results-${r.symbol}`} symbol={r.symbol} amount={perStock} price={price} caution={cautions[r.symbol]} buyOn={dayWord} lastDay={r.exitAbout}
            why={<>
              It rose {r.jumpPct}% after its results{r.resultsDate ? ` on ${shortDay(r.resultsDate)}` : ''}, on {r.turnoverRatio} times its normal trading.
              {strength && ` ${strength}.`} In our 15-year check, stocks that did this kept rising for about 3 months.
            </>} />
        )
      })}
      {waitingDayTrades(views.dayTrades, today).map(s => <DayTradeCard key={`day-${s.symbol}-${s.tradeDate}`} s={s} amount={perDayTrade} today={today} />)}
      {dividends?.fresh.map((r: DividendRow) => {
        const price = r.lastPrice ?? r.signalClose
        return (
          <PracticeCard key={`dividend-${r.symbol}`} symbol={r.symbol} amount={perStock} price={price} buyOn={dayWord} sellOn={shortDay(r.sellOn)} plan={DIVIDEND_PLAN}
            why={<>It pays a dividend of {rupees(r.amount)} a share on {shortDay(r.exDate)}, which is {r.yieldPct}% of the price. Shares often rise in the days before a big dividend. Sell before the date, because the price drops by about the dividend on it.</>} />
        )
      })}
      {splits?.fresh.map((r: SplitRow) => {
        const price = r.lastPrice ?? r.signalClose
        return (
          <PracticeCard key={`split-${r.symbol}`} symbol={r.symbol} amount={perStock} price={price} buyOn={dayWord} sellOn={shortDay(r.sellOn)} plan={SPLIT_PLAN}
            why={<>Its shares split on {shortDay(r.exDate)}: {r.split}. Shares often rise in the days before a split and lag after it, so sell the day before.</>} />
        )
      })}
      {listings?.fresh.map((r: ListingRow) => {
        const price = r.lastPrice ?? r.signalClose
        return (
          <PracticeCard key={`listing-${r.symbol}`} symbol={r.symbol} amount={perStock} price={price} buyOn={dayWord} sellOn={`About ${shortDay(r.sellAbout)}`} plan={LISTING_PLAN}
            why={<>{r.name ? `${r.name}. ` : ''}It listed on {shortDay(r.listedOn)}. Early investors could sell from {shortDay(r.lockDate)}, and that selling is now past. New shares often recover in the month after it.</>} />
        )
      })}
    </div>
  )
}

/**
 * Earlier signals that reach their last day, their sell price or their get-out price now.
 * The app does not know which signals the reader acted on, so this is worded as "if you bought it".
 */
export function EarlierSignals({ sells, dayWord }: { sells: readonly Action[]; dayWord: string }) {
  const [show, setShow] = useState(false)
  if (!sells.length) return null
  return (
    <div className="vt-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontWeight: 600 }}>{sells.length} earlier {sells.length === 1 ? 'signal says' : 'signals say'} sell now</div>
          <div className="vt-muted vt-small">Only for you if you bought the stock when its signal came. The app does not know which ones you bought.</div>
        </div>
        <button className="vt-btn" onClick={() => setShow(v => !v)}>{show ? 'Hide' : 'Show'}</button>
      </div>
      {show && (
        <div className="vt-stack" style={{ gap: 6, marginTop: 10, fontSize: 14 }}>
          {sells.map(a => {
            const step = plainStep(a, dayWord)
            return <div key={a.key}><b>Sell {a.symbol}</b> <span className="vt-muted">· {step.why}{a.price ? ` · now ${rupees(a.price)}` : ''} · {a.paper ? 'practice' : 'real money'}</span></div>
          })}
        </div>
      )}
    </div>
  )
}
