'use client'

import React, { useState, useRef } from 'react'
import { More, Stat } from './vt'

interface UploadResult {
  total: number
  inserted: number
  updated: number
  errors: string[]
}

export default function FinancialsUpload() {
  const [isUploading, setIsUploading] = useState(false)
  const [uploadMode, setUploadMode] = useState<'paste' | 'csv'>('paste')
  const [dataType, setDataType] = useState<'quarterly' | 'annual'>('quarterly')
  const [result, setResult] = useState<UploadResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<any>(null)
  const [pasteSymbol, setPasteSymbol] = useState('')
  const [pasteData, setPasteData] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsUploading(true)
    setError(null)
    setResult(null)

    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('type', dataType)

      const response = await fetch('/api/financials/upload', {
        method: 'POST',
        body: formData
      })

      const data = await response.json()

      if (data.success) {
        setResult(data.results)
        // Refresh status
        fetchStatus()
      } else {
        setError(data.error || 'The numbers were not saved. Please try again.')
      }
    } catch (err: any) {
      setError(err.message || 'The numbers were not saved. Please try again.')
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  // Handle paste table upload (easier format)
  const handlePasteUpload = async () => {
    if (!pasteSymbol.trim()) {
      setError('Type the stock name first.')
      return
    }
    if (!pasteData.trim()) {
      setError('Paste the table first.')
      return
    }

    setIsUploading(true)
    setError(null)
    setResult(null)

    try {
      const response = await fetch('/api/financials/upload-table', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: pasteSymbol.trim(),
          data: pasteData.trim()
        })
      })

      const data = await response.json()

      if (data.success) {
        setResult(data.results)
        setPasteData('') // Clear after success
        fetchStatus()
      } else {
        setError(data.error || 'The numbers were not saved. Please try again.')
      }
    } catch (err: any) {
      setError(err.message || 'The numbers were not saved. Please try again.')
    } finally {
      setIsUploading(false)
    }
  }

  const fetchStatus = async () => {
    try {
      const response = await fetch('/api/financials/upload')
      const data = await response.json()
      if (data.success) {
        setStatus(data.status)
      }
    } catch (err) {
      console.error('Failed to fetch status:', err)
    }
  }

  const downloadTemplate = async (type: 'quarterly' | 'annual') => {
    try {
      const response = await fetch('/api/financials/upload?action=template')
      const data = await response.json()
      
      if (data.success) {
        const template = data.templates[type]
        const blob = new Blob([template], { type: 'text/csv' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${type}_financials_template.csv`
        a.click()
        URL.revokeObjectURL(url)
      }
    } catch (err) {
      console.error('Failed to download template:', err)
    }
  }

  React.useEffect(() => {
    fetchStatus()
  }, [])

  return (
    <div className="vt-stack">
      <div className="vt-soft">Add a company&apos;s quarterly numbers. The other tools on this page use them.</div>

      {status && (
        <div className="vt-stack" style={{ gap: 8 }}>
          <div className="vt-grid-3" style={{ gap: 8 }}>
            <Stat label="Companies" value={status.companiesWithData} />
            <Stat label="Quarters saved" value={status.quarterlyRecords} />
            <Stat label="Years saved" value={status.annualRecords} />
          </div>
          {status.companies?.length > 0 && (
            <div className="vt-muted vt-small">
              Latest: {status.companies.slice(0, 5).map((c: any) => `${c.symbol} (${c.lastQuarter})`).join(', ')}
            </div>
          )}
        </div>
      )}

      <section className="vt-card vt-stack">
        <div className="vt-chips" role="group" aria-label="How to add the numbers">
          <button className="vt-chip" aria-pressed={uploadMode === 'paste'} onClick={() => setUploadMode('paste')}>Paste a table</button>
          <button className="vt-chip" aria-pressed={uploadMode === 'csv'} onClick={() => setUploadMode('csv')}>Upload a file</button>
        </div>

        {uploadMode === 'paste' && (
          <div className="vt-stack" style={{ gap: 12 }}>
            <div className="vt-muted vt-small">Copy the quarterly table from Screener.in or Trendlyne and paste it here.</div>
            <label className="vt-field">Stock
              <input
                type="text"
                value={pasteSymbol}
                onChange={(e) => setPasteSymbol(e.target.value.toUpperCase())}
                placeholder="e.g. TCS"
              />
            </label>
            <label className="vt-field">Quarterly table
              <textarea
                value={pasteData}
                onChange={(e) => setPasteData(e.target.value)}
                placeholder={`Indicator    Sep '25    Jun '25    Mar '25
Total Rev.   18,919     20,412     18,043
Net Profit   5,179      4,912      19,561`}
                className="vt-mono"
                style={{ width: '100%', minHeight: 180, resize: 'vertical' }}
              />
            </label>
            <div>
              <button
                className="vt-btn-primary"
                onClick={handlePasteUpload}
                disabled={isUploading || !pasteSymbol || !pasteData}
                style={{ opacity: (!pasteSymbol || !pasteData) ? 0.5 : 1 }}
              >
                {isUploading ? 'Saving…' : 'Save numbers'}
              </button>
            </div>
          </div>
        )}

        {uploadMode === 'csv' && (
          <div className="vt-stack" style={{ gap: 12 }}>
            <div className="vt-chips" role="group" aria-label="What the file holds">
              <button className="vt-chip" aria-pressed={dataType === 'quarterly'} onClick={() => setDataType('quarterly')}>Quarterly numbers</button>
              <button className="vt-chip" aria-pressed={dataType === 'annual'} onClick={() => setDataType('annual')}>Yearly numbers</button>
            </div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleUpload}
                disabled={isUploading}
                style={{ display: 'none' }}
                id="csv-upload"
              />
              <label htmlFor="csv-upload" className="vt-btn-primary" style={{ cursor: isUploading ? 'wait' : 'pointer' }}>
                {isUploading ? 'Saving…' : 'Choose a CSV file'}
              </label>
              <button className="vt-btn" onClick={() => downloadTemplate(dataType)}>Get a sample file</button>
            </div>
          </div>
        )}

        {result && (
          <div className="vt-note vt-stack" style={{ gap: 4 }}>
            <div><b>Saved.</b> {result.inserted} of {result.total} rows went in.</div>
            {result.errors.length > 0 && (
              <div className="vt-soft">
                <div>{result.errors.length} {result.errors.length === 1 ? 'row' : 'rows'} had a problem:</div>
                {result.errors.slice(0, 5).map((err, i) => <div key={i}>· {err}</div>)}
                {result.errors.length > 5 && <div>· and {result.errors.length - 5} more</div>}
              </div>
            )}
          </div>
        )}

        {error && <div className="error">{error}</div>}

        <More summary="How to lay it out">
          <div className="vt-stack" style={{ gap: 8 }}>
            <div>For a pasted table, put quarters across the top and one item on each line:</div>
            <code className="vt-mono" style={{ display: 'block', overflow: 'auto', whiteSpace: 'pre', fontSize: 12 }}>
{`Indicator     Sep '25    Jun '25    Mar '25
Total Rev.    18,919     20,412     18,043
Operating Profit  6,252  6,261      5,986
Net Profit    5,179      4,912      19,561
EPS Adj.      4.1        3.9        15.6`}
            </code>
            <div>For a file, use these column names:</div>
            <code className="vt-mono" style={{ display: 'block', overflow: 'auto', fontSize: 12 }}>symbol,quarter,fiscal_year,revenue,op_profit,net_profit,eps</code>
            <div>Money is in crore rupees. Commas in numbers are fine.</div>
          </div>
        </More>
      </section>
    </div>
  )
}
