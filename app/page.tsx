"use client"

import React, { useEffect, Suspense, lazy } from 'react'
import { useAuthStore } from '@/lib/stores/auth-store'
import { useWatchlistStore, type StockData } from '@/lib/stores/watchlist-store'
import { usePositionsStore } from '@/lib/stores/positions-store'
import { useMarketStore } from '@/lib/stores/market-store'
import { useUIStore } from '@/lib/stores/ui-store'
import ResearchTab from './components/ResearchTab'
// SectorRotationTab merged into MarketTab
import DataTab from './components/DataTab'
import SettingsTab from './components/SettingsTab'
// MacroDashboard merged into MarketTab
import RiskDashboard from './components/RiskDashboard'
import { generateTradingSignal } from '@/lib/market-utils'
import { fetchStockQuote } from '@/lib/stock-fetcher'
import { TabErrorBoundary } from './components/TabErrorBoundary'
import AppShell from './components/AppShell'

const FundamentalsTab = lazy(() => import('./components/FundamentalsTab'))
const MarketTab = lazy(() => import('./components/MarketTab'))
const PaperTradesTab = lazy(() => import('./components/PaperTradesTab'))
const PortfolioAnalyst = lazy(() => import('./components/PortfolioAnalyst'))
const MonthlyPlanTab = lazy(() => import('./components/MonthlyPlanTab'))
const ScreenerTab = lazy(() => import('./components/ScreenerTab'))
const FoWatchTab = lazy(() => import('./components/FoWatchTab'))
const SignalsTab = lazy(() => import('./components/SignalsTab'))
const MorningBriefTab = lazy(() => import('./components/MorningBriefTab'))
const StockCheckTab = lazy(() => import('./components/StockCheckTab'))
const TodayTab = lazy(() => import('./components/TodayTab'))
const EvidenceTab = lazy(() => import('./components/EvidenceTab'))

