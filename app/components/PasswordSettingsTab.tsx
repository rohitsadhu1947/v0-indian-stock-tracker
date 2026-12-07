'use client'

import React, { useState } from 'react'

export default function PasswordSettingsTab() {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.')
      return
    }

    setIsSaving(true)
    try {
      const response = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not change the password')
      setSuccess('Password changed.')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="vt-stack">
      <h2 className="vt-eyebrow">Password</h2>

      {error && <div className="error">{error}</div>}
      {success && <div className="vt-card vt-up">{success}</div>}

      <form className="vt-card vt-stack" onSubmit={handleSubmit}>
        <label className="vt-field">
          Current password
          <input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} style={{ width: '100%' }} />
        </label>
        <label className="vt-field">
          New password
          <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} style={{ width: '100%' }} />
        </label>
        <label className="vt-field">
          Confirm new password
          <input type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} style={{ width: '100%' }} />
        </label>
        <div className="vt-muted vt-small">At least 8 characters, with an uppercase letter, a lowercase letter and a number.</div>
        <div>
          <button type="submit" className="vt-btn-primary" disabled={isSaving || !currentPassword || !newPassword || !confirmPassword}>
            {isSaving ? 'Saving…' : 'Change password'}
          </button>
        </div>
      </form>
    </section>
  )
}
