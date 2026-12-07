'use client'

import React, { useState, useEffect } from 'react'
import { More, Stat, rupees, signedPct, toneOf } from './vt'

const VIEW_WORDS: Record<string, string> = { BULLISH: 'Positive', NEUTRAL: 'Neutral', BEARISH: 'Negative' }
const VIEW_TONE: Record<string, string> = { BULLISH: 'vt-up', BEARISH: 'vt-down' }
const reportDay = (iso: string) => {
  const d = new Date(iso)
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}
/** "STRONG_BUY" as "Strong buy". */
const sentenceCase = (text: string) => { const t = text.replace(/_/g, ' ').toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1) }

interface AnalystReport {
  id: number
  symbol: string | null
  title: string
  source: string
  sentiment: string
  sentimentScore: number
  summary: string
  reportDate: string
  uploadedAt: string
  pdfPath: string
  structuredData: {
    rating?: string
    targetPrice?: number
    currentPrice?: number
    upside?: number
    companyName?: string
    analystName?: string
    keyPoints?: string[]
    risks?: string[]
  }
}

export default function ResearchTab(): JSX.Element {
  const [reports, setReports] = useState<AnalystReport[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filterSymbol, setFilterSymbol] = useState<string>('')
  const [filterSentiment, setFilterSentiment] = useState<string>('ALL')
  const [showUploadForm, setShowUploadForm] = useState(false)
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploadText, setUploadText] = useState('')
  const [useTextInput, setUseTextInput] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    fetchReports()
  }, [])

  async function fetchReports() {
    try {
      setLoading(true)
      const response = await fetch('/api/reports/upload?limit=50')
      
      if (!response.ok) {
        throw new Error('Could not load your reports. Please try again.')
      }

      const data = await response.json()
      setReports(data.reports || [])
      setError(null)
    } catch (err: any) {
      console.error('Error fetching reports:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function uploadReport() {
    if (!useTextInput && !uploadFile) {
      alert('Pick a PDF file first.')
      return
    }
    
    if (useTextInput && !uploadText.trim()) {
      alert('Paste the report text first.')
      return
    }

    setUploading(true)

    try {
      const formData = new FormData()
      
      if (useTextInput) {
        const blob = new Blob([uploadText], { type: 'text/plain' })
        const textFile = new File([blob], 'manual-report.txt', { type: 'text/plain' })
        formData.append('file', textFile)
      } else {
        formData.append('file', uploadFile!)
      }
      
      formData.append('type', 'STOCK_REPORT')
      formData.append('source', 'HDFC Securities')

      const response = await fetch('/api/reports/upload', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Please try again.')
      }

      const data = await response.json()
      console.log('Upload result:', data)

      // Reset form and refresh reports
      setUploadFile(null)
      setUploadText('')
      setShowUploadForm(false)
      await fetchReports()

    } catch (err: any) {
      console.error('Upload error:', err)
      alert(`The report was not added. ${err.message}`)
    } finally {
      setUploading(false)
    }
  }

  // Filter reports
  const filteredReports = reports.filter(report => {
    if (filterSymbol && report.symbol && !report.symbol.includes(filterSymbol.toUpperCase())) {
      return false
    }
    if (filterSentiment !== 'ALL' && report.sentiment !== filterSentiment) {
      return false
    }
    return true
  })

  // Group reports by symbol
  const reportsBySymbol = filteredReports.reduce((acc, report) => {
    const symbol = report.symbol || 'UNKNOWN'
    if (!acc[symbol]) {
      acc[symbol] = []
    }
    acc[symbol].push(report)
    return acc
  }, {} as Record<string, AnalystReport[]>)

  if (loading) return <div className="loading">Loading…</div>

  const filtered = !!filterSymbol || filterSentiment !== 'ALL'
  const stockCount = Object.keys(reportsBySymbol).length
  const cannotAdd = uploading || (!uploadFile && !uploadText.trim())

  return (
    <div className="vt-stack" style={{ gap: 24 }}>
      <section className="vt-stack" style={{ gap: 4 }}>
        <h1 className="vt-h1">Analyst reports</h1>
        <div className="vt-soft">Reports you saved from brokers.</div>
        <div className="vt-muted vt-small">Info only. These are other people&apos;s opinions.</div>
      </section>

      <section className="vt-card vt-stack">
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label className="vt-field">Stock
            <input type="text" placeholder="e.g. DABUR" value={filterSymbol} onChange={(e) => setFilterSymbol(e.target.value)} aria-label="Show one stock" />
          </label>
          <label className="vt-field">Their view
            <select value={filterSentiment} onChange={(e) => setFilterSentiment(e.target.value)} aria-label="Their view">
              <option value="ALL">All</option>
              <option value="BULLISH">Positive</option>
              <option value="NEUTRAL">Neutral</option>
              <option value="BEARISH">Negative</option>
            </select>
          </label>
          <button className="vt-btn" onClick={fetchReports}>Refresh</button>
          <button className="vt-btn-primary" style={{ marginLeft: 'auto' }} onClick={() => setShowUploadForm(!showUploadForm)} aria-expanded={showUploadForm}>
            {showUploadForm ? 'Cancel' : 'Add a report'}
          </button>
        </div>

        {showUploadForm && (
          <div className="vt-divider vt-stack" style={{ gap: 12 }}>
            <div className="vt-chips" role="group" aria-label="How to add the report">
              <button className="vt-chip" aria-pressed={!useTextInput} onClick={() => setUseTextInput(false)}>PDF file</button>
              <button className="vt-chip" aria-pressed={useTextInput} onClick={() => setUseTextInput(true)}>Paste text</button>
            </div>
            {!useTextInput ? (
              <label className="vt-field">Choose a PDF
                <input type="file" accept=".pdf" onChange={(e) => setUploadFile(e.target.files?.[0] || null)} style={{ width: '100%', maxWidth: 420 }} />
              </label>
            ) : (
              <label className="vt-field">Report text
                <textarea
                  value={uploadText}
                  onChange={(e) => setUploadText(e.target.value)}
                  placeholder="Paste the report here"
                  style={{ width: '100%', minHeight: 180, resize: 'vertical' }}
                />
              </label>
            )}
            <div>
              <button className="vt-btn-primary" onClick={uploadReport} disabled={cannotAdd} style={{ opacity: cannotAdd ? 0.6 : 1 }}>
                {uploading ? 'Adding…' : 'Add'}
              </button>
            </div>
            <div className="vt-muted vt-small">The app reads the report and fills in the details. This can take a minute.</div>
          </div>
        )}
      </section>

      {error && <div className="error">{error}</div>}

      {filteredReports.length === 0 ? (
        <div className="vt-card-dashed vt-muted">
          {filtered ? 'No report matches. Try another filter.' : 'No reports yet. Add your first one.'}
        </div>
      ) : (
        <section className="vt-stack">
          <div className="vt-muted vt-small">
            <span className="vt-mono">{filteredReports.length}</span> {filteredReports.length === 1 ? 'report' : 'reports'}
            {stockCount > 1 && <> on <span className="vt-mono">{stockCount}</span> stocks</>}
          </div>
          <div className="vt-cards">
            {filteredReports.map(report => {
              const d = report.structuredData ?? {}
              const view = d.rating ? sentenceCase(d.rating) : VIEW_WORDS[report.sentiment] ?? sentenceCase(report.sentiment || 'Not said')
              const hasMore = !!report.summary || !!d.keyPoints?.length || !!d.risks?.length
              return (
                <article key={report.id} className="vt-card vt-stack" style={{ gap: 12 }}>
                  <div>
                    <div className="vt-muted vt-small">{[report.source, d.analystName && !/^(n\/?a|unknown)$/i.test(String(d.analystName).trim()) ? `by ${d.analystName}` : '', reportDay(report.reportDate)].filter(Boolean).join(' · ')}</div>
                    <h3 className="vt-h3">{report.symbol && !/not found/i.test(report.symbol) ? report.symbol : 'Stock not named'}</h3>
                    <div className="vt-soft">{report.title}</div>
                  </div>
                  <div className="vt-grid-2" style={{ gap: 8 }}>
                    <Stat label="Their view" value={view} tone={VIEW_TONE[report.sentiment]} />
                    {d.targetPrice ? <Stat label="Their target price" value={rupees(d.targetPrice)} /> : null}
                    {d.currentPrice ? <Stat label="Price then" value={rupees(d.currentPrice)} /> : null}
                    {d.upside ? <Stat label="Target vs price" value={signedPct(d.upside)} tone={toneOf(d.upside)} /> : null}
                  </div>
                  {hasMore && (
                    <More summary="More">
                      <div className="vt-stack" style={{ gap: 8 }}>
                        {report.summary && <div>{report.summary}</div>}
                        {d.keyPoints && d.keyPoints.length > 0 && (
                          <div>
                            <div style={{ fontWeight: 600 }}>Their main points</div>
                            {d.keyPoints.slice(0, 3).map((point, i) => <div key={i}>· {point}</div>)}
                          </div>
                        )}
                        {d.risks && d.risks.length > 0 && (
                          <div>
                            <div style={{ fontWeight: 600 }}>What could go wrong</div>
                            {d.risks.slice(0, 3).map((risk, i) => <div key={i}>· {risk}</div>)}
                          </div>
                        )}
                      </div>
                    </More>
                  )}
                  <div><a className="vt-link-btn" href={report.pdfPath} target="_blank" rel="noopener noreferrer">Open the report</a></div>
                </article>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
