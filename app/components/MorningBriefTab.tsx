'use client'

/**
 * Morning news: the last trading day in a few lines, company news since the
 * close (the reader's stocks first), then movers, sectors and world markets.
 * It reports what happened. It does not say what to do.
 */

import React, { useEffect, useState } from 'react'
import type { Premarket } from '@/lib/brief/premarket'
import type { Brief, Mover } from '@/lib/brief/core'
import { CATEGORY_LABEL, type FilingCategory } from '@/lib/filings/categories'
import { plainWords } from '@/lib/today/plain'
import { More, Move, Table, signedPct } from './vt'

const num = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 })

/** A summary line from the server in everyday words. The line about long-run averages is left out. */
const plain = (line: string) => plainWords(line)
  .replace(/\s*\d+% are above both their 50-day and 200-day averages\./, '')
  .replace(/in your \w+ book/, 'in your practice account')
  .replace(/has a new filing/, 'has news')
  .replace(/have new filings/, 'have news')
  .replace(/ on average\)/, ')')

const VIEWS = [
  { id: 'rises', label: 'Biggest rises' },
  { id: 'falls', label: 'Biggest falls' },
  { id: 'sectors', label: 'Sectors' },
  { id: 'world', label: 'World markets overnight' },
  { id: 'mine', label: 'Your stocks' },
] as const
type ViewId = (typeof VIEWS)[number]['id']

function Movers({ rows }: { rows: Mover[] }) {
  if (rows.length === 0) return <div className="vt-muted">None.</div>
  return (
    <Table
      head={['Stock', 'Price', 'Day', 'Week']} numeric={[1]} keys={rows.map(m => m.symbol)} limit={5}
      rows={rows.map(m => [<b key="s">{m.symbol}</b>, num(m.close), <Move key="d" pct={m.dayPct} digits={2} />, <Move key="w" pct={m.weekPct} />])}
    />
  )
}

type Filing = Brief['filings'][number]

function News({ rows }: { rows: Filing[] }) {
  return (
    <div className="vt-line-list">
      {rows.map(f => (
        <div key={f.url + f.publishedAt}>
          <b>{f.symbol}</b> <span className="vt-muted vt-small">{CATEGORY_LABEL[f.category as FilingCategory] ?? f.category}</span>
          <div className="vt-soft" style={{ fontSize: 14 }}>{f.text.slice(0, 140)}{f.text.length > 140 ? '…' : ''} <a href={f.url} target="_blank" rel="noreferrer">Open</a></div>
        </div>
      ))}
    </div>
  )
}

function PremarketCard() {
  const [data, setData] = useState<Premarket | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    fetch('/api/brief/premarket')
      .then(res => res.json())
      .then(json => { if (json.success) setData(json.premarket); else setFailed(true) })
      .catch(() => setFailed(true))
  }, [])

  return (
    <section className="vt-card vt-stack">
      <h2 className="vt-h3">World markets overnight</h2>
      {failed && <div className="vt-muted">Could not load the overnight numbers. Try again later.</div>}
      {!data && !failed && <div className="loading">Loading the overnight numbers…</div>}
      {data && (
        <>
          <div className="vt-muted vt-small">The Indian market opens with these moves already counted. They do not tell you what to buy.</div>
          <Table
            head={['Market', 'Move', 'Now']} numeric={[2]} keys={data.markets.map(m => m.key)} limit={5}
            rows={data.markets.map(m => [m.label, <Move key="m" pct={m.pct} digits={2} />, num(m.last)])}
          />
          {data.crudeNote && <div className="vt-soft">{plainWords(data.crudeNote)}</div>}
          <More summary="More">
            <div className="vt-stack" style={{ gap: 6 }}>
              {data.impliedNiftyGapPct != null && <div>After a US move like this, NIFTY has usually opened about {signedPct(data.impliedNiftyGapPct)}. This is a rough average.</div>}
              {data.adrs.length > 0 && (
                <div>
                  Indian shares that also trade in the US, overnight:{' '}
                  {data.adrs.map((a, i) => <span key={a.symbol}>{i > 0 ? ', ' : ''}{a.symbol} <Move pct={a.adrPct} /></span>)}.
                </div>
              )}
              {data.closed.length > 0 && <div>Closed, so no new number: {data.closed.join(', ')}.</div>}
              {data.missing.length > 0 && <div>Not available right now: {data.missing.join(', ')}.</div>}
              <div>Numbers are from Yahoo Finance.</div>
            </div>
          </More>
        </>
      )}
    </section>
  )
}

