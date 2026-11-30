'use client'

/**
 * Stock Check: a risk report card for any NSE stock before you trade it.
 * States facts with an evidence rating and turns volatility into a
 * position-size limit. It never says buy or sell.
 */

import React, { useState } from 'react'
import type { StockCheckResult, Severity, Evidence } from '@/lib/stock-check'
import { UNIVERSE_SYMBOLS } from '@/lib/portfolio/universe'
import { More, Stat } from './vt'

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`

const SEVERITY: Record<Severity, { color: string; label: string; tag: string }> = {
  warning: { color: 'var(--vt-down)', label: 'Warning', tag: 'vt-tag vt-tag-sell' },
  caution: { color: 'var(--vt-paper-text)', label: 'Caution', tag: 'vt-tag vt-tag-paper' },
  info: { color: 'var(--vt-link)', label: 'Info', tag: 'vt-tag vt-tag-live' },
  positive: { color: 'var(--vt-up)', label: 'Positive', tag: 'vt-tag vt-tag-buy' },
}
const EVIDENCE: Record<Evidence, string> = {
  strong: 'Strong evidence',
  moderate: 'Moderate evidence',
  weak: 'Weak evidence',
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
      if (!json.success) throw new Error(json.error || 'Check failed')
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

  const counts = result
    ? (['warning', 'caution', 'positive'] as Severity[]).map(s => [s, result.checks.filter(c => c.severity === s).length] as const)
    : []

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Check a stock</h1>
        <div className="vt-muted">
          A risk report for any NSE or BSE stock. It gives facts about the price, shows how much evidence backs each one, and works out
          how big a position fits your risk limit. It is not a tested way to trade and it does not say buy or sell.
        </div>
      </section>

      <form onSubmit={run} className="vt-card" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="vt-field" style={{ flex: '1 1 180px' }}>Symbol (NSE or BSE)
          <input
            style={{ width: '100%' }}
            value={symbol}
            onChange={e => setSymbol(e.target.value.toUpperCase())}
            placeholder="e.g. RELIANCE or SPICEJET"
            list="stock-check-symbols"
            autoCapitalize="characters"
            aria-label="NSE symbol"
          />
          <datalist id="stock-check-symbols">
            {UNIVERSE_SYMBOLS.map(s => <option key={s} value={s} />)}
          </datalist>
        </label>
        <label className="vt-field" style={{ flex: '1 1 140px' }}>Your capital (₹)
          <input
            style={{ width: '100%' }}
            type="number"
            min={10000}
            step={10000}
            value={capital}
            onChange={e => setCapital(Math.max(10000, Number(e.target.value) || 10000))}
            aria-label="Capital in rupees"
          />
        </label>
        <label className="vt-field" style={{ flex: '1 1 160px' }}>Most you will lose on this trade
          <select style={{ width: '100%' }} value={maxLossPct} onChange={e => setMaxLossPct(Number(e.target.value))} aria-label="Maximum loss per trade">
            <option value={0.5}>0.5% of capital</option>
            <option value={1}>1% of capital</option>
            <option value={2}>2% of capital</option>
          </select>
        </label>
        <button type="submit" className="vt-btn-primary" disabled={loading || !symbol.trim()}>
          {loading ? 'Checking…' : 'Check'}
        </button>
      </form>

      {error && <div className="error">{error}</div>}

      {result && (
        <>
          <section className="vt-card vt-stack">
            <div className="vt-stack" style={{ gap: 4 }}>
              <h2 className="vt-h3">{result.symbol} <span className="vt-muted vt-small" style={{ fontWeight: 400 }}>{exchange}</span></h2>
              <div className="vt-muted vt-small">
                {result.context.industry ?? (result.context.inNifty500 ? '' : 'Outside the NIFTY 500')}
                {' · '}<span className="vt-mono">₹{result.lastClose.toLocaleString('en-IN')}</span> on {result.asOf}
                {' · '}{source === 'broker' ? 'live from Kite' : 'stored prices'}
              </div>
              {result.context.inMomentumBook && (
                <div className="vt-small vt-up">In this month&apos;s top 20 momentum ranking (Monthly Plan).</div>
              )}
            </div>
            <div className="vt-grid-3">
              {counts.map(([s, n]) => (
                <Stat key={s} label={`${SEVERITY[s].label}${n === 1 ? '' : 's'}`} value={<span style={{ color: SEVERITY[s].color }}>{n}</span>} />
              ))}
            </div>
          </section>

          <section className="vt-card vt-stack" style={{ gap: 10 }}>
            <h2 className="vt-sub">The facts</h2>
            <div>
              {result.checks.map(c => (
                <div key={c.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--vt-line-soft)' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                    <span className={SEVERITY[c.severity].tag}>{SEVERITY[c.severity].label.toUpperCase()}</span>
                    <span style={{ fontWeight: 600 }}>{c.title}</span>
                    <span className="vt-muted" style={{ fontSize: 12, marginLeft: 'auto', whiteSpace: 'nowrap' }}>{EVIDENCE[c.evidence]}</span>
                  </div>
                  <div className="vt-soft" style={{ fontSize: 14, marginTop: 4 }}>{c.detail}</div>
                </div>
              ))}
            </div>
            <More summary="What the evidence ratings mean">
              Strong: volatility and trading volume persist, so they reliably describe risk. Moderate: documented effects that
              have been weak in India recently. Weak: popular rules our own tests could not confirm.
            </More>
          </section>

          <section className="vt-card vt-stack" style={{ gap: 10 }}>
            <h2 className="vt-sub">How big a position fits your risk limit</h2>
            {result.sizing.maxPositionValue !== null ? (
              <>
                <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                  <Stat label="You accept losing" value={inr(result.sizing.maxLossAmount)} note={`${result.sizing.maxLossPct}% of ${inr(result.sizing.capital)}`} />
                  <Stat label="Stop-loss distance" value={`${result.sizing.suggestedStopPct!.toFixed(1)}% below entry`} note="about 2x this stock's normal 2-week swing" />
                  <Stat label="Largest position with that stop" value={inr(result.sizing.maxPositionValue)} note={`${result.sizing.maxPositionPctOfCapital!.toFixed(0)}% of your capital`} />
                  <Stat label="If you will not use a stop" value={inr(result.sizing.noStopPositionValue!)} note={`a normal month moves it about ${result.sizing.typicalMonthMovePct!.toFixed(0)}%`} />
                </div>
                <div className="vt-muted vt-small">
                  If you buy more than this, a normal move against you costs more than you chose to risk.
                  {result.sizing.suggestedStopPct! >= 15 && ' The stop is wide because this stock swings a lot. That is why the position is small.'}
                </div>
              </>
            ) : (
              <div className="vt-muted vt-small">Not enough history to estimate volatility, so no size can be suggested. Treat it as high risk.</div>
            )}
          </section>

          <div className="vt-muted vt-small">
            Not a buy or sell recommendation. Check the company&apos;s news and results yourself. This report only covers how the price behaves.
          </div>
        </>
      )}
    </div>
  )
}
