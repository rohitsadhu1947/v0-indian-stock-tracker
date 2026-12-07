import React from 'react'
import type { Caution } from '@/lib/positional/caution'
import { plainCaution } from '@/lib/today/plain'

/** A small amber line under a stock's name when a share split or bonus is near. */
export default function CautionNote({ caution }: { caution: Caution | undefined }) {
  if (!caution) return null
  return (
    <div style={{ color: 'var(--vt-paper-text)', fontSize: '0.85em', fontWeight: 400, whiteSpace: 'normal', maxWidth: 320, marginTop: 2 }}>
      Careful: {plainCaution(caution)}
    </div>
  )
}
