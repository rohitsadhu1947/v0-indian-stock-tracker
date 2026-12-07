/**
 * Small shared pieces for the pages: tags, figures, tables and the card for
 * one buy or sell. They only use the classes in app/vt.css.
 */
'use client'

import React from 'react'
import type { Action } from '@/lib/signals/actions'
import type { Caution } from '@/lib/positional/caution'
import CautionNote from './CautionNote'
import type { Step } from '@/lib/today/plain'

export const rupees = (n: number | null | undefined, digits = 2) => (n == null ? 'n/a' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: digits })}`)
export const signedPct = (n: number, digits = 1) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}%`
export const shortDay = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
export const dayWithYear = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' })
export const toneOf = (n: number | null | undefined) => (n == null || n === 0 ? undefined : n > 0 ? 'vt-up' : 'vt-down')

const SIDE: Record<Action['side'], { verb: string; cls: string; label: string }> = {
  BUY: { verb: 'Buy', cls: 'vt-tag vt-tag-buy', label: 'BUY' },
  SELL: { verb: 'Sell', cls: 'vt-tag vt-tag-sell', label: 'SELL' },
  SHORT: { verb: 'Sell short', cls: 'vt-tag vt-tag-sell', label: 'SELL SHORT' },
}

export function SideTag({ side, children }: { side: Action['side']; children?: React.ReactNode }) {
  return <span className={SIDE[side].cls}>{children ?? SIDE[side].label}</span>
}

/** REAL MONEY for a method that passed its tests, PRACTICE for one still being tried without money. */
export function RuleTag({ paper, short }: { paper: boolean; short?: boolean }) {
  return <span className={paper ? 'vt-tag vt-tag-paper' : 'vt-tag vt-tag-live'}>{paper ? 'PRACTICE' : short ? 'REAL' : 'REAL MONEY'}</span>
}

export function Stat({ label, value, tone, note }: { label: string; value: React.ReactNode; tone?: string; note?: React.ReactNode }) {
  return (
    <div className="vt-stat">
      <div className="vt-stat-label">{label}</div>
      <div className={`vt-stat-value ${tone ?? ''}`}>{value}</div>
      {note && <div className="vt-stat-label">{note}</div>}
    </div>
  )
}

/** A percent move in green or red. Empty when there is none. */
export function Move({ pct, digits = 1 }: { pct: number | null | undefined; digits?: number }) {
  if (pct == null) return null
  return <span className={`vt-mono ${toneOf(pct) ?? ''}`}>{signedPct(pct, digits)}</span>
}

