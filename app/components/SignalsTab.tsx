'use client'

/**
 * Signals: what to buy or sell, at what price, where the stop is and when to
 * get out, and the paper record of every rule. Only rules that passed testing
 * appear here. The app places no orders.
 *
 * The page has two parts: the list of things to do next, and one rule at a
 * time below it, picked with the row of buttons.
 */

import React, { useCallback, useEffect, useState } from 'react'
import { isWeak, strengthLabel } from '@/lib/positional/core'
import type { PositionalRow, PositionalView } from '@/lib/positional/service'
import type { SplitRow, SplitView } from '@/lib/positional/split-service'
import type { DividendRow, DividendView } from '@/lib/positional/dividend-service'
import type { ListingRow, ListingView } from '@/lib/positional/listing-service'
import { listingWarningText } from '@/lib/positional/listings'
import type { Caution } from '@/lib/positional/caution'
import CautionNote from './CautionNote'
import type { DayTradeView, MonthlyView } from '@/lib/signals/service'
import { sharesFor, type DayTradeSignal, type DayTradeState } from '@/lib/signals/core'
import { DEFAULT_CAPITAL, LOSS_LIMIT_PCT, nextActions, RESULTS_SLOTS } from '@/lib/signals/actions'
import { dividendGuide, listingGuide, resultsGuide, splitGuide, typicalLow, type PriceGuide } from '@/lib/signals/price-guide'
import { useUIStore } from '@/lib/stores/ui-store'
import { ActionCard, More, Move, RuleTag, SideTag, Stat, Table, dayWithYear as day, rupees, signedPct } from './vt'

const AMOUNT_KEY = 'signals.dayTradeAmount'
const POSITION_KEY = 'signals.positionAmount'
const CAPITAL_KEY = 'signals.capital'
const RULE_KEY = 'signals.rule'

const RULES = [
  { id: 'results', label: 'Results buys' },
  { id: 'dividends', label: 'Dividend buys' },
  { id: 'splits', label: 'Split buys' },
  { id: 'listings', label: 'New listings' },
  { id: 'day', label: 'Day trades' },
  { id: 'plan', label: 'Monthly Plan' },
] as const
type RuleId = (typeof RULES)[number]['id']

const STATE: Record<DayTradeState, { text: string; cls: string }> = {
  waiting: { text: 'Sell at 09:20', cls: 'vt-tag vt-tag-paper' },
  open: { text: 'Open', cls: 'vt-tag vt-tag-live' },
  stopped: { text: 'Stop hit: trade over', cls: 'vt-tag vt-tag-sell' },
  closed: { text: 'Closed at 15:15', cls: 'vt-tag vt-tag-off' },
  missed: { text: 'No prices for the day', cls: 'vt-tag vt-tag-off' },
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 12, padding: '6px 0', borderBottom: '1px solid var(--vt-line-soft)', fontSize: 14 }}>
      <div className="vt-muted" style={{ width: 70, flexShrink: 0 }}>{label}</div>
      <div className="vt-soft">{children}</div>
    </div>
  )
}

/** Where past signals of the rule ended, as three prices. Not sell targets. */
function GuidePrices({ g }: { g: PriceGuide | null }) {
  if (!g) return <span className="vt-muted">n/a</span>
  return (
    <span>
      Typical <b>{rupees(g.typical)}</b>, good case <b className="vt-up">{rupees(g.good)}</b>, bad case <b className="vt-down">{rupees(g.bad)}</b>
      <span className="vt-muted"> {g.when}</span>
    </span>
  )
}

