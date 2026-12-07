'use client'

import React, { useState, useEffect } from 'react'
import { More } from './vt'

export default function TelegramSettingsTab() {
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  
  const [enabled, setEnabled] = useState(false)
  const [connected, setConnected] = useState(false)
  const [botToken, setBotToken] = useState('')
  const [chatId, setChatId] = useState('')
  
  const [alertPreferences, setAlertPreferences] = useState({
    targetHits: true,
    stopLossHits: true,
    dailySummary: true,
  })

  // Load settings on mount
  useEffect(() => {
    loadSettings()
  }, [])

  const loadSettings = async () => {
    try {
      setIsLoading(true)
      const response = await fetch('/api/settings/telegram')
      const data = await response.json()
      
      if (data.success) {
        setEnabled(data.preferences.enabled)
        setConnected(data.preferences.connected)
        setBotToken(data.preferences.botToken)
        setChatId(data.preferences.chatId)
        setAlertPreferences(data.preferences.alertPreferences)
      } else {
        setError('Could not load your Telegram settings.')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }

  const handleConnect = async () => {
    if (!botToken.trim()) {
      setError('Enter a bot token first.')
      return
    }

    try {
      setIsSaving(true)
      setError(null)
      setSuccess(null)
      
      const response = await fetch('/api/settings/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'connect',
          botToken: botToken.trim()
        })
      })

      const data = await response.json()
      
      if (data.success) {
        setConnected(true)
        setEnabled(true)
        setChatId(data.chatId)
        setSuccess(data.message)
      } else {
        setError(data.error || 'Could not connect.')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDisconnect = async () => {
    if (!confirm('Disconnect Telegram?')) {
      return
    }

    try {
      setIsSaving(true)
      setError(null)
      setSuccess(null)
      
      const response = await fetch('/api/settings/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'disconnect'
        })
      })

      const data = await response.json()
      
      if (data.success) {
        setConnected(false)
        setEnabled(false)
        setBotToken('')
        setChatId('')
        setSuccess(data.message)
      } else {
        setError(data.error || 'Could not disconnect.')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleToggleEnabled = async () => {
    if (!connected) {
      setError('Connect your bot first.')
      return
    }

    try {
      setIsSaving(true)
      setError(null)
      
      const response = await fetch('/api/settings/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle',
          enabled: !enabled
        })
      })

      const data = await response.json()
      
      if (data.success) {
        setEnabled(data.enabled)
        setSuccess(data.message)
      } else {
        setError(data.error || 'Could not change alerts.')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleUpdatePreferences = async () => {
    try {
      setIsSaving(true)
      setError(null)
      setSuccess(null)
      
      const response = await fetch('/api/settings/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_preferences',
          alertPreferences
        })
      })

      const data = await response.json()
      
      if (data.success) {
        setSuccess(data.message)
      } else {
        setError(data.error || 'Could not save.')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsSaving(false)
    }
  }

  const ALERTS: Record<keyof typeof alertPreferences, { label: string; desc: string }> = {
    targetHits: { label: 'Price goal reached', desc: 'A stock reaches the price you aimed for.' },
    stopLossHits: { label: 'Sell price reached', desc: 'A stock falls to the price where you planned to sell.' },
    dailySummary: { label: 'Daily summary', desc: 'One message each evening with the day\'s gains and losses.' },
  }

  if (isLoading) return <div className="loading">Loading Telegram alerts…</div>

  return (
    <section className="vt-stack">
      <h2 className="vt-eyebrow">Telegram alerts</h2>

      {error && <div className="error">{error}</div>}
      {success && <div className="vt-card vt-up">{success}</div>}

      <div className="vt-card vt-stack">
        <div>
          <div style={{ fontWeight: 600 }}>{connected ? (enabled ? 'Connected. Alerts are on.' : 'Connected. Alerts are off.') : 'Not connected'}</div>
          {connected
            ? <div className="vt-muted vt-small">Chat ID: <span className="vt-mono">{chatId}</span></div>
            : <div className="vt-muted vt-small">Connect a Telegram bot to get messages on your phone.</div>}
        </div>

        {connected ? (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="vt-btn" onClick={handleToggleEnabled} disabled={isSaving}>{enabled ? 'Turn alerts off' : 'Turn alerts on'}</button>
            <button className="vt-btn" onClick={handleDisconnect} disabled={isSaving}>Disconnect</button>
          </div>
        ) : (
          <>
            <label className="vt-field">
              Bot token
              <input
                type="text"
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder="1234567890:ABCdefGHIjklMNOpqrsTUVwxyz"
                style={{ width: '100%' }}
              />
            </label>
            <div>
              <button className="vt-btn-primary" onClick={handleConnect} disabled={isSaving || !botToken.trim()}>
                {isSaving ? 'Connecting…' : 'Connect Telegram'}
              </button>
            </div>
            <More summary="How to get a token">
              <ol>
                <li>In Telegram, search for <span className="vt-mono">@BotFather</span>.</li>
                <li>Send <span className="vt-mono">/newbot</span> and follow the steps.</li>
                <li>Copy the bot token it gives you.</li>
                <li>Open your new bot and send it any message.</li>
                <li>Paste the token above and press Connect Telegram.</li>
              </ol>
            </More>
          </>
        )}
      </div>

      {connected && (
        <div className="vt-card vt-stack">
          <div style={{ fontWeight: 600 }}>What to send you</div>
          {(Object.keys(ALERTS) as Array<keyof typeof alertPreferences>).map(key => (
            <label key={key} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={alertPreferences[key]}
                onChange={(e) => setAlertPreferences({ ...alertPreferences, [key]: e.target.checked })}
                style={{ marginTop: 4, width: 18, height: 18 }}
              />
              <span>
                <span style={{ fontWeight: 600 }}>{ALERTS[key].label}</span>
                <span className="vt-muted vt-small" style={{ display: 'block' }}>{ALERTS[key].desc}</span>
              </span>
            </label>
          ))}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="vt-btn-primary" onClick={handleUpdatePreferences} disabled={isSaving}>{isSaving ? 'Saving…' : 'Save'}</button>
            {enabled && (
              <button
                className="vt-btn"
                onClick={async () => {
                  try {
                    const response = await fetch('/api/reports/daily-summary')
                    const data = await response.json()
                    if (data.success && data.telegramSent) {
                      setSuccess('Test message sent. Check Telegram.')
                    } else {
                      setError('Could not send the test message.')
                    }
                  } catch (err: any) {
                    setError(err.message)
                  }
                }}
              >
                Send a test message
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
