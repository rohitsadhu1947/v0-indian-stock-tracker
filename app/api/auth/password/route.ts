/**
 * POST /api/auth/password
 *
 * Change the signed-in user's own password. Needs the current password.
 */

import { NextRequest, NextResponse } from 'next/server'
import { changePassword, getAuthenticatedUserIdCompat } from '@/lib/multi-user-auth'
import { rateLimit } from '@/lib/rate-limit'
import logger from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const userId = await getAuthenticatedUserIdCompat()
  if (!userId) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  const rl = await rateLimit(request, {
    limit: 10,
    windowMs: 15 * 60_000,
    label: 'auth:password',
    identifier: `user:${userId}`,
  })
  if (!rl.ok) return rl.response

  try {
    const { currentPassword, newPassword } = await request.json()
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
      return NextResponse.json({ error: 'Enter your current and new password' }, { status: 400 })
    }

    const result = await changePassword(userId, currentPassword, newPassword)
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }
    return NextResponse.json({ success: true, message: 'Password changed' })
  } catch (error: any) {
    logger.error('Password change failed', { userId, error: error.message })
    return NextResponse.json({ error: 'Could not change the password' }, { status: 500 })
  }
}
