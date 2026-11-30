'use client'

/**
 * Screener: every NIFTY 100 or NIFTY 500 stock with its price facts, its
 * rank today in each Monthly Plan mode, and its latest quarterly results.
 * A way to look through the market, not a list of calls: the page says
 * which columns passed testing.
 */

import React, { useEffect, useMemo, useState } from 'react'
import type { Screen, ScreenRow } from '@/lib/screener/service'
import { MODES, type RiskMode } from '@/lib/portfolio/config'
import { More, signedPct, toneOf } from './vt'

const MODE_IDS = Object.keys(MODES) as RiskMode[]
const signed = (n: number | null, d = 1) => (n == null ? '' : signedPct(n, d))
const gain = (n: number | null) => toneOf(n)

type View = 'prices' | 'results'

const FILTERS: Array<{ id: string; view?: View; label: string; test: (r: ScreenRow) => boolean }> = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'up', view: 'prices', label: 'In an uptrend', test: r => r.trend === 'up' },
  { id: 'down', view: 'prices', label: 'In a downtrend', test: r => r.trend === 'down' },
  { id: 'high', view: 'prices', label: 'Within 5% of 52-week high', test: r => r.belowHighPct != null && r.belowHighPct <= 5 },
  { id: 'weekUp', view: 'prices', label: 'Up 5% or more this week', test: r => (r.weekPct ?? 0) >= 5 },
  { id: 'weekDown', view: 'prices', label: 'Down 5% or more this week', test: r => (r.weekPct ?? 0) <= -5 },
  { id: 'busy', view: 'prices', label: 'Trading at twice the usual', test: r => (r.volumeRatio ?? 0) >= 2 },
  ...MODE_IDS.map(m => ({ id: `top-${m}`, view: 'prices' as View, label: `Top 50 in ${MODES[m].label}`, test: (r: ScreenRow) => (r.ranks[m] ?? Infinity) <= 50 })),
  { id: 'grew', view: 'results', label: 'Sales and profit up 15% or more', test: r => (r.results?.salesYoyPct ?? 0) >= 15 && (r.results?.profitYoyPct ?? 0) >= 15 },
  { id: 'fell', view: 'results', label: 'Profit fell', test: r => (r.results?.profitYoyPct ?? 0) < 0 },
  { id: 'loss', view: 'results', label: 'Made a loss', test: r => (r.results?.profitCr ?? 0) < 0 },
  { id: 'cheap', view: 'results', label: 'P/E under 20', test: r => r.results?.pe != null && r.results.pe < 20 },
  { id: 'none', view: 'results', label: 'No results loaded', test: r => !r.results },
]

const TREND_WORDS = { up: 'Up', mixed: 'Mixed', down: 'Down' } as const
const TREND_COLOR = { up: 'var(--vt-up)', mixed: 'var(--vt-paper-text)', down: 'var(--vt-down)' } as const

const crore = (n: number | null | undefined) => (n == null ? '' : n.toLocaleString('en-IN', { maximumFractionDigits: 0 }))
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

interface Column {
  key: string
  label: string
  hint: string
  /** What the column sorts on. Stocks with no value go last. */
  value: (r: ScreenRow) => number | string | null
  cell: (r: ScreenRow) => React.ReactNode
  /** A colour class for the cell: vt-up, vt-down or vt-muted. */
  tone?: (r: ScreenRow) => string | undefined
  /** Shows the cell in bold. */
  strong?: (r: ScreenRow) => boolean
  /** The column passed testing: the Monthly Plan ranks. */
  tested?: boolean
  /** Text rather than a number, so it is not set in the number font. */
  text?: boolean
  /** Sorts smallest first on the first click: names and ranks. */
  ascending?: boolean
}

const STOCK: Column = {
  key: 'symbol', label: 'Stock', hint: 'NSE symbol and sector', ascending: true, text: true, value: r => r.symbol,
  cell: r => <><b>{r.symbol}</b><div className="vt-muted" style={{ fontSize: 12 }}>{r.sector}</div></>,
}
const CLOSE: Column = {
  key: 'close', label: 'Close', hint: 'Last closing price', value: r => r.close,
  cell: r => r.close.toLocaleString('en-IN', { maximumFractionDigits: 2 }),
}

