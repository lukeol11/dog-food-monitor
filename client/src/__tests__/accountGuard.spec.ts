import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { RouteLocationNormalized } from 'vue-router'
import { useAccountStore } from '@/stores/account'

const firebase = vi.hoisted(() => ({ auth: { currentUser: null as { email: string } | null } }))
vi.mock('@/firebase', () => firebase)
vi.mock('@/api/account', () => ({
  fetchUser: vi.fn<typeof import('@/api/account').fetchUser>(),
  fetchTractiveAccount: vi.fn<typeof import('@/api/account').fetchTractiveAccount>(),
  registerUser: vi.fn<typeof import('@/api/account').registerUser>(),
  connectTractiveAccount: vi.fn<typeof import('@/api/account').connectTractiveAccount>(),
}))

const { fetchUser, fetchTractiveAccount } = await import('@/api/account')
const { accountGuard } = await import('@/router')

const route = (name: string, fullPath: string, requiresAuth = true) =>
  ({ name, fullPath, meta: { requiresAuth } }) as unknown as RouteLocationNormalized

const user = {
  id: 'u1',
  firebaseUid: 'firebase-1',
  email: 'jane@example.com',
  name: 'Jane',
  timezone: 'Europe/Dublin',
  createdAt: '2026-12-01T00:00:00.000Z',
}
const tractive = { connected: true, email: 'jane@example.com', sessionExpiresAt: null }

describe('accountGuard', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    firebase.auth.currentUser = { email: 'jane@example.com' }
    vi.mocked(fetchUser).mockReset()
    vi.mocked(fetchTractiveAccount).mockReset()
  })

  it('lets anyone reach public pages', async () => {
    firebase.auth.currentUser = null
    expect(await accountGuard(route('login', '/login', false))).toBe(true)
  })

  it('sends a signed-out visitor to login, remembering where they were going', async () => {
    firebase.auth.currentUser = null
    expect(await accountGuard(route('home', '/'))).toEqual({
      name: 'login',
      query: { redirect: '/' },
    })
  })

  it('sends a signed-in user with no user record to setup', async () => {
    vi.mocked(fetchUser).mockResolvedValue(null)

    expect(await accountGuard(route('home', '/'))).toEqual({
      name: 'setup',
      query: { redirect: '/' },
    })
    expect(fetchTractiveAccount).not.toHaveBeenCalled()
  })

  it('sends a registered user without a Tractive account to setup', async () => {
    vi.mocked(fetchUser).mockResolvedValue(user)
    vi.mocked(fetchTractiveAccount).mockResolvedValue({ ...tractive, connected: false })

    expect(await accountGuard(route('home', '/'))).toMatchObject({ name: 'setup' })
  })

  it('lets a fully set-up user through and keeps them away from setup', async () => {
    vi.mocked(fetchUser).mockResolvedValue(user)
    vi.mocked(fetchTractiveAccount).mockResolvedValue(tractive)

    expect(await accountGuard(route('home', '/'))).toBe(true)
    expect(await accountGuard(route('setup', '/setup'))).toEqual({ name: 'home' })
    expect(fetchUser).toHaveBeenCalledTimes(1)
  })

  it('loads the account only once until it is reset', async () => {
    vi.mocked(fetchUser).mockResolvedValue(user)
    vi.mocked(fetchTractiveAccount).mockResolvedValue(tractive)

    await accountGuard(route('home', '/'))
    useAccountStore().$reset()
    await accountGuard(route('home', '/'))

    expect(fetchUser).toHaveBeenCalledTimes(2)
  })
})
