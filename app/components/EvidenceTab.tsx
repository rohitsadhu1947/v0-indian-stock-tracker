"use client"

/**
 * Evidence: every rule that was tested and what the test showed, in plain
 * words. Rejected rules stay listed so they are not tested again.
 */
import React, { useState } from 'react'
import { TESTED_RULES, countByStatus, type RuleStatus } from '@/lib/evidence/rules'

type Filter = RuleStatus | 'all'
const FILTERS: Array<{ id: Filter; label: string }> = [{ id: 'all', label: 'All' }, { id: 'live', label: 'Live' }, { id: 'paper', label: 'Paper' }, { id: 'rejected', label: 'Rejected' }]
const TAG: Record<RuleStatus, { cls: string; text: string }> = {
  live: { cls: 'vt-tag vt-tag-live', text: 'LIVE' },
  paper: { cls: 'vt-tag vt-tag-paper', text: 'PAPER' },
  rejected: { cls: 'vt-tag vt-tag-off', text: 'REJECTED' },
}

export default function EvidenceTab() {
  const [filter, setFilter] = useState<Filter>('all')
  const counts = countByStatus()
  const cards = TESTED_RULES.filter(r => filter === 'all' || r.status === filter)
  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 6 }}>
        <div className="vt-muted" style={{ fontSize: 14 }}>NSE data, Jan 2011 to Nov 2026 · after charges, slippage and tax unless a card says otherwise</div>
        <h1 className="vt-h1">Every rule we have tested, and what it showed</h1>
        <div className="vt-soft" style={{ maxWidth: 820 }}>A rule reaches the Today page only when it is live or on paper. Rejected rules stay here so nobody tests them again.</div>
      </section>

      <section className="vt-grid-3">
        <div className="vt-card" style={{ padding: 16 }}>
          <div className="vt-muted vt-small">Live</div>
          <div className="vt-mono" style={{ fontSize: 24 }}>{counts.live}</div>
          <div className="vt-muted vt-small">Passed testing. Their orders are meant to be placed with money.</div>
        </div>
        <div className="vt-card" style={{ padding: 16 }}>
          <div className="vt-muted vt-small">Paper</div>
          <div className="vt-mono" style={{ fontSize: 24 }}>{counts.paper}</div>
          <div className="vt-muted vt-small">Promising. Tracked without money until they have a record of their own.</div>
        </div>
        <div className="vt-card" style={{ padding: 16 }}>
          <div className="vt-muted vt-small">Rejected</div>
          <div className="vt-mono" style={{ fontSize: 24 }}>{counts.rejected}</div>
          <div className="vt-muted vt-small">Lost money or added nothing once costs were counted.</div>
        </div>
      </section>

      <section className="vt-card-dashed vt-stack" style={{ gap: 6 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600 }}>Three terms the cards use</h2>
        <div className="vt-small vt-soft"><b>Above the average stock:</b> how much more a trade made than the typical top-500 stock over the same days. It shows the rule added something beyond a rising market.</div>
        <div className="vt-small vt-soft"><b>Worst fall:</b> the biggest drop from a high to a later low. It is the loss you would have sat through.</div>
        <div className="vt-small vt-soft"><b>Luck score:</b> how unlikely the result is to be chance (the t-statistic). About 2 can happen by luck when this many rules are tested. We want 3 or more.</div>
      </section>

      <div role="group" aria-label="Show rules by status" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {FILTERS.map(f => (
          <button key={f.id} className="vt-chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label} · {counts[f.id]}</button>
        ))}
      </div>

      <section className="vt-grid-2">
        {cards.map(c => (
          <article key={c.id} className="vt-card vt-stack">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <span className={TAG[c.status].cls}>{TAG[c.status].text}</span>
              <span className="vt-muted vt-small">{c.kind}</span>
              <span className="vt-soft vt-small" style={{ marginLeft: 'auto' }}>Evidence: {c.strength}</span>
            </div>
            <div className="vt-stack" style={{ gap: 4 }}>
              <h2 className="vt-h3">{c.name}</h2>
              <div className="vt-muted" style={{ fontSize: 14 }}>{c.rule}</div>
            </div>
            <div className="vt-grid-2" style={{ gap: 10 }}>
              {c.metrics.map(m => (
                <div key={m.label} className="vt-stat"><div className="vt-stat-label">{m.label}</div><div className="vt-stat-value">{m.value}</div></div>
              ))}
            </div>
            {c.periods?.length ? (
              <div className="vt-stack" style={{ gap: 6 }}>
                <div className="vt-stat-label">{c.periodLabel}</div>
                <div className="vt-grid-3" style={{ gap: 8 }}>
                  {c.periods.map(p => (
                    <div key={p.span} style={{ border: '1px solid var(--vt-line-soft)', borderRadius: 8, padding: '8px 10px' }}>
                      <div className="vt-stat-label">{p.span}</div>
                      <div className="vt-mono" style={{ fontSize: 15 }}>{p.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="vt-divider vt-soft" style={{ fontSize: 14, paddingTop: 12 }}>{c.verdict}</div>
            <div className="vt-muted" style={{ fontSize: 12 }}>From research/results: {c.source}</div>
          </article>
        ))}
      </section>

      <div className="vt-muted vt-small">The figures are copied from the saved test results in research/results. Past results do not promise future ones.</div>
    </div>
  )
}
