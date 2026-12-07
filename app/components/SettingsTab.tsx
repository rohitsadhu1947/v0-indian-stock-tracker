'use client'

import React from 'react'
import BrokerSettingsTab from './BrokerSettingsTab'
import PasswordSettingsTab from './PasswordSettingsTab'
import TelegramSettingsTab from './TelegramSettingsTab'

export default function SettingsTab() {
  return (
    <div className="vt-stack" style={{ gap: 32, maxWidth: 720 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Settings</h1>
        <div className="vt-muted">Set up your alerts, your Zerodha link and your password.</div>
      </section>
      <TelegramSettingsTab />
      <BrokerSettingsTab />
      <PasswordSettingsTab />
    </div>
  )
}
