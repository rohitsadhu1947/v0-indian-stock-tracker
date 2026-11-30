'use client'

/**
 * Login Page
 *
 * Email/password sign-in, plus Zerodha Kite sign-in for accounts whose Kite
 * ID is linked to a user. Other broker connections are managed in Settings.
 */

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'

const CALLBACK_ERRORS: Record<string, string> = {
  kite_account_not_registered:
    'That Zerodha account is not linked to a user here. Sign in with email and password, then connect Kite from Settings.',
  session_mismatch: 'Session expired during the Kite redirect. Please sign in and try again.',
  authentication_failed: 'Zerodha sign-in failed. Please try again.',
}

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [checkingAuth, setCheckingAuth] = useState(true)

  // Errors redirected back from the Kite OAuth callback.
  // Read from location rather than useSearchParams, which would force the
  // whole page into a Suspense boundary at build time.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('error')
    if (code) setError(CALLBACK_ERRORS[code] || 'Sign-in failed. Please try again.')
  }, [])

  // Check if already logged in (use unified session)
  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch('/api/auth/session')
        if (res.ok) {
          const data = await res.json()
          if (data.authenticated) {
            router.push('/')
          }
        }
      } catch (err) {
        // Not logged in, stay on this page
      } finally {
        setCheckingAuth(false)
      }
    }
    checkAuth()
  }, [router])

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Login failed')
        setLoading(false)
        return
      }

      // Success! Redirect to home (use window.location for full reload with fresh cookies)
      window.location.href = '/'
    } catch (err: any) {
      setError('Network error. Please try again.')
      setLoading(false)
    }
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0e1116]">
        <div className="text-white text-lg">Loading...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0e1116] p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">Vibe Trades</h1>
          <p className="text-gray-400">Tested trading rules for Indian stocks</p>
        </div>

        {/* Login Card */}
        <div className="bg-[#161b22] rounded-xl p-8 border border-[#2a313c]">
          <h3 className="text-lg font-semibold text-white mb-6">Sign In</h3>

          {/* Error Message */}
          {error && (
            <div className="mb-4 p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-200 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2 bg-[#0e1116] border border-[#2e3642] rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="your@email.com"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2 bg-[#0e1116] border border-[#2e3642] rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="********"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors"
            >
              {loading ? 'Logging in...' : 'Login'}
            </button>
          </form>

          {/* Zerodha Kite sign-in: the button used to live on the dashboard,
              which now requires a session, so it was unreachable when logged out. */}
          <div className="mt-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-gray-700" />
              <span className="text-xs text-gray-500 uppercase tracking-wide">or</span>
              <div className="flex-1 h-px bg-gray-700" />
            </div>

            <a
              href="/api/auth/kite/login"
              className="w-full flex items-center justify-center gap-2 py-3 bg-orange-600 hover:bg-orange-700 text-white font-semibold rounded-lg transition-colors"
            >
              Sign in with Zerodha Kite
            </a>
            <p className="mt-2 text-xs text-gray-500 text-center">
              Also refreshes your Kite data access, which expires at 6:00 AM IST daily.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 text-center text-gray-500 text-sm">
          <p>Protected by multi-user authentication</p>
          <p className="mt-1">
            Need access? Contact your administrator
          </p>
        </div>
      </div>
    </div>
  )
}