export default function StockTracker() {
  // ── Auth store ────────────────────────────────────────────────────────────
  const {
    authStatus, setAuthStatus,
    userRole, setUserRole,
    authLoading, setAuthLoading,
    isLoggingOut, setIsLoggingOut,
    brokerExpired, setBrokerExpired,
  } = useAuthStore()

  // ── Watchlist store ───────────────────────────────────────────────────────
  const {
    watchlist, setWatchlist,
    stockData, setStockData,
    updateStockData,
    stockInput, setStockInput,
    exchange, setExchange,
    setScreenerResults,
    appendActiveSignals,
    screenerGroups, setScreenerGroups,
    activeScreenerGroup, setActiveScreenerGroup,
  } = useWatchlistStore()

  // ── Positions store ───────────────────────────────────────────────────────
  const {
    setIntradayPositions,
    setTotalPnL,
    setIntradayWatchlist,
    isPaperMode,
    paperPositions, setPaperPositions,
    isExecutingTrade, setIsExecutingTrade,
  } = usePositionsStore()

  // ── Market store ──────────────────────────────────────────────────────────
  const {
    momentumCapital,
    momentumMaxPositions,
    setMarketCloseAnalysis,
  } = useMarketStore()

  // ── UI store ──────────────────────────────────────────────────────────────
  const {
    activeTab, setActiveTab,
    isLoading, setIsLoading,
    error, setError,
  } = useUIStore()

  // 🗄️ DATABASE: Load watchlist from database on mount
  useEffect(() => {
    if (!authStatus.authenticated) return
    
    async function loadWatchlistFromDB() {
      try {
        console.log('🗄️ Loading watchlist from database...')
        const response = await fetch('/api/watchlist')
        const result = await response.json()
        
        if (result.success && result.watchlist.length > 0) {
          const symbols = result.watchlist.map((item: any) => item.symbol)
          setWatchlist(symbols)
          console.log(`✅ Loaded ${symbols.length} stocks from database:`, symbols.join(', '))
        } else {
          console.log('ℹ️ No watchlist found in database, using defaults')
        }
      } catch (error) {
        console.error('❌ Error loading watchlist from database:', error)
      }
    }
    
    loadWatchlistFromDB()
  }, [authStatus.authenticated])

  // 🚀 AUTO-FETCH: Fetch stock data when watchlist is loaded
  useEffect(() => {
    if (!authStatus.authenticated || watchlist.length === 0) return
    
    console.log(`🚀 Auto-fetching data for ${watchlist.length} stocks...`)
    updateWatchlist()
  }, [watchlist.length, authStatus.authenticated])

  // 🗄️ DATABASE: Load positions from database on mount
  useEffect(() => {
    if (!authStatus.authenticated) return
    
    async function loadPositionsFromDB() {
      try {
        console.log('🗄️ Loading positions from database...')
        const response = await fetch('/api/positions')
        const result = await response.json()
        
        if (result.success && result.positions.length > 0) {
          // Convert DB format to frontend Position format
          const loadedPositions = result.positions.map((pos: any) => ({
            symbol: pos.symbol,
            type: pos.positionType,
            entry_price: pos.entryPrice,
            current_price: pos.currentPrice,
            quantity: pos.quantity,
            entry_time: new Date(pos.entryTime),
            target: pos.target,
            stop_loss: pos.stopLoss,
            pnl: pos.pnl,
            pnl_percent: pos.pnlPercent,
            status: 'open',
            _dbId: pos.id // Store DB ID for updates
          }))
          
          setIntradayPositions(loadedPositions)
          
          // Calculate total P&L
          const totalPnL = loadedPositions.reduce((sum: number, pos: any) => sum + Number(pos.pnl || 0), 0)
          setTotalPnL(totalPnL)
          
          console.log(`✅ Loaded ${loadedPositions.length} positions from database`)
        } else {
          console.log('ℹ️ No positions found in database')
        }
      } catch (error) {
        console.error('❌ Error loading positions from database:', error)
      }
    }
    
    loadPositionsFromDB()
  }, [authStatus.authenticated])

  // Load custom screener settings from localStorage
  useEffect(() => {
    const savedGroups = localStorage.getItem('screenerGroups')
    const savedActiveGroup = localStorage.getItem('activeScreenerGroup')
    const savedIntradayWatchlist = localStorage.getItem('intradayWatchlist')

    if (savedGroups) {
      setScreenerGroups(JSON.parse(savedGroups))
    }
    if (savedActiveGroup) {
      setActiveScreenerGroup(savedActiveGroup)
    }
    if (savedIntradayWatchlist) {
      setIntradayWatchlist(JSON.parse(savedIntradayWatchlist))
    }
    
    // Auto-load yesterday's market close analysis
    const savedAnalysis = localStorage.getItem('marketCloseAnalysis')
    const savedDate = localStorage.getItem('marketCloseDate')
    
    if (savedAnalysis && savedDate) {
      try {
        const analysis = JSON.parse(savedAnalysis)
        const analysisDate = new Date(savedDate)
        const today = new Date()
        const daysDiff = Math.floor((today.getTime() - analysisDate.getTime()) / (1000 * 60 * 60 * 24))
        
        // Only auto-load if less than 2 days old
        if (daysDiff <= 2) {
          setMarketCloseAnalysis(analysis)
          console.log(`✅ Auto-loaded market analysis from ${analysisDate.toLocaleDateString()}`)
        }
      } catch (err) {
        console.error('Error auto-loading analysis:', err)
      }
    }
  }, [])



  // Save screener settings to localStorage
  useEffect(() => {
    localStorage.setItem('screenerGroups', JSON.stringify(screenerGroups))
    localStorage.setItem('activeScreenerGroup', activeScreenerGroup)
  }, [screenerGroups, activeScreenerGroup])







  // Check the broker connection on mount
  useEffect(() => {
    checkBrokerConnection()
    
    // Check for auth callback
    const params = new URLSearchParams(window.location.search)
    if (params.get('authenticated') === 'true') {
      setError(null)
      setTimeout(() => {
        window.history.replaceState({}, '', '/')
        checkBrokerConnection()
      }, 500)
    } else if (params.get('error')) {
      setError(`Authentication failed: ${params.get('error')}`)
      window.history.replaceState({}, '', '/')
    }
  }, [])

  // Load watchlist when authenticated
  useEffect(() => {
    if (authStatus.authenticated && watchlist.length > 0) {
      updateWatchlist()
    }
  }, [authStatus.authenticated])

  // Check authentication on mount (uses UNIFIED session API)
  useEffect(() => {
    async function checkAuth() {
      try {
        // Use unified session endpoint that works for BOTH auth systems
        const res = await fetch('/api/auth/session')
        
        if (!res.ok) {
          // Not authenticated - redirect to login
          console.log('❌ Not authenticated, redirecting to login')
          window.location.href = '/login'
          return
        }
        
        const data = await res.json()
        
        if (data.authenticated && data.user) {
          // Set auth status
          setAuthStatus({ 
            authenticated: true, 
            user: { userId: data.user.id.toString() } 
          })
          
          // Set user role from API (no more hardcoding!)
          setUserRole(data.user.role)
          
          console.log('✅ Authenticated:', data.user.email, '| Role:', data.user.role, '| Method:', data.authMethod)
          
          setAuthLoading(false) // Auth check complete!
          return
        }
        
        // No valid session - redirect to login
        window.location.href = '/login'
      } catch (err) {
        console.error('Auth check failed:', err)
        window.location.href = '/login'
      }
    }
    checkAuth()
  }, [])

  /**
   * Whether Zerodha is connected today. Being signed in to the app is decided
   * by /api/auth/session alone: an expired Kite token only means no live
   * quotes, and must not lock the user out of the rest of the app.
   */
  async function checkBrokerConnection() {
    try {
      const res = await fetch('/api/auth/kite/session')
      const data = await res.json()
      setBrokerExpired(!data.authenticated)
    } catch (err) {
      console.error('Error checking the broker connection:', err)
    }
  }

  async function handleLogout() {
    try {
      // Set logging out state to show loading screen
      setIsLoggingOut(true)
      
      // Logout from both systems (new and legacy)
      await Promise.all([
        fetch('/api/auth/logout', { method: 'POST' }).catch(() => {}), // New auth
        fetch('/api/auth/kite/logout', { method: 'POST' }).catch(() => {}), // Legacy Kite auth
      ])
      
      setAuthStatus({ authenticated: false, user: null })
      setStockData({})
      setError(null)
      
      // Redirect to login page
      window.location.href = '/login'
    } catch (err) {
      console.error('Error logging out:', err)
      setIsLoggingOut(false)
    }
  }

          async function updateWatchlist() {
    if (isLoading || !authStatus.authenticated) return
    
    setIsLoading(true)
    setError(null)
    
    // 🚀 PARALLEL FETCHING - Fetch all stocks at once!
    console.log(`⚡ Fetching data for ${watchlist.length} stocks in parallel...`)
    
    const fetchPromises = watchlist.map(symbol => fetchStockQuote(symbol))
    const results = await Promise.all(fetchPromises)
    
    const newStockData: Record<string, StockData> = {}
    const newActiveSignals: any[] = []
    
    results.forEach((data, index) => {
      if (data) {
        const symbol = watchlist[index]
        newStockData[symbol] = data
        
        // Generate trading signal
        const analysis = generateTradingSignal(data.current, data.prices, data.volumes)
        
        if (analysis.signal.includes('STRONG')) {
          newActiveSignals.push({
            symbol: symbol,
            signal: analysis.signal,
            price: data.current,
            reason: analysis.reason,
            time: new Date().toLocaleString()
          })
        }
      }
    })

    setStockData(newStockData)
    appendActiveSignals(newActiveSignals)
    setIsLoading(false)
    console.log(`✅ Fetched ${Object.keys(newStockData).length} stocks in parallel!`)
  }

          async function addStock() {
    const symbol = stockInput.trim().toUpperCase()
            
            if (!symbol) {
      alert('Please enter a stock symbol')
      return
            }
            
            if (watchlist.includes(symbol)) {
      alert('Stock already in watchlist')
      return
    }
    
    // 🗄️ DATABASE: Save to database if authenticated
    if (authStatus.authenticated) {
      try {
        console.log(`🗄️ Adding ${symbol} to database...`)
        const response = await fetch('/api/watchlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ symbol, exchange })
        })
        
        const result = await response.json()
        
        if (!result.success) {
          alert(result.error || 'Failed to add to watchlist')
          return
        }
        
        console.log(`✅ Added ${symbol} to database`)
      } catch (error) {
        console.error('❌ Error adding to watchlist:', error)
        alert('Failed to add stock to watchlist')
        return
      }
    }
    
    setWatchlist([...watchlist, symbol])
    setStockInput('')
    
    // Fetch data for new stock
    if (authStatus.authenticated) {
      fetchStockQuote(symbol).then(data => {
        if (data) {
          updateStockData(symbol, data)
        }
      })
    }
  }

          async function runScreener() {
    if (!authStatus.authenticated) {
      alert('Please login first')
      return
    }

    const stocksToScreen = screenerGroups[activeScreenerGroup]
    
    if (!stocksToScreen || stocksToScreen.length === 0) {
      alert('Please add stocks to screen first')
      return
    }

    setIsLoading(true)
    // setActiveTab('screener') // DEPRECATED - screener tab removed
            
    const results: any[] = []
            
            for (const symbol of stocksToScreen) {
      const data = await fetchStockQuote(symbol)
              if (data) {
        const analysis = generateTradingSignal(data.current, data.prices, data.volumes)
                results.push({
                  symbol: symbol,
                  price: data.current,
                  change: data.changePercent,
                  signal: analysis.signal,
                  strength: analysis.strength,
                  reason: analysis.reason
        })
      }
      await new Promise(resolve => setTimeout(resolve, 500))
    }
    
    results.sort((a, b) => b.strength - a.strength)
    setScreenerResults(results)
    
    // 🗄️ Save screener results to database
    if (authStatus.authenticated && results.length > 0) {
      try {
        const signalCount = results.filter(r => r.signal === 'BUY' || r.signal === 'STRONG BUY').length
        console.log(`💾 Saving screener results to database (${results.length} stocks, ${signalCount} signals)...`)
        
        const response = await fetch('/api/screener', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            screenerType: 'custom',
            screenerLevel: null,
            results: results,
            totalStocks: stocksToScreen.length,
            signalCount: signalCount
          })
        })
        
        const result = await response.json()
        if (result.success) {
          console.log(`✅ Screener results saved to database!`)
        } else {
          console.error('❌ Failed to save screener results:', result.error)
        }
      } catch (error) {
        console.error('❌ Error saving screener results:', error)
      }
    }
    
    setIsLoading(false)
  }

  // 🔔 Request notification permission
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then(permission => {
        if (permission === 'granted') {
          console.log('✅ Notification permission granted')
        }
      })
    }
  }, [])



  // 🔒 EARLY RETURN: Show loading while checking auth, don't show "not authenticated" yet
  if (authLoading || isLoggingOut) {
    return <div className="loading" style={{ paddingTop: '30vh' }}>{isLoggingOut ? 'Signing out…' : 'Loading…'}</div>
  }

  if (!authStatus.authenticated) {
    // checkAuth() sends anyone without a session to /login; this shows only until it does
    return (
      <div className="loading" style={{ paddingTop: '30vh' }}>
        Signing you in… If this does not move on, <a href="/login">sign in here</a>.
      </div>
    )
  }

  return (
    <AppShell
      userId={authStatus.user?.userId ?? ''}
      isAdmin={userRole === 'admin'}
      brokerExpired={brokerExpired}
      error={error}
      onLogout={handleLogout}
    >
      {activeTab === 'today' && <Suspense fallback={<div className="loading">Loading...</div>}><TabErrorBoundary tabName="Today"><TodayTab /></TabErrorBoundary></Suspense>}
      {activeTab === 'evidence' && <Suspense fallback={<div className="loading">Loading...</div>}><TabErrorBoundary tabName="Evidence"><EvidenceTab /></TabErrorBoundary></Suspense>}

      {activeTab === 'stockcheck' && <Suspense fallback={<div className="loading">Loading...</div>}><TabErrorBoundary tabName="Stock Check"><StockCheckTab /></TabErrorBoundary></Suspense>}

      {activeTab === 'plan' && <Suspense fallback={<div className="loading">Loading...</div>}><TabErrorBoundary tabName="Monthly Plan"><MonthlyPlanTab /></TabErrorBoundary></Suspense>}


      {activeTab === 'brief' && <Suspense fallback={<div className="loading">Loading...</div>}><TabErrorBoundary tabName="Morning brief"><MorningBriefTab /></TabErrorBoundary></Suspense>}

      {activeTab === 'signals' && <Suspense fallback={<div className="loading">Loading...</div>}><TabErrorBoundary tabName="Signals"><SignalsTab /></TabErrorBoundary></Suspense>}
      {activeTab === 'fowatch' && <Suspense fallback={<div className="loading">Loading...</div>}><TabErrorBoundary tabName="Day-trade watch"><FoWatchTab /></TabErrorBoundary></Suspense>}
      {activeTab === 'screen' && <Suspense fallback={<div className="loading">Loading...</div>}><TabErrorBoundary tabName="Screener"><ScreenerTab /></TabErrorBoundary></Suspense>}

      {activeTab === 'portfolio' && <Suspense fallback={<div className="loading">Loading...</div>}><TabErrorBoundary tabName="Portfolio"><PortfolioAnalyst /></TabErrorBoundary></Suspense>}

      {/* FUNDAMENTALS TAB */}
      {activeTab === 'fundamentals' && <Suspense fallback={<div className="loading">Loading...</div>}><TabErrorBoundary tabName="Fundamentals"><FundamentalsTab /></TabErrorBoundary></Suspense>}

      {/* MARKET DASHBOARD TAB */}
      {activeTab === 'market' && <Suspense fallback={<div className="loading">Loading...</div>}><TabErrorBoundary tabName="Market"><MarketTab /></TabErrorBoundary></Suspense>}

      {/* 💰 MOMENTUM SCANNER TAB */}
      {activeTab === 'papertrades' && <Suspense fallback={<div className="loading">Loading...</div>}><TabErrorBoundary tabName="Paper Trades"><PaperTradesTab /></TabErrorBoundary></Suspense>}

      {/* 📊 RESEARCH TAB */}
      {activeTab === 'research' && (
        <ResearchTab />
      )}

      {/* 📁 DATA TAB */}
      {activeTab === 'data' && (
        <DataTab />
      )}

      {/* ⚙️ SETTINGS TAB */}
      {activeTab === 'settings' && (
        <SettingsTab />
      )}

      {/* 👑 ADMIN TAB */}
      {activeTab === 'admin' && (
        <div style={{ padding: '20px' }}>
          <iframe 
            src="/admin" 
            style={{ 
              width: '100%', 
              height: 'calc(100vh - 200px)', 
              border: 'none',
              borderRadius: '8px'
            }}
            title="Admin Dashboard"
          />
        </div>
      )}

    </AppShell>
  )
}