/** A plain table. `rows` are cells in the order of `head`; `keys` name each row. Past `limit` rows the rest fold away. */
export function Table({ head, rows, keys, numeric = [], limit = 15 }: { head: string[]; rows: React.ReactNode[][]; keys: string[]; numeric?: number[]; limit?: number }) {
  const [all, setAll] = React.useState(false)
  const shown = all || rows.length <= limit + 3 ? rows : rows.slice(0, limit)
  return (
    <div>
      <div className="vt-scroll-x">
        <table className="vt-table">
          <thead><tr>{head.map((h, i) => <th key={h + i}>{h}</th>)}</tr></thead>
          <tbody>
            {shown.map((cells, r) => (
              <tr key={keys[r]}>{cells.map((c, i) => <td key={i} className={numeric.includes(i) ? 'vt-mono' : undefined} style={{ whiteSpace: 'nowrap' }}>{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length < rows.length && <button className="vt-link-btn vt-small" style={{ marginTop: 8 }} onClick={() => setAll(true)}>Show all {rows.length}</button>}
      {all && rows.length > limit + 3 && <button className="vt-link-btn vt-small" style={{ marginTop: 8 }} onClick={() => setAll(false)}>Show fewer</button>}
    </div>
  )
}

/** Text that is useful once and in the way after that: folded until asked for. */
export function More({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className="vt-more">
      <summary>{summary}</summary>
      <div className="vt-muted vt-small" style={{ marginTop: 8 }}>{children}</div>
    </details>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <span className="vt-muted">{label}: <span className="vt-mono" style={{ color: 'var(--vt-text)' }}>{children}</span></span>
}

/** One buy or sell: what, when, how many, at about what price, where the stop is and when to get out. */
export function ActionCard({ a, caution, detail }: { a: Action; caution?: Caution; detail?: boolean }) {
  const side = SIDE[a.side]
  return (
    <article className="vt-card vt-stack" style={{ gap: 12, opacity: a.optional ? 0.85 : 1 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <SideTag side={a.side} />
        <RuleTag paper={a.paper} />
        {a.optional && <span className="vt-tag vt-tag-off">OPTIONAL</span>}
        <span className="vt-muted vt-small">{a.rule}</span>
        <span className="vt-soft vt-small" style={{ marginLeft: 'auto' }}>{a.when}</span>
      </div>
      <div>
        <h3 className="vt-h3">{side.verb} {a.symbol}</h3>
        <div className="vt-soft">{a.why}.</div>
        <CautionNote caution={caution} />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 20px', fontSize: 14 }}>
        <Fact label="Shares">{a.shares == null ? 'all held' : a.shares > 0 ? a.shares.toLocaleString('en-IN') : 'n/a'}</Fact>
        {a.price != null && <Fact label="Last price">{rupees(a.price)}</Fact>}
        {a.side !== 'SELL' && <Fact label="Stop">{a.stop != null ? rupees(a.stop) : 'none'}</Fact>}
        {a.guide && !detail && <Fact label={`Middle past trade ended at (${a.guide.when})`}>{rupees(a.guide.typical)}</Fact>}
      </div>
      {detail && a.guide && (
        <div className="vt-grid-3" style={{ gap: 8 }}>
          <Stat label="Bad case" value={rupees(a.guide.bad)} tone="vt-down" />
          <Stat label="Middle past trade" value={rupees(a.guide.typical)} />
          <Stat label="Good case" value={rupees(a.guide.good)} tone="vt-up" />
        </div>
      )}
      {(a.exit || a.stopNote || (detail && (a.priceNote || a.guide))) && (
        <div className="vt-muted vt-small">
          {[
            a.exit,
            a.stop != null && a.stopNote ? `Stop: ${a.stopNote}` : a.side !== 'SELL' && a.stopNote ? `Stop: ${a.stopNote}` : '',
            detail && a.priceNote && a.priceNote !== 'Any price' ? a.priceNote : '',
            detail && a.guide ? `Where past trades stood ${a.guide.when}: ${a.guide.wonPct}% of ${a.guide.trades.toLocaleString('en-IN')} made money. Not a target to sell at` : '',
          ].filter(Boolean).join('. ')}
        </div>
      )}
    </article>
  )
}

/**
 * One step on a list of things to do: buy or sell, the stock, how many, when, a Done tick,
 * and one sentence of why on request. The same row on the dashboard and the buy and sell list.
 */
export function StepRow({ n, step, done, onDone }: { n: number; step: Step; done: boolean; onDone: (done: boolean) => void }) {
  const [why, setWhy] = React.useState(false)
  return (
    <div className="vt-step" data-done={done}>
      <div className="vt-step-n">{n}</div>
      <div>
        <span className={step.side === 'BUY' ? 'vt-tag vt-tag-buy' : 'vt-tag vt-tag-sell'}>{step.verb.toUpperCase()}</span>
        <div className="vt-step-name">{step.symbol}</div>
      </div>
      <div><div className="vt-step-label">How many</div><div>{step.howMany}</div></div>
      <div><div className="vt-step-label">When</div><div>{step.when}</div></div>
      <label className="vt-done"><input type="checkbox" checked={done} onChange={e => onDone(e.target.checked)} /> Done</label>
      <div className="vt-step-extra">
        {step.then && <>{step.then}. </>}
        <button className="vt-link-btn" style={{ fontSize: 14 }} onClick={() => setWhy(v => !v)} aria-expanded={why}>{why ? 'Hide' : 'Why?'}</button>
        {why && <div style={{ marginTop: 4, color: 'var(--vt-text-2)' }}>{step.why}.</div>}
      </div>
    </div>
  )
}

