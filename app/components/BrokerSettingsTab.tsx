'use client'

import React, { useState, useEffect } from 'react'
import { More } from './vt'

interface BrokerConnection {
  id: number
  brokerId: string
  displayName: string
  brokerUserId: string | null
  isActive: boolean
  isPrimary: boolean
  lastConnected: string | null
  tokenExpiry: string | null
}

interface AvailableBroker {
  brokerId: string
  displayName: string
  description: string
  supportsOAuth: boolean
  supportsFormLogin: boolean
  hasApi: boolean
  formFields?: Array<{
    key: string
    label: string
    type: string
    placeholder: string
    required: boolean
  }>
}

export default function BrokerSettingsTab() {
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [connections, setConnections] = useState<BrokerConnection[]>([])
  const [availableBrokers, setAvailableBrokers] = useState<AvailableBroker[]>([])
  const [connectingBroker, setConnectingBroker] = useState<string | null>(null)
  const [disconnectingBroker, setDisconnectingBroker] = useState<number | null>(null)

  // Form state for form-based brokers (Angel One, etc.)
  const [formState, setFormState] = useState<Record<string, string>>({})
  const [showFormFor, setShowFormFor] = useState<string | null>(null)

  useEffect(() => {
    loadBrokerData()

    // Check for broker=connected in URL (redirect from OAuth)
    const params = new URLSearchParams(window.location.search)
    if (params.get('broker') === 'connected') {
      setSuccess('Connected.')
      // Clean up URL
      const url = new URL(window.location.href)
      url.searchParams.delete('broker')
      window.history.replaceState({}, '', url.toString())
    }
  }, [])

  const loadBrokerData = async () => {
    try {
      setIsLoading(true)
      setError(null)
      const response = await fetch('/api/user/brokers')
      const data = await response.json()

      if (data.success) {
        setConnections(data.connections || [])
        setAvailableBrokers(data.availableBrokers || [])
      } else {
        setError(data.error || 'Could not load your connection.')
      }
    } catch (err: any) {
      setError(err.message || 'Could not reach the server.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleConnect = async (brokerId: string) => {
    const broker = availableBrokers.find(b => b.brokerId === brokerId)
    if (!broker) return

    // For form-based brokers, show the form
    if (broker.supportsFormLogin) {
      setShowFormFor(brokerId)
      setFormState({})
      return
    }

    // For OAuth brokers, redirect
    if (broker.supportsOAuth) {
      try {
        setConnectingBroker(brokerId)
        setError(null)
        const response = await fetch('/api/user/brokers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ brokerId })
        })
        const data = await response.json()

        if (data.success && data.url) {
          window.location.href = data.url
        } else {
          setError(data.error || `Could not connect ${broker.displayName}.`)
          setConnectingBroker(null)
        }
      } catch (err: any) {
        setError(err.message)
        setConnectingBroker(null)
      }
      return
    }

    // For no-API brokers, just record preference
    if (!broker.hasApi) {
      try {
        setConnectingBroker(brokerId)
        setError(null)
        const response = await fetch('/api/user/brokers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ brokerId })
        })
        const data = await response.json()
        if (data.success) {
          setSuccess(`${broker.displayName} chosen. The app will use shared prices.`)
          await loadBrokerData()
        } else {
          setError(data.error || 'Could not save.')
        }
      } catch (err: any) {
        setError(err.message)
      } finally {
        setConnectingBroker(null)
      }
      return
    }
  }

  const handleFormSubmit = async (brokerId: string) => {
    try {
      setConnectingBroker(brokerId)
      setError(null)
      const response = await fetch('/api/user/brokers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brokerId, credentials: formState })
      })
      const data = await response.json()
      if (data.success) {
        setSuccess(`${availableBrokers.find(b => b.brokerId === brokerId)?.displayName} connected.`)
        setShowFormFor(null)
        setFormState({})
        await loadBrokerData()
      } else {
        setError(data.error || 'Could not connect.')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setConnectingBroker(null)
    }
  }

  const handleDisconnect = async (connectionId: number) => {
    if (!confirm('Disconnect this account?')) return

    try {
      setDisconnectingBroker(connectionId)
      setError(null)
      const response = await fetch('/api/user/brokers', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectionId })
      })
      const data = await response.json()
      if (data.success) {
        setSuccess('Disconnected.')
        await loadBrokerData()
      } else {
        setError(data.error || 'Could not disconnect.')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setDisconnectingBroker(null)
    }
  }

  const isTokenExpired = (expiry: string | null) => {
    if (!expiry) return false
    return new Date(expiry) < new Date()
  }

  /** "Connected until 6 am tomorrow", "Connection ran out", "Connected". */
  const statusLine = (conn: BrokerConnection) => {
    if (isTokenExpired(conn.tokenExpiry)) return 'Connection ran out. Connect again.'
    if (!conn.tokenExpiry) return 'Connected'
    const end = new Date(conn.tokenExpiry), now = new Date()
    const days = Math.round((new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000)
    const time = end.toLocaleTimeString('en-IN', end.getMinutes() ? { hour: 'numeric', minute: '2-digit', hour12: true } : { hour: 'numeric', hour12: true })
    const day = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `on ${end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
    return `Connected until ${time} ${day}`
  }

  if (isLoading) return <div className="loading">Loading your Zerodha connection…</div>

  const active = connections.filter(c => c.isActive)
  const connectedBrokerIds = new Set(active.map(c => c.brokerId))
  const connectLabel = (b: AvailableBroker) => (b.brokerId === 'kite' ? 'Connect Zerodha' : b.hasApi ? `Connect ${b.displayName}` : `Choose ${b.displayName}`)
  const kite = availableBrokers.filter(b => b.brokerId === 'kite' && !connectedBrokerIds.has(b.brokerId))
  const others = availableBrokers.filter(b => b.brokerId !== 'kite' && !connectedBrokerIds.has(b.brokerId))

  const brokerRow = (broker: AvailableBroker) => {
    const isConnecting = connectingBroker === broker.brokerId
    return (
      <div key={broker.brokerId} className="vt-stack" style={{ gap: 10 }}>
        <div className="vt-row" style={{ alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <span style={{ fontWeight: 600, color: 'var(--vt-text)' }}>{broker.displayName}</span>
          <button className={broker.brokerId === 'kite' ? 'vt-btn-primary' : 'vt-btn'} onClick={() => handleConnect(broker.brokerId)} disabled={isConnecting}>
            {isConnecting ? 'Connecting…' : connectLabel(broker)}
          </button>
        </div>

        {showFormFor === broker.brokerId && broker.formFields && (
          <div className="vt-stack" style={{ gap: 10 }}>
            {broker.formFields.map(field => (
              <label key={field.key} className="vt-field">
                <span>{field.label}{field.required && ' (needed)'}</span>
                <input
                  type={field.type === 'password' ? 'password' : 'text'}
                  placeholder={field.placeholder}
                  value={formState[field.key] || ''}
                  onChange={(e) => setFormState({ ...formState, [field.key]: e.target.value })}
                  style={{ width: '100%' }}
                />
              </label>
            ))}
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="vt-btn-primary" onClick={() => handleFormSubmit(broker.brokerId)} disabled={isConnecting}>{isConnecting ? 'Connecting…' : 'Connect'}</button>
              <button className="vt-btn" onClick={() => { setShowFormFor(null); setFormState({}) }}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <section className="vt-stack">
      <h2 className="vt-eyebrow">Zerodha connection</h2>

      {error && <div className="error">{error}</div>}
      {success && <div className="vt-card vt-up">{success}</div>}

      <div className="vt-card vt-line-list">
        {active.map(conn => (
          <div key={conn.id} className="vt-row" style={{ alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>{conn.displayName}</div>
              <div className="vt-muted vt-small">
                {statusLine(conn)}
                {conn.brokerUserId && ` \u00b7 ID: ${conn.brokerUserId}`}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {isTokenExpired(conn.tokenExpiry) && (
                <button className="vt-btn-primary" onClick={() => handleConnect(conn.brokerId)} disabled={connectingBroker === conn.brokerId}>
                  {connectingBroker === conn.brokerId ? 'Connecting…' : 'Connect again'}
                </button>
              )}
              <button className="vt-btn" onClick={() => handleDisconnect(conn.id)} disabled={disconnectingBroker === conn.id}>Disconnect</button>
            </div>
          </div>
        ))}

        {active.length === 0 && (
          <div>
            <div style={{ fontWeight: 600 }}>Not connected</div>
            <div className="vt-muted vt-small">The app still works. It uses shared prices until you connect.</div>
          </div>
        )}

        {kite.map(brokerRow)}

        {others.length > 0 && (
          <More summary="Other brokers">
            <div className="vt-line-list">{others.map(brokerRow)}</div>
          </More>
        )}
      </div>
    </section>
  )
}
