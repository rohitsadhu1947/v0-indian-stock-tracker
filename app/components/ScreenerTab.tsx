'use client'

/**
 * Find stocks: every top 100 or top 500 stock with its price facts, its
 * number today on each monthly list, and its latest company results.
 * A way to look around, not a list of calls.
 */

import React, { useEffect, useMemo, useState } from 'react'
import type { Screen, ScreenRow } from '@/lib/screener/service'
import { DEFAULT_MODE, MODES, type RiskMode } from '@/lib/portfolio/config'
import { More, shortDay, signedPct, toneOf } from './vt'

const MODE_IDS = Object.keys(MODES) as RiskMode[]
const signed = (n: number | null, d = 1) => (n == null ? '' : signedPct(n, d))
const gain = (n: number | null) => toneOf(n)

type View = 'prices' | 'results'

const FILTERS: Array<{ id: string; view?: View; label: string; test: (r: ScreenRow) => boolean }> = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'up', view: 'prices', label: 'Rising', test: r => r.trend === 'up' },
  { id: 'down', view: 'prices', label: 'Falling', test: r => r.trend === 'down' },
  { id: 'high', view: 'prices', label: 'Near its 1-year high', test: r => r.belowHighPct != null && r.belowHighPct <= 5 },
  { id: 'weekUp', view: 'prices', label: 'Up 5% this week', test: r => (r.weekPct ?? 0) >= 5 },
  { id: 'weekDown', view: 'prices', label: 'Down 5% this week', test: r => (r.weekPct ?? 0) <= -5 },
  { id: 'busy', view: 'prices', label: 'Very busy today', test: r => (r.volumeRatio ?? 0) >= 2 },
  ...MODE_IDS.map(m => ({ id: `top-${m}`, view: 'prices' as View, label: `Top 50 on the ${MODES[m].label} list`, test: (r: ScreenRow) => (r.ranks[m] ?? Infinity) <= 50 })),
  { id: 'grew', view: 'results', label: 'Sales and profit up 15%', test: r => (r.results?.salesYoyPct ?? 0) >= 15 && (r.results?.profitYoyPct ?? 0) >= 15 },
  { id: 'fell', view: 'results', label: 'Profit fell', test: r => (r.results?.profitYoyPct ?? 0) < 0 },
  { id: 'loss', view: 'results', label: 'Made a loss', test: r => (r.results?.profitCr ?? 0) < 0 },
  { id: 'cheap', view: 'results', label: 'P/E under 20', test: r => r.results?.pe != null && r.results.pe < 20 },
  { id: 'none', view: 'results', label: 'No results yet', test: r => !r.results },
]

const TREND_WORDS = { up: 'Rising', mixed: 'Mixed', down: 'Falling' } as const
const TREND_COLOR = { up: 'var(--vt-up)', mixed: 'var(--vt-paper-text)', down: 'var(--vt-down)' } as const
const MODE_KEY = 'monthlyPlan.mode'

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
  /** Text rather than a number, so it is not set in the number font. */
  text?: boolean
  /** Sorts smallest first on the first click: names and list numbers. */
  ascending?: boolean
  /** Shown only after "More columns". */
  extra?: boolean
}

const STOCK: Column = {
  key: 'symbol', label: 'Stock', hint: 'Name on the exchange, and its sector', ascending: true, text: true, value: r => r.symbol,
  cell: r => <><b>{r.symbol}</b><div className="vt-muted" style={{ fontSize: 12 }}>{r.sector}</div></>,
}
const CLOSE: Column = {
  key: 'close', label: 'Price', hint: 'Last closing price, in rupees', value: r => r.close,
  cell: r => r.close.toLocaleString('en-IN', { maximumFractionDigits: 2 }),
}

/** The number on one monthly list. `main` is the style the reader uses, shown up front. */
const listColumn = (m: RiskMode, main: boolean): Column => ({
  key: m, label: main ? 'List number' : `${MODES[m].label} list number`, extra: !main, ascending: true,
  hint: `Number today on the ${MODES[m].label} monthly list. 1 is best`, value: r => r.ranks[m] ?? null,
  cell: r => r.ranks[m] ?? 'n/a',
  tone: r => {
    const rank = r.ranks[m]
    return rank ? (rank <= 20 ? 'vt-up' : undefined) : 'vt-muted'
  },
  strong: r => { const rank = r.ranks[m]; return !!rank && rank <= 20 },
})

