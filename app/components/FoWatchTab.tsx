'use client'

/**
 * Day-trade watch: two F&O day-trade signals tracked every evening without
 * placing orders, so their live results can be compared with the backtest.
 */

import React, { useEffect, useMemo, useState } from 'react'
import type { FoWatchView, PaperTradeRow } from '@/lib/fo-watch/service'
import type { WatchSignal } from '@/lib/fo-watch/core'
import { More, Move, RuleTag, Stat, Table, dayWithYear as day, signedPct, toneOf } from './vt'

const signed = (n: number | null | undefined) => (n == null ? '' : signedPct(n, 2))
const price = (n: number | null) => (n == null ? '' : n.toLocaleString('en-IN', { maximumFractionDigits: 2 }))

const STATUS: Record<string, string> = { pending: 'Waiting for prices', 'no-data': 'No prices' }

function reason(t: PaperTradeRow): string {
  if (t.signal === 'ban-entry') return 'New on the ban list'
  return t.detail.callRatio ? `Calls ${t.detail.callRatio}x usual, puts ${t.detail.putRatio}x` : 'Call volume spike'
}

export default function FoWatchTab() {
  const [view, setView] = useState<FoWatchView | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/fo-watch')
      .then(async res => {
        if (res.status === 401) { window.location.href = '/login'; return }
        const json = await res.json()
        if (!json.success) throw new Error(json.error || 'Could not load the paper trades')
        setView(json.view)
      })
      .catch(e => setError(e.message))
  }, [])

  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10)
  const upcoming = useMemo(() => (view?.trades ?? []).filter(t => t.status === 'pending' && t.tradeDate >= today), [view, today])
  const past = useMemo(() => (view?.trades ?? []).filter(t => !(t.status === 'pending' && t.tradeDate >= today)), [view, today])
  const waiting = past.filter(t => t.status === 'pending').length

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 6 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <h1 className="vt-h1">Day-trade record</h1>
          <RuleTag paper />
        </div>
        <div className="vt-muted">Two day-trade signals from F&amp;O data, tracked on paper. The app places no orders.</div>
      </section>

      <section className="vt-card vt-stack">
        <div className="vt-grid-3">
          <Stat label="Sell short" value={<span style={{ fontFamily: 'var(--vt-sans)', fontSize: 14 }}>At 09:20, the session after the signal</span>} />
          <Stat label="Stop" value={<span style={{ fontFamily: 'var(--vt-sans)', fontSize: 14 }}>3% above the sell price</span>} />
          <Stat label="Buy back" value={<span style={{ fontFamily: 'var(--vt-sans)', fontSize: 14 }}>At 15:15 the same day, or earlier at the stop</span>} />
        </div>
        <div className="vt-muted vt-small">Each evening the app lists the stocks that fire a signal. Results are after costs of 0.31% a trade.</div>
        <More summary="Why this is on paper only">
          Over 2015 to 2026 both signals made money after costs in a backtest. Both have been weak lately: the ban list signal lost money
          in 2025 and 2026, and the call volume signal has been flat since 2023. This page records what they do from here, so the
          decision to trade them or drop them rests on live results. A result needs your Zerodha login on or after the trade date, because
          the minute prices come from there.
        </More>
      </section>

      {error && <div className="error">{error}</div>}
      {!view && !error && <div className="loading">Loading the paper trades…</div>}

      {view && (
        <>
          <section className="vt-stack" aria-labelledby="fo-record">
            <h2 id="fo-record" className="vt-eyebrow">The record so far</h2>
            <div className="vt-cards">
              {(Object.keys(view.tallies) as WatchSignal[]).map(signal => {
                const t = view.tallies[signal]
                return (
                  <article key={signal} className="vt-card vt-stack" style={{ gap: 12 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                      <RuleTag paper />
                      <h3 className="vt-h3">{t.label}</h3>
                    </div>
                    <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                      <Stat label="Paper average after costs" value={t.trades ? signed(t.avgNetPct) : 'No trades yet'} tone={t.trades ? toneOf(t.avgNetPct) : undefined} />
                      <Stat label="Backtest average a trade" value={signed(t.backtestNetPct)} tone={toneOf(t.backtestNetPct)} />
                      <Stat label="Made money" value={t.trades ? `${t.wins} of ${t.trades}` : 'n/a'} />
                      <Stat label="Sum of all paper trades" value={t.trades ? signed(t.totalNetPct) : 'n/a'} tone={t.trades ? toneOf(t.totalNetPct) : undefined} />
                    </div>
                    <div className="vt-muted vt-small">
                      {!t.trades && 'The average shows once a trade is priced. '}{t.backtestNote}
                    </div>
                  </article>
                )
              })}
            </div>
          </section>

          <section className="vt-card vt-stack" style={{ gap: 10 }}>
            <h2 className="vt-sub">Next session</h2>
            {upcoming.length === 0
              ? <div className="vt-muted vt-small">No signals for the next session. Most days have none.</div>
              : (
                <Table
                  head={['Trade date', 'Stock', 'Why']} keys={upcoming.map(t => String(t.id))} limit={50}
                  rows={upcoming.map(t => [day(t.tradeDate), <b key="s">{t.symbol}</b>, reason(t)])}
                />
              )}
          </section>

          <section className="vt-card vt-stack" style={{ gap: 10 }}>
            <div>
              <h2 className="vt-sub">Past paper trades</h2>
              <div className="vt-muted vt-small">
                {past.length ? `${past.length} since ${day(view.since!)}.` : 'None yet.'}
                {waiting > 0 && ` ${waiting} waiting for prices: connect Zerodha and they fill in at the next evening update.`}
              </div>
            </div>
            {past.length > 0 && (
              <div className="vt-scroll-x">
                <table className="vt-table">
                  <thead>
                    <tr>{['Trade date', 'Stock', 'Why', 'Sold at 09:20', 'Bought back', 'Before costs', 'After costs'].map(h => <th key={h}>{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {past.map(t => (
                      <tr key={t.id} style={{ whiteSpace: 'nowrap' }}>
                        <td>{day(t.tradeDate)}</td>
                        <td><b>{t.symbol}</b></td>
                        <td>{reason(t)}</td>
                        {t.status === 'done' ? (
                          <>
                            <td className="vt-mono">{price(t.entryPrice)}</td>
                            <td className="vt-mono">{price(t.exitPrice)}{t.stopped && <span className="vt-muted" style={{ fontFamily: 'var(--vt-sans)' }}> at the stop</span>}</td>
                            <td><Move pct={t.grossPct} digits={2} /></td>
                            <td><Move pct={t.netPct} digits={2} /></td>
                          </>
                        ) : <td className="vt-muted" colSpan={4}>{STATUS[t.status] ?? t.status}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