/** A buy signalled at the last close: the same card for every rule, with that rule's lines. */
function BuyCard({ symbol, paper, about, amount, price, caution, children }: {
  symbol: string; paper: boolean; about: React.ReactNode; amount: number; price: number | null; caution?: Caution; children: React.ReactNode
}) {
  const shares = sharesFor(amount, price)
  return (
    <article className="vt-card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
        <SideTag side="BUY" />
        <RuleTag paper={paper} />
        <span className="vt-h3">{symbol}</span>
      </div>
      <div className="vt-muted vt-small" style={{ marginBottom: 6 }}>{about}<CautionNote caution={caution} /></div>
      <Line label="Buy">Next session, in the <b>last half hour</b> (after 3 pm). Last price <b>{rupees(price)}</b></Line>
      {children}
      <Line label="Shares">{shares > 0 ? <><b>{shares}</b> for {rupees(amount, 0)}</> : 'Set an amount at the top of the page'}</Line>
    </article>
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
      <div className="vt-muted vt-small" style={{ marginBottom: 6 }}>{s.tradeDate === today ? 'Today' : day(s.tradeDate)}, within the day. {s.reason}.</div>
      <Line label="Sell">
        {s.entryPrice
          ? <>Sold at <b>{rupees(s.entryPrice)}</b>, the 09:20 price</>
          : <>At <b>09:20</b>, at the market price. Last price {rupees(s.referencePrice)}</>}
      </Line>
      <Line label="Stop">
        {s.entryPrice
          ? <>Buy back if it reaches <b>{rupees(s.stopPrice)}</b> (3% above the entry)</>
          : <>3% above your sell price. About <b>{rupees(s.stopPrice)}</b> at the last price</>}
      </Line>
      <Line label="Buy back">At <b>15:15</b> if the stop has not been hit</Line>
      <Line label="Shares">{shares > 0 ? <><b>{shares}</b> for {rupees(amount, 0)}</> : 'Set an amount at the top of the page'}</Line>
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

/** The head of a rule: what it is, how good the evidence is, and the rule as buy, stop and sell. */
function RuleHead({ paper, title, evidence, buy, stop, sell, asOf, onEvidence }: {
  paper: boolean; title: string; evidence: string; buy: string; stop: string; sell: string; asOf?: string | null; onEvidence: () => void
}) {
  return (
    <div className="vt-stack" style={{ gap: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <RuleTag paper={paper} />
        <h2 className="vt-h3">{title}</h2>
        <span className="vt-soft vt-small" style={{ marginLeft: 'auto' }}>Evidence: {evidence}</span>
      </div>
      <div className="vt-grid-3">
        <Stat label="When to buy" value={<span style={{ fontFamily: 'var(--vt-sans)', fontSize: 14 }}>{buy}</span>} />
        <Stat label="Stop" value={<span style={{ fontFamily: 'var(--vt-sans)', fontSize: 14 }}>{stop}</span>} />
        <Stat label="When to sell" value={<span style={{ fontFamily: 'var(--vt-sans)', fontSize: 14 }}>{sell}</span>} />
      </div>
      <div className="vt-muted vt-small">
        {asOf ? `Signals are as of ${day(asOf)}. ` : ''}
        <button className="vt-link-btn vt-small" onClick={onEvidence}>See how this rule tested</button>
      </div>
    </div>
  )
}

/** The paper record of a rule so far, as four figures. */
function Tally({ open, tally }: { open: number; tally: { trades: number; wins: number; avgNetPct: number } }) {
  return (
    <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
      <Stat label="Open on paper now" value={open} />
      <Stat label="Closed so far" value={tally.trades} />
      <Stat label="Made money" value={tally.trades ? `${tally.wins} of ${tally.trades}` : 'n/a'} />
      <Stat label="Average after costs" value={tally.trades ? signedPct(tally.avgNetPct) : 'n/a'} tone={tally.trades ? (tally.avgNetPct >= 0 ? 'vt-up' : 'vt-down') : undefined} />
    </div>
  )
}

const Sub = ({ children }: { children: React.ReactNode }) => <h3 className="vt-sub">{children}</h3>
const Empty = ({ children }: { children: React.ReactNode }) => <div className="vt-muted" style={{ fontSize: 14 }}>{children}</div>
const sellTag = (text: string) => <span className="vt-tag vt-tag-sell">{text}</span>

interface ClosedRow { symbol: string; signalDate: string; entryDate: string | null; entryPrice: number | null; exitDate: string | null; exitPrice: number | null; netPct: number | null }
function ClosedTrades({ rows }: { rows: ClosedRow[] }) {
  if (!rows.length) return null
  return (
    <More summary={`Closed paper trades (${rows.length})`}>
      <Table
        head={['Stock', 'Bought', 'At', 'Sold', 'At', 'After costs']} numeric={[2, 4]} keys={rows.map(r => r.symbol + r.signalDate)}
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
      if (!json.success) throw new Error(json.error || 'Could not load the signals')
      setDayView(json.day)
      if (!part) { setMonthly(json.monthly); setPositional(json.positional); setSplits(json.splits); setDividends(json.dividends); setListings(json.listings); setCautions(json.cautions ?? {}) }
      setError(null)
    } catch (e: any) { setError(e.message) }
  }, [])

  useEffect(() => { load() }, [load])
  // While a day trade is waiting or open on the trade date, refresh its prices every 30 seconds
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10)
  const active = (dayView?.signals ?? []).some(s => s.tradeDate === today && (s.state === 'open' || s.state === 'waiting'))
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => load('day'), 30000)
    return () => clearInterval(timer)
  }, [active, load])

  const buys = monthly?.orders.filter(o => o.side === 'BUY') ?? [], sells = monthly?.orders.filter(o => o.side === 'SELL') ?? []
  const actions = dayView ? nextActions({ today, dayTrades: dayView.signals, positional, splits, dividends, listings, monthly, perStock: positionAmount, perDayTrade: amount }) : []
  // The plan's orders are one list on its own page; here they would bury the single buys and sells
  const single = actions.filter(a => !a.rule.startsWith('Monthly Plan'))
  const required = single.filter(a => !a.optional), optional = single.filter(a => a.optional)
  const planOrders = monthly && !monthly.blocked ? monthly.orders.length : 0
  const loadingRest = positional === undefined || monthly === undefined
  const toEvidence = () => setActiveTab('evidence')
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
      <section style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div className="vt-stack" style={{ gap: 4 }}>
          <h1 className="vt-h1">Signals</h1>
          <div className="vt-muted">Only rules that passed testing show here. The app places no orders: you place them with your broker.</div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <label className="vt-field">Capital for results buys (₹)
            <input type="number" min={20000} step={50000} value={capital} onChange={e => changeCapital(Number(e.target.value))} />
          </label>
          <label className="vt-field">Amount per stock (₹)
            <input type="number" min={1000} step={5000} value={positionAmount} onChange={e => changePositionAmount(Number(e.target.value))} />
          </label>
          <label className="vt-field">Amount per day trade (₹)
            <input type="number" min={1000} step={5000} value={amount} onChange={e => changeAmount(Number(e.target.value))} />
          </label>
        </div>
      </section>

      {error && <div className="error">{error}</div>}
      {!dayView && !error && <div className="loading">Loading the signals…</div>}

      {dayView && (
        <section className="vt-stack" aria-labelledby="signals-next">
          <h2 id="signals-next" className="vt-eyebrow">Do this next</h2>
          {planOrders > 0 && (
            <div className="vt-card" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 600 }}><RuleTag paper={false} /> Monthly Plan: {sells.length} to sell and {buys.length} to buy</div>
                <div className="vt-muted vt-small">The plan&apos;s monthly orders are one list. Place the sells first.</div>
              </div>
              <button className="vt-btn-primary" onClick={() => chooseRule('plan')}>See the order list</button>
            </div>
          )}
          {required.length > 0 && (
            <div className="vt-cards">
              {required.map(a => <ActionCard key={a.key} a={a} caution={cautions[a.symbol]} detail />)}
            </div>
          )}
          {required.length === 0 && planOrders === 0 && (
            <div className="vt-card vt-soft">
              {loadingRest ? 'Loading the rest of the signals…' : 'Nothing to buy or sell before the next session. New signals are worked out each evening after 8:30 pm.'}
            </div>
          )}
          {optional.length > 0 && (
            <div className="vt-card-dashed vt-stack" style={{ gap: 10 }}>
              <div>
                <div style={{ fontWeight: 600 }}>{optional.length} optional: past the loss limit</div>
                <div className="vt-muted vt-small">The tested rule has no stop. Sell these only if you want to cap a loss at {LOSS_LIMIT_PCT}%.</div>
              </div>
              <Table
                head={['Stock', 'Rule', 'Last price', 'Loss limit price', 'Why']} numeric={[2, 3]} keys={optional.map(a => a.key)} limit={8}
                rows={optional.map(a => [<b key="s">{a.symbol}</b>, a.rule, rupees(a.price), rupees(a.stop), a.why])}
              />
            </div>
          )}
          <More summary="About the stop and the three guide prices">
            The results-buy rule did best in testing with no stop and no target: about 30% a year after charges and tax, with a fall of
            52% on the way. A stop {LOSS_LIMIT_PCT}% below the buy price made about 24% a year with a fall of 38%. Every target tested cut the
            return. So the stop is optional: use it if the smaller fall matters more to you than the return. The guide prices are not
            targets to sell at. They show where past signals of the same rule ended: the middle trade, the best quarter and the worst
            quarter. {rupees(capital, 0)} across {RESULTS_SLOTS} positions is {rupees(positionAmount, 0)} a stock, and the share counts use that.
          </More>
        </section>
      )}

      {dayView && (
        <section className="vt-stack" aria-labelledby="signals-rules">
          <h2 id="signals-rules" className="vt-eyebrow">The rules, one at a time</h2>
          <div className="vt-chips" role="group" aria-label="Choose a rule">
            {RULES.map(r => (
              <button key={r.id} className="vt-chip" aria-pressed={rule === r.id} onClick={() => chooseRule(r.id)}>
                {r.label}{counts[r.id] != null && <span className="vt-count">{counts[r.id]}</span>}
              </button>
            ))}
          </div>

          {rule === 'results' && (positional ? (
            <div className="vt-card vt-stack" style={{ gap: 18 }}>
              <RuleHead
                paper={false} title="Results buys" evidence="moderate" asOf={positional.asOf} onEvidence={toEvidence}
                buy="The session after the signal, after 3 pm" stop={`None in the tested rule. Optional: ${LOSS_LIMIT_PCT}% below your buy price`} sell={`On session ${positional.holdSessions}, about three months later`}
              />
              <Tally open={positional.open.length} tally={positional.tally} />

              <Sub>Buy next session</Sub>
              {positional.fresh.length === 0
                ? <Empty>No new signal at the last close. They come in results season, a few a week.</Empty>
                : (
                  <div className="vt-cards">
                    {positional.fresh.map((r: PositionalRow) => {
                      const price = r.lastPrice ?? r.signalClose
                      return (
                        <BuyCard key={r.symbol + r.signalDate} symbol={r.symbol} paper={false} amount={positionAmount} price={price} caution={cautions[r.symbol]}
                          about={<>Up {r.jumpPct}% over two sessions around results, on {r.turnoverRatio} times its usual turnover. Signal on {day(r.signalDate)}.</>}>
                          <Line label="Strength">Over 12 months: <b>{strengthLabel(r.strengthRank)}</b> of the 750 most traded stocks</Line>
                          <Line label="Stop">None in the tested rule. Optional loss limit <b>{rupees(price ? price * (1 - LOSS_LIMIT_PCT / 100) : null)}</b></Line>
                          <Line label="Guide"><GuidePrices g={resultsGuide(price, r.strengthRank)} /></Line>
                          <Line label="Dips">A normal trade fell to about <b>{rupees(typicalLow(price, 'results'))}</b> at some point and still worked</Line>
                          <Line label="Sell">Through the day on session <b>{positional.holdSessions}</b>, about <b>{r.exitAbout && day(r.exitAbout)}</b></Line>
                        </BuyCard>
                      )
                    })}
                  </div>
                )}
              {positional.skippedWeak.length > 0 && (
                <Empty>Not bought: {positional.skippedWeak.map(r => r.symbol).join(', ')}. They jumped on results but are in the bottom fifth on 12-month strength.</Empty>
              )}

              <Sub>Open positions ({positional.open.length})</Sub>
              {positional.open.length === 0 ? <Empty>None open.</Empty> : (
                <Table
                  head={['Stock', '12-month strength', 'Bought', 'At', 'Now', 'Move', 'Optional loss limit', 'Sessions held', 'Sell about']} numeric={[3, 4, 6, 7]}
                  keys={positional.open.map(r => r.symbol + r.signalDate)}
                  rows={positional.open.map(r => [
                    <span key="s"><b>{r.symbol}</b><CautionNote caution={cautions[r.symbol]} /></span>,
                    isWeak(r.strengthRank) ? <span className="vt-tag vt-tag-paper">Bottom fifth: weak</span> : r.strengthRank == null ? '' : strengthLabel(r.strengthRank),
                    r.entryDate && day(r.entryDate), rupees(r.entryPrice), rupees(r.lastPrice), <Move key="m" pct={r.movePct} />,
                    <span key="l">{r.entryPrice ? rupees(r.entryPrice * (1 - LOSS_LIMIT_PCT / 100)) : ''}{r.movePct != null && r.movePct <= -LOSS_LIMIT_PCT && <> <span className="vt-tag vt-tag-paper">Below</span></>}</span>,
                    `${r.sessionsHeld} of ${positional.holdSessions}`,
                    r.sessionsHeld != null && r.sessionsHeld >= positional.holdSessions - 1 ? sellTag('SELL next session') : r.exitAbout && day(r.exitAbout),
                  ])}
                />
              )}
              <ClosedTrades rows={positional.closed} />
              <More summary="More about this rule">
                A stock that rises 8% or more around its results, on three times its usual turnover, went on to beat the average stock by
                about 3.7% over the next {positional.holdSessions} sessions (2011 to 2026, after costs). The rule runs on the 750 most traded
                stocks. Run as a book on those it made 24% to 29% a year depending on the settings, with falls of about 50%. On the 500 most
                traded alone it made 11% to 23%. It moves with the Monthly Plan, so it is not a separate source of return. The rule earned
                nothing on stocks in the bottom fifth on 12-month strength, so those are not bought. When there are more signals than money,
                take the strongest first. <b>Buying:</b> shares tend to close below their average price for the day, and in testing buying in
                the last half hour added about 0.7% a trade. The paper book uses the closing price. <b>Selling:</b> spread through session{' '}
                {positional.holdSessions}. The paper book uses that day&apos;s average price. <b>Stop:</b> a 15% stop cut the worst fall from
                52% to 38% and the return from about 30% a year to 24%.
                {positional.open.some(r => isWeak(r.strengthRank)) && ' Positions marked weak were opened before the strength check was added. The rule would not buy them now.'}
                {' '}{positional.prices === 'live' ? 'Prices are live.' : 'Prices are the last close.'}
              </More>
            </div>
          ) : <div className="vt-card vt-muted">{positional === undefined ? 'Loading…' : 'Results buys could not be loaded.'}</div>)}

          {rule === 'dividends' && (dividends ? (
            <div className="vt-card vt-stack" style={{ gap: 18 }}>
              <RuleHead
                paper title="Dividend buys" evidence="weak at today's notice" asOf={dividends.asOf} onEvidence={toEvidence}
                buy="The session after a big dividend is listed, after 3 pm" stop="None in the tested rule" sell="The last session before the dividend date, after 3 pm"
              />
              <Tally open={dividends.open.length} tally={dividends.tally} />
              <Sub>Buy next session</Sub>
              {dividends.fresh.length === 0 ? <Empty>No big dividend listed at the last close.</Empty> : (
                <div className="vt-cards">
                  {dividends.fresh.map((r: DividendRow) => {
                    const price = r.lastPrice ?? r.signalClose
                    return (
                      <BuyCard key={r.symbol + r.signalDate} symbol={r.symbol} paper amount={positionAmount} price={price}
                        about={<>Dividend of {rupees(r.amount)} a share on {day(r.exDate)}, {r.yieldPct}% of the price. Listed on {day(r.signalDate)}.</>}>
                        <Line label="Stop">None in the tested rule</Line>
                        <Line label="Guide"><GuidePrices g={dividendGuide(price)} /></Line>
                        <Line label="Sell">In the last half hour of <b>{day(r.sellOn)}</b>, the last session before the dividend date</Line>
                      </BuyCard>
                    )
                  })}
                </div>
              )}
              <Sub>Open positions ({dividends.open.length})</Sub>
              {dividends.open.length === 0 ? <Empty>None open.</Empty> : (
                <Table
                  head={['Stock', 'Dividend', 'Bought', 'At', 'Now', 'Move', 'Dividend date', 'Sell on']} numeric={[3, 4]} keys={dividends.open.map(r => r.symbol + r.signalDate)}
                  rows={dividends.open.map(r => [
                    <b key="s">{r.symbol}</b>, `${rupees(r.amount)} (${r.yieldPct}%)`, r.entryDate && day(r.entryDate), rupees(r.entryPrice), rupees(r.lastPrice), <Move key="m" pct={r.movePct} />,
                    day(r.exDate), r.sellOn <= today ? sellTag('SELL today, last half hour') : day(r.sellOn),
                  ])}
                />
              )}
              <ClosedTrades rows={dividends.closed} />
              <More summary="More about this rule">
                When a dividend worth 2% or more of the share price is listed, the stock has tended to rise into the dividend date. Bought the
                next session and sold the day before the date, it beat the average stock by 2.0% for dividends of 2% to 4% and by 3.3% for
                bigger ones (1,342 trades among the 750 most traded stocks, 2011 to 2026, after costs). But the gain depends on the notice NSE
                gives. It used to list dividends about 12 sessions ahead and now lists them about 3 ahead. With 3 to 5 sessions of notice the
                gain was about 1%, and about 0.5% since 2023. Holding past the dividend date to collect the dividend lost money after tax, so
                the rule sells before it. Most signals come in July to September. The paper book uses closing prices and takes off 0.45% for costs.
              </More>
            </div>
          ) : <div className="vt-card vt-muted">{dividends === undefined ? 'Loading…' : 'Dividend buys could not be loaded.'}</div>)}

          {rule === 'splits' && (splits ? (
            <div className="vt-card vt-stack" style={{ gap: 18 }}>
              <RuleHead
                paper title="Split buys" evidence="early" asOf={splits.asOf} onEvidence={toEvidence}
                buy="The session after a split date is listed, after 3 pm" stop="None in the tested rule" sell="The last session before the split, after 3 pm"
              />
              <Tally open={splits.open.length} tally={splits.tally} />
              <Sub>Buy next session</Sub>
              {splits.fresh.length === 0 ? <Empty>No new split listed at the last close. They come about once or twice a month.</Empty> : (
                <div className="vt-cards">
                  {splits.fresh.map((r: SplitRow) => {
                    const price = r.lastPrice ?? r.signalClose
                    return (
                      <BuyCard key={r.symbol + r.signalDate} symbol={r.symbol} paper amount={positionAmount} price={price}
                        about={<>Share split on {day(r.exDate)}: {r.split}. Listed on {day(r.signalDate)}.</>}>
                        <Line label="Stop">None in the tested rule</Line>
                        <Line label="Guide"><GuidePrices g={splitGuide(price)} /></Line>
                        <Line label="Sell">In the last half hour of <b>{day(r.sellOn)}</b>, the last session before the split</Line>
                      </BuyCard>
                    )
                  })}
                </div>
              )}
              <Sub>Open positions ({splits.open.length})</Sub>
              {splits.open.length === 0 ? <Empty>None open.</Empty> : (
                <Table
                  head={['Stock', 'Split', 'Bought', 'At', 'Now', 'Move', 'Split date', 'Sell on']} numeric={[3, 4]} keys={splits.open.map(r => r.symbol + r.signalDate)}
                  rows={splits.open.map(r => [
                    <b key="s">{r.symbol}</b>, r.split, r.entryDate && day(r.entryDate), rupees(r.entryPrice), rupees(r.lastPrice), <Move key="m" pct={r.movePct} />,
                    day(r.exDate), r.sellOn <= today ? sellTag('SELL today, last half hour') : day(r.sellOn),
                  ])}
                />
              )}
              <ClosedTrades rows={splits.closed} />
              <More summary="More about this rule">
                When a company&apos;s share split date is listed, the stock has tended to rise until the split. Bought the next session and sold
                the day before the split, it beat the average stock by about 2.1% in about 8 sessions, after costs (231 splits among the 750
                most traded stocks, 2011 to 2026, better in all three periods tested). Just over half the trades made money and the worst lost
                19%. That is about 15 trades a year, which is a small sample, so this is tracked on paper before it is trusted. After a split
                the stock has tended to lag, so the rule sells before it. The paper book uses closing prices and takes off 0.45% for costs.
              </More>
            </div>
          ) : <div className="vt-card vt-muted">{splits === undefined ? 'Loading…' : 'Split buys could not be loaded.'}</div>)}

          {rule === 'listings' && (listings ? (
            <div className="vt-card vt-stack" style={{ gap: 18 }}>
              <RuleHead
                paper title="New listings" evidence="warning good, buy weak" asOf={listings.asOf} onEvidence={toEvidence}
                buy="On paper: the fourth session from the 30-day date, after 3 pm" stop="None in the tested rule" sell={`${listings.holdSessions} sessions after the buy, after 3 pm`}
              />
              <Sub>Do not buy now ({listings.avoid.length})</Sub>
              {listings.avoid.length === 0 ? <Empty>No new listing is near a lock-in date.</Empty> : (
                <Table
                  head={['Stock', 'Listed', 'Early investors can sell from', 'What to do']} keys={listings.avoid.map(a => a.symbol + a.days)}
                  rows={listings.avoid.map(a => [
                    <span key="s"><b>{a.symbol}</b>{a.name && <span className="vt-muted"> {a.name}</span>}</span>, day(a.listedOn), `${day(a.lockDate)} (${a.days} days)`,
                    a.phase === 'now' ? sellTag(`Do not buy before ${day(a.lockDate)}`) : <span title={listingWarningText(a)}>The weak week starts soon</span>,
                  ])}
                />
              )}
              <Sub>Paper trade after the 30-day date</Sub>
              <Tally open={listings.open.length} tally={listings.tally} />
              {listings.fresh.length === 0 ? <Empty>No new listing gave a signal at the last close.</Empty> : (
                <div className="vt-cards">
                  {listings.fresh.map((r: ListingRow) => {
                    const price = r.lastPrice ?? r.signalClose
                    return (
                      <BuyCard key={r.symbol + r.signalDate} symbol={r.symbol} paper amount={positionAmount} price={price}
                        about={<>{r.name ? `${r.name}. ` : ''}Listed on {day(r.listedOn)}. Early investors could sell from {day(r.lockDate)}.</>}>
                        <Line label="Stop">None in the tested rule</Line>
                        <Line label="Guide"><GuidePrices g={listingGuide(price)} /></Line>
                        <Line label="Sell">In the last half hour <b>{listings.holdSessions}</b> sessions after the buy, about <b>{day(r.sellAbout)}</b></Line>
                      </BuyCard>
                    )
                  })}
                </div>
              )}
              <Sub>Open positions ({listings.open.length})</Sub>
              {listings.open.length === 0 ? <Empty>None open.</Empty> : (
                <Table
                  head={['Stock', 'Listed', 'Bought', 'At', 'Now', 'Move', 'Sessions held', 'Sell about']} numeric={[3, 4, 6]} keys={listings.open.map(r => r.symbol + r.signalDate)}
                  rows={listings.open.map(r => [
                    <b key="s">{r.symbol}</b>, day(r.listedOn), r.entryDate && day(r.entryDate), rupees(r.entryPrice), rupees(r.lastPrice), <Move key="m" pct={r.movePct} />,
                    `${r.sessionsHeld ?? ''} of ${listings.holdSessions}`,
                    r.sessionsHeld != null && r.sessionsHeld >= listings.holdSessions - 1 ? sellTag('SELL next session, last half hour') : day(r.sellAbout),
                  ])}
                />
              )}
              <ClosedTrades rows={listings.closed} />
              <More summary="More about this rule">
                Early investors in a new listing may first sell about 30 and 90 days after it lists. In testing on 543 listings since 2011,
                the stock lagged the average stock by about 1.6% in the 5 sessions before each of those dates, in every period tested. So a
                new listing is best left alone in the week before them. A company listed through a demerger has no such dates, and the app
                cannot tell these apart yet. <b>The paper buy:</b> bought 3 sessions after the 30-day date and sold {listings.holdSessions}{' '}
                sessions later, a new listing beat the average stock by about 2.3% after costs. But only 52% of trades made money and the
                middle trade made 0.8%. The average comes from a few big winners, and there was almost no gain in 2020 to 2022. Only listings
                with ₹20 crore or more traded on the first day count. The paper book uses closing prices and takes off 0.45% for costs.
              </More>
            </div>
          ) : <div className="vt-card vt-muted">{listings === undefined ? 'Loading…' : 'New listings could not be loaded.'}</div>)}

          {rule === 'day' && (
            <div className="vt-card vt-stack" style={{ gap: 18 }}>
              <RuleHead
                paper title="Day trades" evidence="modest, fading" onEvidence={toEvidence}
                buy="Sell short at 09:20 at the market price" stop="3% above your sell price" sell="Buy back at 15:15 the same day"
              />
              {dayView.signals.length === 0
                ? <Empty>No day-trade signal for today or the next session. Most days have none. New ones are worked out after 8:30 pm.</Empty>
                : <div className="vt-cards">{dayView.signals.map(s => <DayTradeCard key={`${s.signal}-${s.symbol}-${s.tradeDate}`} s={s} amount={amount} today={today} />)}</div>}
              <More summary="More about this rule">
                These shorts made about 0.2% to 0.3% a trade after costs over 2015 to 2026, and have been weak since 2025. Keep the amount
                small. Short selling within the day needs an intraday (MIS) order, and your broker may not allow it on every stock.{' '}
                {dayView.prices === 'live' ? `Prices are live as of ${dayView.at.slice(11)}.` : 'Zerodha is not connected, so prices are the last close and trades in progress cannot be followed.'}
              </More>
            </div>
          )}

          {rule === 'plan' && (
            <div className="vt-card vt-stack" style={{ gap: 18 }}>
              {monthly === undefined && <Empty>Loading the Monthly Plan orders…</Empty>}
              {monthly === null && <Empty>The Monthly Plan orders could not be loaded. Open the Monthly Plan page to see them.</Empty>}
              {monthly && (
                <>
                  <RuleHead
                    paper={false} title={`Monthly Plan orders (${monthly.modeLabel})`} evidence="the strongest we have" asOf={monthly.asOf} onEvidence={toEvidence}
                    buy="Any time in market hours, sells first" stop="None. The plan holds through falls" sell={`At a month end, when a stock falls below rank ${monthly.exitRank}`}
                  />
                  {monthly.blocked && <div className="vt-note">{monthly.blocked}</div>}
                  {monthly.orders.length === 0
                    ? <Empty>No orders now. The book already matches this month&apos;s plan. The next review is after the month&apos;s last trading day.</Empty>
                    : (
                      <Table
                        head={['Action', 'Stock', 'Shares', 'Price', 'Value', 'Why']} numeric={[2, 3, 4]} keys={[...sells, ...buys].map(o => `${o.side}-${o.symbol}`)}
                        rows={[...sells, ...buys].map(o => [
                          <SideTag key="a" side={o.side} />, <span key="s"><b>{o.symbol}</b><CautionNote caution={cautions[o.symbol]} /></span>, o.qty, rupees(o.price), rupees(o.value, 0),
                          <span key="w" style={{ whiteSpace: 'normal' }}>{o.why}</span>,
                        ])}
                      />
                    )}
                  <div className="vt-muted vt-small">{monthly.prices === 'live' ? 'Prices are live.' : 'Prices are the last close.'}</div>
                  <div><button className="vt-btn" onClick={() => setActiveTab('plan')}>Open the Monthly Plan to record these in the paper book</button></div>
                </>
              )}
            </div>
          )}
        </section>
      )}

      <div className="vt-muted vt-small">
        Swing trades, breakouts, gap trades and filing-based trades are not here because they lost money after costs when tested. A signal
        appears on this page only when its rule has made money in testing.
      </div>
    </div>
  )
}
