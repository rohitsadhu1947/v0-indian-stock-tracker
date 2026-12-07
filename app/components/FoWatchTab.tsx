'use client'

/**
 * Day-trade practice: two day-trade ideas followed every evening with pretend
 * money, so their real results can be compared with how they did in the past.
 */

import React, { useEffect, useMemo, useState } from 'react'
import type { FoWatchView, PaperTradeRow } from '@/lib/fo-watch/service'
import type { WatchSignal } from '@/lib/fo-watch/core'
import { More, Move, RuleTag, Stat, Table, dayWithYear as day, shortDay, signedPct, toneOf } from './vt'

const signed = (n: number | null | undefined) => (n == null ? '' : signedPct(n, 2))
const price = (n: number | null) => (n == null ? '' : n.toLocaleString('en-IN', { maximumFractionDigits: 2 }))

const STATUS: Record<string, string> = { pending: 'Waiting for prices', 'no-data': 'No prices' }
const NAME: Record<string, string> = { 'ban-entry': 'Stocks new on the ban list', 'call-volume-spike': 'Stocks with a rush of bets on a rise' }

function reason(t: PaperTradeRow): string {
  if (t.signal === 'ban-entry') return 'New on the ban list'
  return t.detail.callRatio ? `Bets on a rise ${t.detail.callRatio}x the usual` : 'A rush of bets on a rise'
}

export default function FoWatchTab() {
  const [view, setView] = useState<FoWatchView | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/fo-watch')
      .then(async res => {
        if (res.status === 401) { window.location.href = '/login'; return }
        const json = await res.json()
        if (!json.success) throw new Error(json.error || 'Could not load the practice trades')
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
          <h1 className="vt-h1">Day-trade practice</h1>
          <RuleTag paper />
        </div>
        <div className="vt-soft">Two day-trade ideas we follow with pretend money.</div>
        <More summary="How this works">
          <div className="vt-stack" style={{ gap: 4 }}>
            <div>Each evening we list the stocks that fit an idea.</div>
            <div>We sell short at 9:20 am the next trading day.</div>
            <div>We buy back at 3:15 pm, or sooner if the price rises 3%.</div>
            <div>Results are after costs of 0.31% a trade.</div>
            <div>Both ideas made money over 2015 to 2026, but both have been weak lately.</div>
            <div>A result needs your Zerodha login on or after the trade day.</div>
            <div>This app never places orders.</div>
          </div>
        </More>
      </section>

      {error && <div className="error">{error}</div>}
      {!view && !error && <div className="loading">Loading the practice trades…</div>}

      {view && (
        <>
          <section className="vt-cards">
            {(Object.keys(view.tallies) as WatchSignal[]).map(signal => {
              const t = view.tallies[signal]
              return (
                <article key={signal} className="vt-card vt-stack" style={{ gap: 12 }}>
                  <h2 className="vt-h3">{NAME[signal] ?? t.label}</h2>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
                    <Stat label="Practice, a trade" value={t.trades ? signed(t.avgNetPct) : 'None yet'} tone={t.trades ? toneOf(t.avgNetPct) : undefined} />
                    <Stat label="In the past, a trade" value={signed(t.backtestNetPct)} tone={toneOf(t.backtestNetPct)} />
                    <Stat label="Made money" value={t.trades ? `${t.wins} of ${t.trades}` : 'n/a'} />
                    <Stat label="Practice total" value={t.trades ? signed(t.totalNetPct) : 'n/a'} tone={t.trades ? toneOf(t.totalNetPct) : undefined} />
                  </div>
                  <div style={{ fontWeight: 600 }}>{t.backtestNote}</div>
                </article>
              )
            })}
          </section>

          <section className="vt-stack">
            <h2 className="vt-eyebrow">Next trading day</h2>
            <div className="vt-card vt-line-list">
              {upcoming.length === 0
                ? <div className="vt-muted">No practice trades. Most days have none.</div>
                : upcoming.map(t => (
                  <div key={t.id}>
                    <span className="vt-tag vt-tag-sell">SELL SHORT</span> <b>{t.symbol}</b>{' '}
                    <span className="vt-muted">· {shortDay(t.tradeDate)} · {reason(t)}</span>
                  </div>
                ))}
            </div>
          </section>

          <section className="vt-stack">
            <h2 className="vt-eyebrow">Past practice trades</h2>
            <div className="vt-card vt-stack" style={{ gap: 10 }}>
              {past.length === 0 && <div className="vt-muted">None yet.</div>}
              {waiting > 0 && <div className="vt-muted vt-small">{waiting} waiting for prices. Connect Zerodha and they fill in the next evening.</div>}
              {past.length > 0 && (
                <Table
                  head={['Date', 'Stock', 'Why', 'Sold at', 'Bought back', 'Result']} keys={past.map(t => String(t.id))} numeric={[3, 4]} limit={10}
                  rows={past.map(t => t.status === 'done'
                    ? [
                      day(t.tradeDate), <b key="s">{t.symbol}</b>, reason(t), price(t.entryPrice),
                      <span key="x">{price(t.exitPrice)}{t.stopped && <span className="vt-muted" style={{ fontFamily: 'var(--vt-sans)' }}> early</span>}</span>,
                      <Move key="r" pct={t.netPct} digits={2} />,
                    ]
                    : [day(t.tradeDate), <b key="s">{t.symbol}</b>, reason(t), <span key="w" className="vt-muted" style={{ fontFamily: 'var(--vt-sans)' }}>{STATUS[t.status] ?? t.status}</span>, '', ''])}
                />
              )}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
