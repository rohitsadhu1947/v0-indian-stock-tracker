'use client'

/**
 * Check a stock: how risky any NSE or BSE stock is, in a few plain figures.
 * Good signs and warning signs come from the price history. It never says
 * buy or sell.
 */

import React, { useState } from 'react'
import type { StockCheckResult, CheckItem } from '@/lib/stock-check'
import { UNIVERSE_SYMBOLS } from '@/lib/portfolio/universe'
import { plainWords } from '@/lib/today/plain'
import { More, Stat, shortDay } from './vt'

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`

const SURE: Record<CheckItem['evidence'], string> = { strong: 'Very sure', moderate: 'Fairly sure', weak: 'Not sure' }

/** The fact in one plain line. */
function fact(c: CheckItem): string {
  const t = c.title
  const swing = t.match(/^Volatility (\d+)% a year(?: \(([\d.]+)x)?/)
  if (swing) return `Swings about ${swing[1]}% a year${swing[2] ? `, ${swing[2]} times a typical stock` : ''}`
  const rise = t.match(/^12-month momentum ([+-])(\d+)%: ranks above (\d+)%/)
  if (rise) return `${rise[1] === '+' ? 'Up' : 'Down'} ${rise[2]}% in 12 months. Ahead of ${rise[3]}% of big stocks`
  const drop = t.match(/^(\d+)% below its 52-week high; worst fall this year (\d+)%/)
  if (drop) return `${drop[1]}% below its 1-year high. Biggest drop this year: ${drop[2]}%`
  const traded = t.match(/^Trades about ₹([\d.]+) Cr a day/)
  if (traded) return `About ₹${traded[1]} crore traded a day`
  if (c.id === 'trend') return t.replace(' (average still falling)', ', but the average is falling').replace(' (average falling)', ', and the average is falling').replace(' (average rising)', ', and the average is rising').replace('200-day average', '200-day average price')
  if (c.id === 'index') return 'Not one of the 500 biggest stocks'
  return plainWords(t)
}

/** What the fact means, in a few words. */
function meaning(c: CheckItem): string {
  const s = c.severity
  switch (c.id) {
    case 'volatility': return s === 'warning' ? 'A normal month can move it 15 to 20% either way.' : s === 'caution' ? 'Expect big swings.' : 'Normal for Indian stocks.'
    case 'liquidity': return s === 'warning' ? 'Few shares trade. Selling in a hurry can cost you several percent.' : s === 'caution' ? 'Fine for small amounts only.' : 'Easy to buy and sell.'
    case 'penny': return 'Very cheap shares jump around on small orders.'
    case 'momentum': return s === 'positive' ? 'In the top fifth. In India this has not beaten the market since 2020.' : s === 'caution' ? 'In the bottom fifth. It has been falling for a year.' : 'Middle of the pack.'
    case 'trend': return s === 'caution' ? 'Falling trend. We could not confirm this predicts anything.' : s === 'positive' ? 'Rising trend. A weak sign by itself.' : 'Mixed trend.'
    case 'drawdown': return s === 'caution' ? 'A deep fall can mean real trouble. Read the news first.' : ''
    case 'index': return 'Smaller company. Often harder to sell.'
    default: return plainWords(c.detail)
  }
}

function Signs({ title, items, empty }: { title: string; items: CheckItem[]; empty: string }) {
  return (
    <section className="vt-stack" style={{ gap: 8 }}>
      <h2 className="vt-eyebrow">{title}</h2>
      <div className="vt-card vt-line-list">
        {items.length ? items.map(c => (
          <div key={c.id}>
            <div>{fact(c)}</div>
            {meaning(c) && <div className="vt-muted vt-small">{meaning(c)}</div>}
          </div>
        )) : <div className="vt-muted">{empty}</div>}
      </div>
    </section>
  )
}

export default function StockCheckTab() {
  const [symbol, setSymbol] = useState('')
  const [capital, setCapital] = useState(300000)
  const [maxLossPct, setMaxLossPct] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<StockCheckResult | null>(null)
  const [source, setSource] = useState<string>('')
  const [exchange, setExchange] = useState<string>('NSE')

  const run = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const s = symbol.trim().toUpperCase()
    if (!s) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/stock-check?symbol=${encodeURIComponent(s)}&capital=${capital}&maxLossPct=${maxLossPct}`)
      if (res.status === 401) { window.location.href = '/login'; return }
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Could not check this stock.')
      setResult(json.result)
      setSource(json.source)
      setExchange(json.exchange || 'NSE')
    } catch (err: any) {
      setResult(null)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const good = result ? result.checks.filter(c => c.severity === 'positive') : []
  const bad = result ? result.checks.filter(c => c.severity === 'warning' || c.severity === 'caution') : []
  const other = result ? result.checks.filter(c => c.severity === 'info') : []
  const z = result?.sizing
  const drop = result?.metrics.maxDrawdown1yPct

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Check a stock</h1>
        <div className="vt-soft">Type a stock. See how risky it is before you buy.</div>
        <div className="vt-muted vt-small">Info only. It never says buy or sell.</div>
      </section>

      <form onSubmit={run} className="vt-card" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="vt-field" style={{ flex: '1 1 180px' }}>Stock name
          <input
            style={{ width: '100%' }}
            value={symbol}
            onChange={e => setSymbol(e.target.value.toUpperCase())}
            placeholder="RELIANCE"
            list="stock-check-symbols"
            autoCapitalize="characters"
            aria-label="Stock name"
          />
          <datalist id="stock-check-symbols">
            {UNIVERSE_SYMBOLS.map(s => <option key={s} value={s} />)}
          </datalist>
        </label>
        <label className="vt-field" style={{ flex: '1 1 140px' }}>Money you have (₹)
          <input
            style={{ width: '100%' }}
            type="number"
            min={10000}
            step={10000}
            value={capital}
            onChange={e => setCapital(Math.max(10000, Number(e.target.value) || 10000))}
            aria-label="Money you have, in rupees"
          />
        </label>
        <label className="vt-field" style={{ flex: '1 1 160px' }}>Most you are willing to lose (%)
          <select style={{ width: '100%' }} value={maxLossPct} onChange={e => setMaxLossPct(Number(e.target.value))} aria-label="Most you are willing to lose, as a percent of your money">
            <option value={0.5}>0.5%</option>
            <option value={1}>1%</option>
            <option value={2}>2%</option>
          </select>
        </label>
        <button type="submit" className="vt-btn-primary" disabled={loading || !symbol.trim()}>
          {loading ? 'Checking…' : 'Check'}
        </button>
      </form>

      {error && <div className="error">{error}</div>}

      {result && z && (
        <>
          <section className="vt-card vt-stack">
            <div>
              <h2 className="vt-h3">{result.symbol}</h2>
              {result.context.inMomentumBook && <div className="vt-muted vt-small">It is on this month&apos;s monthly list.</div>}
            </div>
            <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <Stat label="Price" value={`₹${result.lastClose.toLocaleString('en-IN')}`} note={`on ${shortDay(result.asOf)}`} />
              <Stat label="How much it swings" value={z.typicalMonthMovePct != null ? `${z.typicalMonthMovePct.toFixed(0)}%` : 'n/a'} note="up or down in a normal month" />
              <Stat label="Biggest drop this year" value={drop != null ? `${Math.abs(drop).toFixed(0)}%` : 'n/a'} tone={drop != null ? 'vt-down' : undefined} />
              <Stat label="Most to put in" value={z.maxPositionValue != null ? inr(z.maxPositionValue) : 'n/a'} note={z.maxPositionValue != null ? `to lose at most ${inr(z.maxLossAmount)}` : undefined} />
            </div>
            {z.maxPositionValue == null && <div className="vt-soft">Not enough price history to judge. Treat it as high risk.</div>}
          </section>

          <div className="vt-grid-2" style={{ alignItems: 'start' }}>
            <Signs title="Good signs" items={good} empty="None found." />
            <Signs title="Warning signs" items={bad} empty="None found." />
          </div>

          <More summary="More">
            <div className="vt-stack" style={{ gap: 12 }}>
              {z.maxPositionValue != null && (
                <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
                  <Stat label="You could lose" value={inr(z.maxLossAmount)} note={`${z.maxLossPct}% of ${inr(z.capital)}`} />
                  <Stat label="This assumes you sell at" value={`${z.suggestedStopPct!.toFixed(1)}% down`} note={`about ${inr(result.lastClose * (1 - z.suggestedStopPct! / 100))}`} />
                  <Stat label="If you never sell early" value={inr(z.noStopPositionValue!)} note="most to put in" />
                </div>
              )}
              {z.maxPositionValue != null && (
                <div>
                  Put in more and a normal fall costs more than you chose.
                  {z.suggestedStopPct! >= 15 && ' This stock swings a lot, so the amount is small.'}
                </div>
              )}
              {other.length > 0 && (
                <div className="vt-stack" style={{ gap: 4 }}>
                  <b>Other facts</b>
                  {other.map(c => <div key={c.id}>{fact(c)}{meaning(c) ? `. ${meaning(c)}` : ''}</div>)}
                </div>
              )}
              <div className="vt-stack" style={{ gap: 4 }}>
                <b>How sure we are</b>
                {result.checks.map(c => <div key={c.id}>{SURE[c.evidence]}: {fact(c)}</div>)}
              </div>
              <div>
                {[result.context.industry, exchange, source === 'broker' ? 'Price from Kite' : 'Saved prices'].filter(Boolean).join(' · ')}.
                This only looks at the price. Read the company&apos;s news yourself.
              </div>
            </div>
          </More>
        </>
      )}
    </div>
  )
}
