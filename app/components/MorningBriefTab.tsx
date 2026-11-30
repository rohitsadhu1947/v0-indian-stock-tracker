'use client'

/**
 * Morning brief: the last session's market, sectors and movers, the user's
 * paper book, and material company filings since the close. Written from
 * our own data. It reports what happened; it does not say what to do.
 */

import React, { useEffect, useState } from 'react'
import type { Premarket } from '@/lib/brief/premarket'
import type { Brief, Mover } from '@/lib/brief/core'
import { CATEGORY_LABEL, type FilingCategory } from '@/lib/filings/categories'
import { More, Move, Stat, Table, signedPct, toneOf } from './vt'

const num = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })

function Movers({ title, rows, extra, limit }: { title: string; rows: Mover[]; extra?: (m: Mover) => React.ReactNode; limit?: number }) {
  return (
    <section className="vt-card vt-stack" style={{ gap: 10 }}>
      <h2 className="vt-sub">{title}</h2>
      {rows.length === 0 ? <div className="vt-muted vt-small">None.</div> : (
        <Table
          head={['Stock', 'Close', 'Day', 'Week', ...(extra ? ['Volume'] : [])]} numeric={[1, 4]} keys={rows.map(m => m.symbol)} limit={limit}
          rows={rows.map(m => [
            <span key="s"><b>{m.symbol}</b><div className="vt-muted" style={{ fontSize: 12 }}>{m.sector}</div></span>,
            num(m.close), <Move key="d" pct={m.dayPct} digits={2} />, <Move key="w" pct={m.weekPct} />,
            ...(extra ? [extra(m)] : []),
          ])}
        />
      )}
    </section>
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

  const date = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

  return (
    <section className="vt-card vt-stack">
      <div className="vt-stack" style={{ gap: 4 }}>
        <h2 className="vt-sub">Before the open: what happened abroad</h2>
        {failed && <div className="vt-muted vt-small">The overnight figures could not be loaded just now.</div>}
        {!data && !failed && <div className="vt-muted vt-small">Loading the overnight figures…</div>}
        {data && (
          <div className="vt-muted vt-small">
            Moves since the Indian close on {date(data.since)}. This shows what to expect at 9:15. It is not a signal: in 15 years of
            data these moves were already in the opening price and said nothing about the rest of the day.
          </div>
        )}
      </div>
      {data && (
        <>
          {data.impliedNiftyGapPct == null && data.closed.includes('S&P 500') && (
            <div className="vt-soft">The US market has not traded since the Indian close, so there is no US move to carry over.</div>
          )}
          {data.impliedNiftyGapPct != null && (
            <div style={{ maxWidth: 360 }}>
              <Stat
                label="Usual NIFTY open after a US move like this" value={`about ${signedPct(data.impliedNiftyGapPct)}`} tone={toneOf(data.impliedNiftyGapPct)}
                note="A rough average: 0.3% for each 1% in the S&P 500"
              />
            </div>
          )}
          <div className="vt-grid-2">
            <Table
              head={['Market', 'Move', 'Last', 'Session']} numeric={[2]} keys={data.markets.map(m => m.key)} limit={30}
              rows={data.markets.map(m => [m.label, <Move key="m" pct={m.pct} digits={2} />, num(m.last), <span key="d" className="vt-muted">{date(m.asOf)}</span>])}
            />
            {data.adrs.length > 0 && (
              <div className="vt-stack" style={{ gap: 8 }}>
                <div className="vt-scroll-x">
                  <table className="vt-table">
                    <thead>
                      <tr>
                        <th>US-listed share</th>
                        <th title="The ADR's move since the last close India had seen">ADR</th>
                        <th title="The ADR's move beyond what the stock already did in India on its last session">Extra</th>
                        <th title="The opening gap that usually goes with that extra move">Usual gap</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.adrs.map(a => (
                        <tr key={a.symbol}>
                          <td style={{ whiteSpace: 'nowrap' }}>{a.symbol}</td>
                          <td><Move pct={a.adrPct} digits={2} /></td>
                          <td><Move pct={a.leadPct} digits={2} /></td>
                          <td><Move pct={a.impliedGapPct} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <More summary="What these columns mean">
                  An ADR is the company&apos;s share listed in the US. ADR: its move since the last close India had seen. Extra: its move beyond
                  what the stock already did in India on its last session. Usual gap: the opening gap that usually goes with that extra move.
                </More>
              </div>
            )}
          </div>
          {data.crudeNote && <div className="vt-soft">{data.crudeNote}</div>}
          <More summary="Where these figures come from">
            Source: Yahoo Finance, read at {new Date(data.fetchedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })}.
            {data.closed.length > 0 && ` No session since the Indian close, usually a holiday there: ${data.closed.join(', ')}.`}
            {data.missing.length > 0 && ` Not available just now: ${data.missing.join(', ')}.`} Crude and gold are futures prices and can jump on the day
            the contract month changes. GIFT Nifty and daily FII buying by stock have no free source.
          </More>
        </>
      )}
    </section>
  )
}

export default function MorningBriefTab() {
  const [brief, setBrief] = useState<Brief | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/brief')
      .then(async res => {
        if (res.status === 401) { window.location.href = '/login'; return }
        const json = await res.json()
        if (!json.success) throw new Error(json.error || 'Could not load the brief')
        setBrief(json.brief)
      })
      .catch(e => setError(e.message))
  }, [])

  const b = brief?.breadth
  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Morning brief</h1>
        <div className="vt-muted">
          {brief ? `The market on ${brief.asOf} and company filings since that close, from NSE data.` : 'The last session and company filings since the close, from NSE data.'}
          {' '}It reports what happened. Nothing here is a tested way to trade, and it does not say what to buy or sell.
        </div>
      </section>

      {error && <div className="error">{error}</div>}
      {!brief && !error && <div className="loading">Writing the brief…</div>}

      {brief && b && (
        <>
          <section className="vt-card vt-stack" style={{ gap: 8 }}>
            <h2 className="vt-eyebrow">In short</h2>
            {brief.summary.map(line => <div key={line} className="vt-soft">{line}</div>)}
            <div className="vt-muted vt-small">Not covered yet: Asian markets, FII and DII flows, and broker ratings.</div>
          </section>

          <PremarketCard />

          <div className="vt-grid-2">
            <section className="vt-card vt-stack" style={{ gap: 10 }}>
              <h2 className="vt-sub">Indices</h2>
              <Table
                head={['Index', 'Close', 'Day', 'Week']} numeric={[1]} keys={brief.indices.map(i => i.name)} limit={30}
                rows={brief.indices.map(i => [<b key="n">{i.name}</b>, num(i.close), <Move key="d" pct={i.dayPct} digits={2} />, <Move key="w" pct={i.weekPct} />])}
              />
            </section>

            <section className="vt-card vt-stack" style={{ gap: 10 }}>
              <h2 className="vt-sub">Breadth of NIFTY 500</h2>
              <div className="vt-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
                <Stat label="Rose" value={b.rose} tone="vt-up" />
                <Stat label="Fell" value={b.fell} tone="vt-down" />
                <Stat label="Above both the 50-day and 200-day averages" value={b.uptrend} />
                <Stat label="Below both" value={b.downtrend} />
                <Stat label="Closed at a 52-week high" value={b.atHigh} />
                <Stat label="Traded three times the usual or more" value={b.heavyVolume} />
              </div>
            </section>
          </div>

          {brief.book.length > 0 && <Movers title="Your paper book (its NIFTY 500 stocks), biggest moves first" rows={brief.book} limit={30} />}

          <section className="vt-card vt-stack" style={{ gap: 10 }}>
            <h2 className="vt-sub">Company filings since the close</h2>
            {!brief.filingsAvailable ? (
              <div className="vt-muted vt-small">Filings are not reaching the app yet. The filings table has to be added to the database and the collector has to be running.</div>
            ) : brief.filings.length === 0 ? (
              <div className="vt-muted vt-small">No material filing from the 500 most traded stocks since the close. This list only fills while the collector is running.</div>
            ) : (
              <div className="vt-scroll-x">
                <table className="vt-table">
                  <thead><tr><th>Time</th><th>Stock</th><th>Kind</th><th>What was filed</th></tr></thead>
                  <tbody>
                    {brief.filings.map(f => (
                      <tr key={f.url + f.publishedAt}>
                        <td className="vt-mono" style={{ whiteSpace: 'nowrap' }}>{when(f.publishedAt)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}><b>{f.symbol}</b>{f.held && <> <span className="vt-tag vt-tag-live">HELD</span></>}</td>
                        <td>{CATEGORY_LABEL[f.category as FilingCategory] ?? f.category}</td>
                        <td style={{ minWidth: 240 }}>{f.text.slice(0, 260)} <a href={f.url} target="_blank" rel="noreferrer">Open</a></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="vt-card vt-stack" style={{ gap: 10 }}>
            <div>
              <h2 className="vt-sub">Sectors</h2>
              <div className="vt-muted vt-small">Average move of each sector&apos;s NIFTY 500 stocks, strongest first.</div>
            </div>
            <Table
              head={['Sector', 'Day', 'Week', 'Stocks that rose']} numeric={[3]} keys={brief.sectors.map(s => s.sector)} limit={60}
              rows={brief.sectors.map(s => [<b key="s">{s.sector}</b>, <Move key="d" pct={s.dayPct} digits={2} />, <Move key="w" pct={s.weekPct} />, `${s.rising} of ${s.stocks}`])}
            />
          </section>

          <div className="vt-grid-2">
            <Movers title="Biggest gains" rows={brief.gainers} />
            <Movers title="Biggest falls" rows={brief.losers} />
          </div>

          <Movers
            title="Unusually heavy trading"
            rows={brief.heavyVolume}
            extra={m => `${(m as Mover & { volumeRatio: number }).volumeRatio.toFixed(1)}x usual`}
          />

          {brief.atHigh.length > 0 && (
            <section className="vt-card vt-stack" style={{ gap: 8 }}>
              <h2 className="vt-sub">Closed at a 52-week high ({brief.atHigh.length})</h2>
              <div className="vt-soft">{brief.atHigh.join(', ')}</div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