const COLUMNS: Record<View, Column[]> = {
  prices: [
    STOCK, CLOSE,
    { key: 'dayPct', label: 'Day', hint: 'Change on the last session', value: r => r.dayPct, cell: r => signed(r.dayPct, 2), tone: r => gain(r.dayPct) },
    { key: 'weekPct', label: 'Week', hint: 'Change over 5 sessions', value: r => r.weekPct, cell: r => signed(r.weekPct), tone: r => gain(r.weekPct) },
    { key: 'monthPct', label: 'Month', hint: 'Change over 21 sessions', value: r => r.monthPct, cell: r => signed(r.monthPct), tone: r => gain(r.monthPct) },
    { key: 'momentumPct', label: '12-1m', hint: '12-month return, skipping the latest month', value: r => r.momentumPct, cell: r => signed(r.momentumPct, 0), tone: r => gain(r.momentumPct) },
    { key: 'volatilityPct', label: 'Volatility', hint: 'How much the price swings in a year', value: r => r.volatilityPct, cell: r => (r.volatilityPct == null ? '' : `${r.volatilityPct.toFixed(0)}%`) },
    {
      key: 'belowHighPct', label: 'Below high', hint: 'How far below the highest close of the last year', value: r => r.belowHighPct,
      cell: r => (r.belowHighPct == null ? '' : r.belowHighPct < 0.05 ? 'At high' : `${r.belowHighPct.toFixed(1)}%`),
    },
    {
      key: 'vs200Pct', label: 'Trend', value: r => r.vs200Pct,
      hint: 'Up: above the 50-day and 200-day averages. Down: below both. The number is the distance from the 200-day average',
      cell: r => (
        <>
          {r.trend && <span style={{ color: TREND_COLOR[r.trend], fontWeight: 600 }}>{TREND_WORDS[r.trend]}</span>}
          {r.vs200Pct != null && <span className="vt-muted"> {signed(r.vs200Pct, 0)}</span>}
        </>
      ),
    },
    {
      key: 'volumeRatio', label: 'Volume', hint: 'Rupees traded today against the 20-day average', value: r => r.volumeRatio,
      cell: r => (r.volumeRatio == null ? '' : `${r.volumeRatio.toFixed(1)}x`), strong: r => (r.volumeRatio ?? 0) >= 2,
    },
    { key: 'deliveryPct', label: 'Delivery', hint: 'Share of today\'s volume taken into delivery', value: r => r.deliveryPct, cell: r => (r.deliveryPct == null ? '' : `${r.deliveryPct.toFixed(0)}%`) },
    ...MODE_IDS.map((m): Column => ({
      key: m, label: MODES[m].label, hint: `Rank today in ${MODES[m].label} mode, 1 is best`, ascending: true, tested: true, value: r => r.ranks[m] ?? null,
      cell: r => r.ranks[m] ?? 'n/a',
      tone: r => {
        const rank = r.ranks[m]
        return rank ? (rank <= 20 ? 'vt-up' : undefined) : 'vt-muted'
      },
      strong: r => { const rank = r.ranks[m]; return !!rank && rank <= 20 },
    })),
  ],
  results: [
    STOCK, CLOSE,
    { key: 'salesCr', label: 'Sales', hint: 'Sales in the quarter, rupees crore', value: r => r.results?.salesCr ?? null, cell: r => crore(r.results?.salesCr) },
    {
      key: 'salesYoyPct', label: 'Sales growth', hint: 'Sales against the same quarter a year ago', value: r => r.results?.salesYoyPct ?? null,
      cell: r => signed(r.results?.salesYoyPct ?? null), tone: r => gain(r.results?.salesYoyPct ?? null),
    },
    {
      key: 'profitCr', label: 'Profit', hint: 'Profit after tax in the quarter, rupees crore', value: r => r.results?.profitCr ?? null,
      cell: r => crore(r.results?.profitCr), tone: r => ((r.results?.profitCr ?? 0) < 0 ? 'vt-down' : undefined),
    },
    {
      key: 'profitYoyPct', label: 'Profit growth', value: r => r.results?.profitYoyPct ?? null,
      hint: 'Profit after tax against the same quarter a year ago. Blank when either quarter was a loss',
      cell: r => signed(r.results?.profitYoyPct ?? null), tone: r => gain(r.results?.profitYoyPct ?? null),
    },
    {
      key: 'marginPct', label: 'Margin', hint: 'Operating profit as a share of sales. Blank for banks and lenders', value: r => r.results?.marginPct ?? null,
      cell: r => (r.results?.marginPct == null ? '' : `${r.results.marginPct.toFixed(0)}%`),
    },
    {
      key: 'pe', label: 'P/E', hint: 'Last close against earnings a share over the last four quarters. Blank when the company made a loss', ascending: true,
      value: r => r.results?.pe ?? null, cell: r => (r.results?.pe == null ? '' : r.results.pe.toFixed(1)),
    },
    {
      key: 'filedAt', label: 'Quarter', text: true, hint: 'The quarter these figures are for and the day they were filed', value: r => r.results?.filedAt ?? null,
      cell: r => (r.results
        ? <>{r.results.quarter}<span className="vt-muted"> {day(r.results.filedAt)}{r.results.basis === 'standalone' ? ', standalone' : ''}</span></>
        : <span className="vt-muted">Not loaded</span>),
    },
  ],
}