export default function MorningBriefTab() {
  const [brief, setBrief] = useState<Brief | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<ViewId>('rises')

  useEffect(() => {
    fetch('/api/brief')
      .then(async res => {
        if (res.status === 401) { window.location.href = '/login'; return }
        const json = await res.json()
        if (!json.success) throw new Error(json.error || 'Could not load the news')
        setBrief(json.brief)
      })
      .catch(e => setError(e.message))
  }, [])

  const mine = brief?.filings.filter(f => f.held) ?? []
  const others = brief?.filings.filter(f => !f.held) ?? []
  const views = VIEWS.filter(v => v.id !== 'mine' || (brief?.book.length ?? 0) > 0)

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Morning news</h1>
        <div className="vt-muted">What happened in the market since yesterday. Info only.</div>
      </section>

      {error && <div className="error">{error}</div>}
      {!brief && !error && <div className="loading">Getting the news…</div>}

      {brief && (
        <>
          <section className="vt-card vt-stack" style={{ gap: 8 }}>
            <h2 className="vt-eyebrow">In short</h2>
            <div className="vt-line-list">
              {brief.summary.map(line => <div key={line}>{plain(line)}</div>)}
            </div>
          </section>

          <section className="vt-stack">
            <h2 className="vt-eyebrow">News on your stocks</h2>
            <div className="vt-card">
              {!brief.filingsAvailable ? <div className="vt-muted">Company news is not set up yet.</div>
                : mine.length === 0 ? <div className="vt-muted">No news on your stocks since the market closed.</div>
                : <News rows={mine} />}
            </div>
          </section>

          {brief.filingsAvailable && (
            <section className="vt-stack">
              <h2 className="vt-eyebrow">Other company news</h2>
              <div className="vt-card vt-stack">
                {others.length === 0 ? <div className="vt-muted">No other company news since the market closed.</div> : <News rows={others.slice(0, 5)} />}
                {others.length > 5 && (
                  <More summary={`${others.length - 5} more`}>
                    <News rows={others.slice(5)} />
                  </More>
                )}
              </div>
            </section>
          )}

          <div className="vt-chips">
            {views.map(v => <button key={v.id} className="vt-chip" aria-pressed={view === v.id} onClick={() => setView(v.id)}>{v.label}</button>)}
          </div>

          {view === 'rises' && <section className="vt-card vt-stack"><h2 className="vt-h3">Biggest rises</h2><Movers rows={brief.gainers} /></section>}
          {view === 'falls' && <section className="vt-card vt-stack"><h2 className="vt-h3">Biggest falls</h2><Movers rows={brief.losers} /></section>}
          {view === 'mine' && <section className="vt-card vt-stack"><h2 className="vt-h3">Your practice account stocks</h2><Movers rows={brief.book} /></section>}
          {view === 'sectors' && (
            <section className="vt-card vt-stack">
              <h2 className="vt-h3">Sectors</h2>
              <Table
                head={['Sector', 'Day', 'Week', 'Stocks up']} numeric={[3]} keys={brief.sectors.map(s => s.sector)} limit={5}
                rows={brief.sectors.map(s => [<b key="s">{s.sector}</b>, <Move key="d" pct={s.dayPct} digits={2} />, <Move key="w" pct={s.weekPct} />, `${s.rising} of ${s.stocks}`])}
              />
            </section>
          )}
          {view === 'world' && <PremarketCard />}
        </>
      )}
    </div>
  )
}
