"use client"

/**
 * What we tested: every idea checked on past prices and how it did, in
 * plain words. Ideas that did not work stay listed so they are not tried again.
 */
import React, { useState } from 'react'
import { TESTED_RULES, countByStatus, type RuleStatus } from '@/lib/evidence/rules'
import { More, RuleTag, Stat } from './vt'

type Filter = RuleStatus | 'all'
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' }, { id: 'live', label: 'We use these' }, { id: 'paper', label: 'Trying out' }, { id: 'rejected', label: 'Did not work' },
]
const UP_FRONT = 3

export default function EvidenceTab() {
  const [filter, setFilter] = useState<Filter>('live')
  const counts = countByStatus()
  const cards = TESTED_RULES.filter(r => filter === 'all' || r.status === filter)
  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 6 }}>
        <h1 className="vt-h1">What we tested</h1>
        <div className="vt-soft">We checked each idea on 15 years of prices. Here is what worked and what did not.</div>
      </section>

      <div className="vt-chips" role="group" aria-label="Which ideas to show">
        {FILTERS.map(f => (
          <button key={f.id} className="vt-chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label} · {counts[f.id]}</button>
        ))}
      </div>

      <More summary="What the labels mean">
        <div className="vt-stack" style={{ gap: 4 }}>
          <div><b>Gain a year:</b> after charges and tax, unless the card says otherwise.</div>
          <div><b>Biggest drop:</b> the largest fall from a high point along the way.</div>
          <div><b>Beat the market by:</b> how much more it made than the 500 most traded stocks.</div>
        </div>
      </More>

      <section className="vt-cards">
        {cards.map(c => {
          const extra = c.metrics.slice(UP_FRONT)
          return (
            <article key={c.id} className="vt-card vt-stack" style={{ gap: 12 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                {c.status === 'rejected' ? <span className="vt-tag vt-tag-off">DID NOT WORK</span> : <RuleTag paper={c.status === 'paper'} />}
                <span className="vt-muted vt-small">{c.kind}</span>
              </div>
              <div className="vt-stack" style={{ gap: 4 }}>
                <h2 className="vt-h3">{c.name}</h2>
                <div className="vt-soft" style={{ fontSize: 14 }}>{c.rule}</div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8 }}>
                {c.metrics.slice(0, UP_FRONT).map(m => <Stat key={m.label} label={m.label} value={m.value} />)}
              </div>
              <div style={{ fontWeight: 600 }}>{c.verdict}</div>
              <More summary="More">
                <div className="vt-stack" style={{ gap: 8 }}>
                  {c.more && <div>{c.more}</div>}
                  <div className="vt-stack" style={{ gap: 4 }}>
                    {extra.map(m => <div key={m.label} className="vt-row"><span>{m.label}</span><span className="vt-mono">{m.value}</span></div>)}
                    <div className="vt-row"><span>How sure we are</span><span>{c.strength}</span></div>
                    {c.score && <div className="vt-row"><span>Score (3 or more is strong)</span><span className="vt-mono">{c.score}</span></div>}
                  </div>
                  {c.periods?.length ? (
                    <div className="vt-stack" style={{ gap: 4 }}>
                      <div><b>{c.periodLabel}</b></div>
                      {c.periods.map(p => <div key={p.span} className="vt-row"><span>{p.span}</span><span className="vt-mono">{p.value}</span></div>)}
                    </div>
                  ) : null}
                  <div>Saved results: {c.source}</div>
                </div>
              </More>
            </article>
          )
        })}
      </section>

      <div className="vt-muted vt-small">Past results do not promise the future.</div>
    </div>
  )
}