const PAGE = 100

export default function ScreenerTab() {
  const [screen, setScreen] = useState<Screen | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [index, setIndex] = useState<'NIFTY100' | 'NIFTY500'>('NIFTY100')
  const [filter, setFilter] = useState('all')
  const [sector, setSector] = useState('')
  const [search, setSearch] = useState('')
  const [view, setView] = useState<View>('prices')
  const [sort, setSort] = useState<{ key: string; down: boolean }>({ key: 'weekPct', down: true })
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    fetch('/api/screener')
      .then(async res => {
        if (res.status === 401) { window.location.href = '/login'; return }
        const json = await res.json()
        if (!json.success) throw new Error(json.error || 'Could not load the screen')
        setScreen(json.screen)
      })
      .catch(e => setError(e.message))
  }, [])

  const inIndex = useMemo(() => (screen?.rows ?? []).filter(r => index === 'NIFTY500' || r.nifty100), [screen, index])
  const sectors = useMemo(() => [...new Set(inIndex.map(r => r.sector).filter(Boolean))].sort(), [inIndex])
  const rows = useMemo(() => {
    const test = FILTERS.find(f => f.id === filter)!.test
    const q = search.trim().toUpperCase()
    const list = inIndex.filter(r => test(r) && (!sector || r.sector === sector) && (!q || r.symbol.includes(q)))
    const value = (COLUMNS[view].find(c => c.key === sort.key) ?? STOCK).value
    return list.sort((a, b) => {
      const x = value(a), y = value(b)
      // Stocks with no value always go last
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1
      const order = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
      return sort.down ? -order : order
    })
  }, [inIndex, filter, sector, search, sort, view])

  // Names sort A to Z and ranks best first; everything else starts with the largest
  const sortBy = (c: Column) => setSort(s => (s.key === c.key ? { key: c.key, down: !s.down } : { key: c.key, down: !c.ascending }))
  const show = (next: View) => {
    setView(next); setFilter('all'); setShowAll(false)
    setSort({ key: next === 'prices' ? 'weekPct' : 'profitYoyPct', down: true })
  }
  const covered = screen ? (index === 'NIFTY100' ? screen.withResults.nifty100 : screen.withResults.nifty500) : 0

  const shown = showAll ? rows : rows.slice(0, PAGE)
  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Screener</h1>
        <div className="vt-muted">
          Every stock in the index, from last night&apos;s NSE data{screen ? ` (${screen.asOf})` : ''}. Use it to look through the market.
          It does not tell you what to buy.
        </div>
      </section>

      <section className="vt-card vt-stack">
        <div className="vt-stack" style={{ gap: 6 }}>
          <h2 className="vt-eyebrow">What passed testing</h2>
          <div className="vt-soft" style={{ fontSize: 14 }}>
            <span className="vt-tag vt-tag-live">TESTED</span> Only the three Monthly Plan rank columns, at the end of the prices view. They
            were backtested over 15 years, for holding a month or longer.
          </div>
          <div className="vt-soft" style={{ fontSize: 14 }}>
            <span className="vt-tag vt-tag-off">FACTS ONLY</span> Every other column. Trading on the price facts over 3 to 7 days made no
            money after costs. Quarterly results have not been tested as a way to pick stocks.
          </div>
          <More summary="More on what was tested and where the figures come from">
            <div className="vt-stack" style={{ gap: 8 }}>
              <div>
                The rank columns show each stock&apos;s rank today in the Monthly Plan&apos;s modes{screen ? `, out of ${screen.ranked}` : ''}. The
                other price columns are plain facts about the price. We tested trading on them over 3 to 7 days (dips, breakouts, new highs,
                heavy volume) and none of them made money after costs, so treat them as information.
              </div>
              <div>
                Quarterly results show each company&apos;s latest reported quarter. The figures come from Drishti, which reads them from the
                filings by machine, so an odd number can be wrong: check the filing before you rely on one. They describe the company.
              </div>
            </div>
          </More>
        </div>

        <div className="vt-divider vt-stack" style={{ gap: 12 }}>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="vt-chips" role="group" aria-label="Choose a view">
              {(['prices', 'results'] as const).map(v => (
                <button key={v} className="vt-chip" aria-pressed={view === v} onClick={() => show(v)}>
                  {v === 'prices' ? 'Prices and ranks' : 'Quarterly results'}
                </button>
              ))}
            </div>
            <div className="vt-chips" role="group" aria-label="Choose an index">
              {(['NIFTY100', 'NIFTY500'] as const).map(i => (
                <button key={i} className="vt-chip" aria-pressed={index === i} onClick={() => { setIndex(i); setSector(''); setShowAll(false) }}>
                  {i === 'NIFTY100' ? 'NIFTY 100' : 'NIFTY 500'}
                </button>
              ))}
            </div>
            <label className="vt-field">Find a symbol
              <input placeholder="e.g. TCS" value={search} onChange={e => setSearch(e.target.value)} aria-label="Find a symbol" />
            </label>
            <label className="vt-field">Sector
              <select value={sector} onChange={e => setSector(e.target.value)} aria-label="Sector">
                <option value="">All sectors</option>
                {sectors.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <div className="vt-chips" role="group" aria-label="Filter the stocks">
            {FILTERS.filter(f => !f.view || f.view === view).map(f => (
              <button key={f.id} className="vt-chip" aria-pressed={filter === f.id} onClick={() => { setFilter(f.id); setShowAll(false) }}>{f.label}</button>
            ))}
          </div>
        </div>
      </section>

      {error && <div className="error">{error}</div>}
      {!screen && !error && <div className="loading">Loading the screen…</div>}

      {screen && (
        <section className="vt-card vt-stack" style={{ gap: 10 }}>
          <div className="vt-muted vt-small">
            <span className="vt-mono">{rows.length}</span> of <span className="vt-mono">{inIndex.length}</span> stocks. Click a column heading to sort.
            {view === 'results' && ` Results are loaded for ${covered} of the ${inIndex.length}.`}
          </div>
          <div className="vt-scroll-x">
            <table className="vt-table">
              <thead>
                <tr>
                  {COLUMNS[view].map(c => (
                    <th
                      key={c.key} title={c.hint} onClick={() => sortBy(c)} style={{ cursor: 'pointer', userSelect: 'none', color: sort.key === c.key ? 'var(--vt-text)' : undefined }}
                      aria-sort={sort.key === c.key ? (sort.down ? 'descending' : 'ascending') : undefined}
                    >
                      {c.label}{c.tested && <span className="vt-tag vt-tag-live" style={{ marginLeft: 6, fontSize: 10, padding: '1px 5px' }}>TESTED</span>}
                      {sort.key === c.key ? (sort.down ? ' ▼' : ' ▲') : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map(r => (
                  <tr key={r.symbol} title={view === 'results' ? r.results?.summary ?? undefined : undefined}>
                    {COLUMNS[view].map(c => (
                      <td key={c.key} className={`${c.text ? '' : 'vt-mono'} ${c.tone?.(r) ?? ''}`} style={{ whiteSpace: 'nowrap', fontWeight: c.strong?.(r) ? 700 : undefined }}>{c.cell(r)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length === 0 && <div className="vt-muted vt-small">No stock matches.</div>}
          {rows.length > PAGE && !showAll && (
            <div><button className="vt-btn" onClick={() => setShowAll(true)}>Show all {rows.length}</button></div>
          )}
        </section>
      )}
    </div>
  )
}
