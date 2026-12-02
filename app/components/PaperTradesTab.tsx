'use client'

/**
 * Old practice trades, opened from a tool that has been removed.
 *
 * The tool was removed after a check on past prices showed its buy call did
 * worse than a random day in the same stocks. Trades it opened are still
 * followed here and close at their set prices; no new ones can be opened.
 * New practice investing happens in the monthly list.
 */
import React, { memo, useEffect } from 'react'
import { useAuthStore } from '@/lib/stores/auth-store'
import { useMarketStore } from '@/lib/stores/market-store'
import { usePositionsStore } from '@/lib/stores/positions-store'
import { More, Stat, Table, rupees, signedPct, toneOf } from './vt'

const money = (n: number) => `${n >= 0 ? '+' : '−'}${rupees(Math.abs(n), 0)}`
const closedWhy = (reason: string) => (/stop/i.test(reason) ? 'fell to its sell price' : /target/i.test(reason) ? 'reached its target' : String(reason).replace(/_/g, ' '))

export default memo(function PaperTradesTab() {
  const { authStatus } = useAuthStore()
  // The amount and the number of trades the old tool worked with
  const { momentumCapital, momentumMaxPositions } = useMarketStore()

  const {
    paperPositions,
    setPaperPositions,
    setIsLoadingPaperPositions,
    autoUpdateEnabled,
    setAutoUpdateEnabled,
    lastPnLUpdate,
    setLastPnLUpdate,
    autoExitAlerts,
    setAutoExitAlerts,
    appendAutoExits,
    positionFilter,
    setPositionFilter,
  } = usePositionsStore()

  async function loadPaperPositions() {
    if (!authStatus.authenticated) return

    setIsLoadingPaperPositions(true)
    try {
      const response = await fetch('/api/positions/paper?status=all')
      if (!response.ok) throw new Error('Failed to load paper positions')
      const result = await response.json()
      if (result.success) setPaperPositions(result.positions || [])
    } catch (error: any) {
      console.error('Error loading paper positions:', error)
    } finally {
      setIsLoadingPaperPositions(false)
    }
  }

  // Fetch fresh prices; the server closes any trade that reached one of its set prices
  async function updateAllPositionsPnL() {
    if (!authStatus.authenticated) return

    try {
      const response = await fetch('/api/positions/paper/update-pnl', { method: 'POST' })
      if (!response.ok) throw new Error('Failed to update P&L')
      const data = await response.json()

      if (data.autoExits && data.autoExits.length > 0) {
        appendAutoExits(data.autoExits)

        if ('Notification' in window && Notification.permission === 'granted') {
          data.autoExits.forEach((exit: any) => {
            new Notification(`Practice trade closed: ${exit.symbol}`, {
              body: `It ${closedWhy(exit.reason)}: ₹${exit.pnl.toFixed(2)} (${exit.pnlPercent.toFixed(2)}%)`,
            })
          })
        }
      }

      setLastPnLUpdate(new Date())
      await loadPaperPositions()
    } catch (error: any) {
      console.error('Error updating P&L:', error)
    }
  }

  // Every 5 minutes while switched on
  useEffect(() => {
    if (!autoUpdateEnabled || !authStatus.authenticated) return
    updateAllPositionsPnL()
    const interval = setInterval(() => { updateAllPositionsPnL() }, 300000)
    return () => clearInterval(interval)
  }, [autoUpdateEnabled, authStatus.authenticated])

  useEffect(() => { loadPaperPositions() }, [authStatus.authenticated])

  async function closeTrade(position: any) {
    if (!confirm(`Close the practice trade in ${position.symbol}?`)) return
    try {
      const response = await fetch('/api/positions/paper', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: position.id,
          status: 'closed',
          exitPrice: position.currentPrice || position.entryPrice,
          exitTime: new Date(),
          exitReason: 'manual',
          notes: 'Manually closed'
        })
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || result?.success === false) throw new Error(result?.error || 'The server did not accept it')
      await loadPaperPositions()
      alert('Closed.')
    } catch (error: any) {
      alert(`Could not close it: ${error.message}`)
    }
  }

  const openCount = paperPositions.filter(p => p.status === 'open').length
  const closedCount = paperPositions.filter(p => p.status === 'closed').length
  const FILTERS: Array<{ id: 'open' | 'closed' | 'all'; label: string }> = [
    { id: 'open', label: `Open · ${openCount}` }, { id: 'closed', label: `Closed · ${closedCount}` }, { id: 'all', label: `All · ${paperPositions.length}` },
  ]

  const filteredPositions = paperPositions.filter(position => {
    if (positionFilter === 'open') return position.status === 'open'
    if (positionFilter === 'closed') return position.status === 'closed'
    return true
  })
  const totalCapitalUsed = filteredPositions.filter(p => p.status === 'open').reduce((sum, p) => sum + (p.capitalRequired || 0), 0)
  const totalPnL = filteredPositions.reduce((sum, p) => sum + (p.pnl || 0), 0)
  const totalPnLPercent = totalCapitalUsed > 0 ? (totalPnL / totalCapitalUsed) * 100 : 0
  const winners = filteredPositions.filter(p => (p.pnl || 0) > 0).length
  const losers = filteredPositions.filter(p => (p.pnl || 0) < 0).length
  const winRate = filteredPositions.length > 0 ? ((winners / filteredPositions.length) * 100).toFixed(1) : '0.0'

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 6 }}>
        <h1 className="vt-h1">Old practice trades</h1>
        <div className="vt-soft">These came from a tool we removed and will close on their own.</div>
        <More summary="Why we removed it">
          <div className="vt-stack" style={{ gap: 4 }}>
            <div>We checked the old tool on past prices.</div>
            <div>Stocks did worse after its buy call than on a random day.</div>
            <div>Each trade closes when it falls to its sell price or reaches its target.</div>
            <div>You cannot open new ones here. New practice happens in the monthly list.</div>
          </div>
        </More>
      </section>

      {paperPositions.length === 0 ? (
        <div className="vt-card vt-muted">No old practice trades left.</div>
      ) : (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <div className="vt-chips" role="group" aria-label="Which trades to show">
              {FILTERS.map(f => <button key={f.id} className="vt-chip" aria-pressed={positionFilter === f.id} onClick={() => setPositionFilter(f.id)}>{f.label}</button>)}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
              <button className="vt-chip" aria-pressed={autoUpdateEnabled} onClick={() => setAutoUpdateEnabled(!autoUpdateEnabled)}>Update every 5 min: {autoUpdateEnabled ? 'on' : 'off'}</button>
              <button className="vt-btn" onClick={() => updateAllPositionsPnL()}>Update prices now</button>
              {lastPnLUpdate && <span className="vt-muted vt-small">Updated {lastPnLUpdate.toLocaleTimeString()}</span>}
            </div>
          </div>

          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
            {positionFilter === 'open' && (
              <Stat
                label="Money in trades" value={rupees(totalCapitalUsed, 0)}
                note={`of ${rupees(momentumCapital, 0)} (${((totalCapitalUsed / momentumCapital) * 100).toFixed(1)}%)`}
              />
            )}
            <Stat
              label="Gain or loss" value={money(totalPnL)} tone={toneOf(totalPnL)}
              note={totalCapitalUsed > 0 ? signedPct(totalPnLPercent, 2) : undefined}
            />
            <Stat
              label="Trades" value={filteredPositions.length}
              note={positionFilter === 'open' ? `of ${momentumMaxPositions} allowed` : positionFilter === 'all' ? `${openCount} open` : undefined}
            />
            <Stat label="Made money" value={`${winRate}%`} note={`${winners} up, ${losers} down`} />
          </section>

          {autoExitAlerts.length > 0 && (
            <section className="vt-note vt-stack" style={{ gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <b>Just closed on their own</b>
                <button className="vt-link-btn vt-small" onClick={() => setAutoExitAlerts([])}>Clear</button>
              </div>
              {autoExitAlerts.slice(-5).reverse().map((exit, i) => (
                <div key={i}>
                  <b>{exit.symbol}</b> {closedWhy(exit.reason)} at {rupees(exit.exitPrice)}.{' '}
                  <span className={`vt-mono ${toneOf(exit.pnl) ?? ''}`}>{money(exit.pnl)} ({signedPct(exit.pnlPercent, 2)})</span>
                </div>
              ))}
            </section>
          )}

          <section className="vt-card">
            {filteredPositions.length === 0 ? (
              <div className="vt-muted">None here.</div>
            ) : (
              <Table
                head={['Stock', 'Bought at', 'Price now', 'Sell if it falls to', 'Gain or loss', '']}
                keys={filteredPositions.map(p => String(p.id))} numeric={[1, 2, 3]}
                rows={filteredPositions.map(position => {
                  const pnl = position.pnl || 0
                  const pnlPercent = position.pnlPercent || 0
                  const short = /SELL|SHORT/i.test(String(position.positionType))
                  return [
                    <div key="s">
                      <b>{position.symbol}</b>{short && <span className="vt-tag vt-tag-sell" style={{ marginLeft: 6 }}>SOLD SHORT</span>}
                      <div className="vt-muted vt-small">{position.quantity} shares</div>
                    </div>,
                    rupees(position.entryPrice),
                    rupees(position.currentPrice || position.entryPrice),
                    position.stopLoss ? <span key="l">{rupees(position.stopLoss)}{short && <span className="vt-muted" style={{ fontFamily: 'var(--vt-sans)' }}> (if it rises)</span>}</span> : 'none',
                    <span key="g" className={`vt-mono ${toneOf(pnl) ?? ''}`}>{money(pnl)} ({signedPct(pnlPercent, 2)})</span>,
                    position.status === 'open'
                      ? <button key="c" className="vt-btn" onClick={() => closeTrade(position)}>Close</button>
                      : position.status === 'closed' && position.exitTime
                        ? <span key="d" className="vt-muted vt-small">Closed {new Date(position.exitTime).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' })}</span>
                        : '',
                  ]
                })}
              />
            )}
          </section>
        </>
      )}
    </div>
  )
})
