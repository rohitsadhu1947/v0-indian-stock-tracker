'use client'

import React from 'react'
import BrokerSettingsTab from './BrokerSettingsTab'
import TelegramSettingsTab from './TelegramSettingsTab'

export default function SettingsTab() {
  return (
    <div className="vt-stack" style={{ gap: 32, maxWidth: 720 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Settings</h1>
        <div className="vt-muted">Set up your alerts and your Zerodha link.</div>
      </section>
      <TelegramSettingsTab />
      <BrokerSettingsTab />
    </div>
  )
}
