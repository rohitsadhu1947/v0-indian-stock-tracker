import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({ hash: 'hashed:OldPass1' as string | null, updates: [] as string[] }))

vi.mock('next/headers', () => ({ cookies: vi.fn() }))
vi.mock('@/db/schema', () => ({ users: { id: 'id', passwordHash: 'password_hash' }, userPermissions: {} }))
vi.mock('drizzle-orm', () => ({ eq: vi.fn(), and: vi.fn() }))
vi.mock('bcryptjs', () => ({
  default: {
    hash: vi.fn(async (pw: string) => `hashed:${pw}`),
    compare: vi.fn(async (pw: string, hash: string) => hash === `hashed:${pw}`),
  },
}))
vi.mock('@/db', () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => (store.hash ? [{ passwordHash: store.hash }] : []) }) }) }),
    update: () => ({
      set: (values: { passwordHash: string }) => ({
        where: () => ({
          returning: async () => {
            if (!store.hash) return []
            store.hash = values.passwordHash
            store.updates.push(values.passwordHash)
            return [{ id: 1 }]
          },
        }),
      }),
    }),
  },
}))

import { changePassword, setUserPassword } from '../multi-user-auth'

beforeEach(() => {
  store.hash = 'hashed:OldPass1'
  store.updates = []
})

describe('setUserPassword', () => {
  it('saves a hash of a valid password, never the password itself', async () => {
    expect(await setUserPassword(1, 'NewPass12')).toEqual({ success: true })
    expect(store.updates).toEqual(['hashed:NewPass12'])
  })

  it('refuses a weak password and saves nothing', async () => {
    const result = await setUserPassword(1, 'weak')
    expect(result.success).toBe(false)
    expect(result.error).toMatch(/8 characters/)
    expect(store.updates).toEqual([])
  })

  it('reports a user that does not exist', async () => {
    store.hash = null
    expect(await setUserPassword(99, 'NewPass12')).toEqual({ success: false, error: 'User not found' })
  })
})

describe('changePassword', () => {
  it('changes the password when the current one is right', async () => {
    expect(await changePassword(1, 'OldPass1', 'NewPass12')).toEqual({ success: true })
    expect(store.hash).toBe('hashed:NewPass12')
  })

  it('refuses a wrong current password and saves nothing', async () => {
    expect(await changePassword(1, 'Wrong123', 'NewPass12')).toEqual({ success: false, error: 'Current password is wrong' })
    expect(store.updates).toEqual([])
  })

  it('refuses reusing the current password', async () => {
    const result = await changePassword(1, 'OldPass1', 'OldPass1')
    expect(result.success).toBe(false)
    expect(store.updates).toEqual([])
  })

  it('refuses a weak new password', async () => {
    const result = await changePassword(1, 'OldPass1', 'short')
    expect(result.success).toBe(false)
    expect(store.updates).toEqual([])
  })
})
