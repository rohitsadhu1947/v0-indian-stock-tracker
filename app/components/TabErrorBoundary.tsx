'use client'

import React from 'react'
import { ErrorBoundary } from './ErrorBoundary'

interface Props {
  tabName: string
  children: React.ReactNode
}

/** One page of the app. When it breaks, the reader gets one sentence and a way to try again. */
export function TabErrorBoundary({ children }: Props) {
  return (
    <ErrorBoundary
      fallback={
        <div className="vt-card vt-stack" role="alert" style={{ gap: 12, alignItems: 'flex-start' }}>
          <div>This page did not load.</div>
          <button className="vt-btn" onClick={() => window.location.reload()}>Try again</button>
        </div>
      }
    >
      {children}
    </ErrorBoundary>
  )
}
