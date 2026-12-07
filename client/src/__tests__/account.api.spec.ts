import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { client } from '@/client/client.gen'
import { ApiError, fetchUser, registerUser } from '@/api/account'

vi.mock('@/firebase', () => ({ auth: { currentUser: { email: 'jane@example.com' } } }))

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('account API', () => {
  beforeEach(() => {
    client.setConfig({ baseUrl: 'http://localhost/api' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('treats 404 from GET /users as an account that is not set up', async () => {
    const fetchMock = vi.fn<(request: Request) => Promise<Response>>(() =>
      Promise.resolve(json({ message: 'User not registered' }, 404)),
    )
    vi.stubGlobal('fetch', fetchMock)

    expect(await fetchUser()).toBeNull()
    const url = new URL(fetchMock.mock.calls[0]![0].url)
    expect(url.pathname).toBe('/api/users')
    expect(url.searchParams.get('email')).toBe('jane@example.com')
  })

  it('surfaces the server message when a request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(json({ message: 'User already registered' }, 409))),
    )

    const err = await registerUser({ name: 'Jane', timezone: 'UTC' }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ message: 'User already registered', status: 409 })
  })
})