const columnsFor = (mode: RiskMode): Record<View, Column[]> => ({
  prices: [
    STOCK, CLOSE,
    { key: 'dayPct', label: 'Last day', hint: 'Change on the last trading day', value: r => r.dayPct, cell: r => signed(r.dayPct, 2), tone: r => gain(r.dayPct) },
    { key: 'weekPct', label: 'This week', hint: 'Change over 5 trading days', value: r => r.weekPct, cell: r => signed(r.weekPct), tone: r => gain(r.weekPct) },
    { key: 'momentumPct', label: '12 months', hint: '12-month rise, leaving out the latest month', value: r => r.momentumPct, cell: r => signed(r.momentumPct, 0), tone: r => gain(r.momentumPct) },
    listColumn(mode, true),
    { key: 'monthPct', label: 'This month', extra: true, hint: 'Change over 21 trading days', value: r => r.monthPct, cell: r => signed(r.monthPct), tone: r => gain(r.monthPct) },
    { key: 'volatilityPct', label: 'Price swings', extra: true, hint: 'How much the price swings in a year', value: r => r.volatilityPct, cell: r => (r.volatilityPct == null ? '' : `${r.volatilityPct.toFixed(0)}%`) },
    {
      key: 'belowHighPct', label: 'Below 1-year high', extra: true, hint: 'How far below its highest close of the last year', value: r => r.belowHighPct,
      cell: r => (r.belowHighPct == null ? '' : r.belowHighPct < 0.05 ? 'At high' : `${r.belowHighPct.toFixed(1)}%`),
    },
    {
      key: 'vs200Pct', label: 'Direction', extra: true, value: r => r.vs200Pct,
      hint: 'Rising: above its 50-day and 200-day average price. Falling: below both. The number is the gap to the 200-day average',
      cell: r => (
        <>
          {r.trend && <span style={{ color: TREND_COLOR[r.trend], fontWeight: 600 }}>{TREND_WORDS[r.trend]}</span>}
          {r.vs200Pct != null && <span className="vt-muted"> {signed(r.vs200Pct, 0)}</span>}
        </>
      ),
    },
    {
      key: 'volumeRatio', label: 'How busy', extra: true, hint: 'Money traded today against a usual day. 2x is twice as busy', value: r => r.volumeRatio,
      cell: r => (r.volumeRatio == null ? '' : `${r.volumeRatio.toFixed(1)}x`), strong: r => (r.volumeRatio ?? 0) >= 2,
    },
    { key: 'deliveryPct', label: 'Bought to keep', extra: true, hint: 'Share of today\'s trading that buyers kept overnight', value: r => r.deliveryPct, cell: r => (r.deliveryPct == null ? '' : `${r.deliveryPct.toFixed(0)}%`) },
    ...MODE_IDS.filter(m => m !== mode).map(m => listColumn(m, false)),
  ],
  results: [
    STOCK, CLOSE,
    { key: 'salesCr', label: 'Sales', extra: true, hint: 'Sales in the quarter, in crore rupees', value: r => r.results?.salesCr ?? null, cell: r => crore(r.results?.salesCr) },
    {
      key: 'salesYoyPct', label: 'Sales growth', hint: 'Sales against the same quarter a year ago', value: r => r.results?.salesYoyPct ?? null,
      cell: r => signed(r.results?.salesYoyPct ?? null), tone: r => gain(r.results?.salesYoyPct ?? null),
    },
    {
      key: 'profitCr', label: 'Profit', hint: 'Profit after tax in the quarter, in crore rupees', value: r => r.results?.profitCr ?? null,
      cell: r => crore(r.results?.profitCr), tone: r => ((r.results?.profitCr ?? 0) < 0 ? 'vt-down' : undefined),
    },
    {
      key: 'profitYoyPct', label: 'Profit growth', value: r => r.results?.profitYoyPct ?? null,
      hint: 'Profit against the same quarter a year ago. Blank when either quarter was a loss',
      cell: r => signed(r.results?.profitYoyPct ?? null), tone: r => gain(r.results?.profitYoyPct ?? null),
    },
    {
      key: 'marginPct', label: 'Profit per ₹100', extra: true, hint: 'Profit from the business for every ₹100 of sales. Blank for banks and lenders', value: r => r.results?.marginPct ?? null,
      cell: r => (r.results?.marginPct == null ? '' : `${r.results.marginPct.toFixed(0)}%`),
    },
    {
      key: 'pe', label: 'P/E', extra: true, hint: 'Price divided by one year of profit per share. Blank when the company made a loss', ascending: true,
      value: r => r.results?.pe ?? null, cell: r => (r.results?.pe == null ? '' : r.results.pe.toFixed(1)),
    },
    {
      key: 'filedAt', label: 'Quarter', text: true, hint: 'The quarter these figures are for and the day they came out', value: r => r.results?.filedAt ?? null,
      cell: r => (r.results
        ? <>{r.results.quarter}<span className="vt-muted"> {day(r.results.filedAt)}{r.results.basis === 'standalone' ? ', parent company only' : ''}</span></>
        : <span className="vt-muted">None yet</span>),
    },
  ],
})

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
  const [moreColumns, setMoreColumns] = useState(false)
  // The style picked on the monthly list page decides which list number shows up front
  const [mode, setMode] = useState<RiskMode>(DEFAULT_MODE)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(MODE_KEY)
      if (saved && saved in MODES) setMode(saved as RiskMode)
    } catch { /* no storage */ }
  }, [])
  const COLUMNS = useMemo(() => columnsFor(mode), [mode])

  useEffect(() => {
    fetch('/api/screener')
      .then(async res => {
        if (res.status === 401) { window.location.href = '/login'; return }
        const json = await res.json()
        if (!json.success) throw new Error(json.error || 'Could not load the stocks. Please try again.')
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
  }, [inIndex, filter, sector, search, sort, view, COLUMNS])

  // Names sort A to Z and list numbers best first; everything else starts with the largest
  const sortBy = (c: Column) => setSort(s => (s.key === c.key ? { key: c.key, down: !s.down } : { key: c.key, down: !c.ascending }))
  const show = (next: View) => {
    setView(next); setFilter('all'); setShowAll(false)
    setSort({ key: next === 'prices' ? 'weekPct' : 'profitYoyPct', down: true })
  }
  const covered = screen ? (index === 'NIFTY100' ? screen.withResults.nifty100 : screen.withResults.nifty500) : 0

  const shown = showAll ? rows : rows.slice(0, PAGE)
  const columns = COLUMNS[view].filter(c => moreColumns || !c.extra)
  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Find stocks</h1>
        <div className="vt-soft">Look through the top 100 or 500 stocks.</div>
        <div className="vt-muted vt-small">Info only. This page does not tell you what to buy.</div>
      </section>

      <section className="vt-card vt-stack">
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="vt-chips" role="group" aria-label="How many stocks">
            {(['NIFTY100', 'NIFTY500'] as const).map(i => (
              <button key={i} className="vt-chip" aria-pressed={index === i} onClick={() => { setIndex(i); setSector(''); setShowAll(false) }}>
                {i === 'NIFTY100' ? 'Top 100' : 'Top 500'}
              </button>
            ))}
          </div>
          <div className="vt-chips" role="group" aria-label="What to show">
            {(['prices', 'results'] as const).map(v => (
              <button key={v} className="vt-chip" aria-pressed={view === v} onClick={() => show(v)}>
                {v === 'prices' ? 'Prices' : 'Company results'}
              </button>
            ))}
          </div>
          <label className="vt-field">Search
            <input placeholder="e.g. TCS" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search for a stock" />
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
      </section>

      {error && <div className="error">{error}</div>}
      {!screen && !error && <div className="loading">Loading…</div>}

      {screen && (
        <section className="vt-card vt-stack" style={{ gap: 10 }}>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="vt-muted vt-small">
              <span className="vt-mono">{rows.length}</span> of <span className="vt-mono">{inIndex.length}</span> stocks. Prices from {shortDay(screen.asOf)}. Tap a heading to sort.
            </div>
            <button className="vt-chip" aria-pressed={moreColumns} onClick={() => setMoreColumns(v => !v)}>More columns</button>
          </div>
          <div className="vt-scroll-x">
            <table className="vt-table">
              <thead>
                <tr>
                  {columns.map(c => (
                    <th
                      key={c.key} title={c.hint} onClick={() => sortBy(c)} style={{ cursor: 'pointer', userSelect: 'none', color: sort.key === c.key ? 'var(--vt-text)' : undefined }}
                      aria-sort={sort.key === c.key ? (sort.down ? 'descending' : 'ascending') : undefined}
                    >
                      {c.label}{sort.key === c.key ? (sort.down ? ' ▼' : ' ▲') : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map(r => (
                  <tr key={r.symbol} title={view === 'results' ? r.results?.summary ?? undefined : undefined}>
                    {columns.map(c => (
                      <td key={c.key} className={`${c.text ? '' : 'vt-mono'} ${c.tone?.(r) ?? ''}`} style={{ whiteSpace: 'nowrap', fontWeight: c.strong?.(r) ? 700 : undefined }}>{c.cell(r)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length === 0 && <div className="vt-muted vt-small">No stock matches. Try another filter.</div>}
          {rows.length > PAGE && !showAll && (
            <div><button className="vt-btn" onClick={() => setShowAll(true)}>Show all {rows.length}</button></div>
          )}
          <div className="vt-muted vt-small">Only the &quot;List number&quot; columns come from our checked method.</div>
          <More summary="More">
            <div className="vt-stack" style={{ gap: 6 }}>
              <div>List number is the stock&apos;s place on the {MODES[mode].label} monthly list today{`, out of ${screen.ranked}`}. 1 is best.</div>
              <div>We checked 15 years of prices for that list. It is for holding a month or longer.</div>
              <div>We also checked trading on the other price columns over 3 to 7 days. It made no money after costs.</div>
              <div>Company results have not been checked as a way to pick stocks.</div>
              <div>A machine reads the results from company filings. A number can be wrong, so check the filing.</div>
              <div>Prices are from last night&apos;s NSE data ({shortDay(screen.asOf)}).{view === 'results' ? ` Results are in for ${covered} of the ${inIndex.length} stocks.` : ''}</div>
            </div>
          </More>
        </section>
      )}
    </div>
  )
}
