import type { TractiveHttp, TractiveToken } from '../../src/api-clients/tractive/tractive-http.js'
import { TractiveSession } from '../../src/api-clients/tractive/tractive-session.js'

const credentials = { email: 'owner@example.com', password: 'secret' }

const token = (accessToken: string, expiresInMs = 3_600_000): TractiveToken => ({
  userId: 'tractive-user-1',
  accessToken,
  expiresAt: new Date(Date.now() + expiresInMs),
})

describe('TractiveSession', () => {
  let http: { login: ReturnType<typeof vi.fn>; get: ReturnType<typeof vi.fn> }

  beforeEach(() => {
    http = { login: vi.fn(), get: vi.fn().mockResolvedValue({ ok: true }) }
  })

  const createSession = (options?: ConstructorParameters<typeof TractiveSession>[2]) =>
    new TractiveSession(http as unknown as TractiveHttp, credentials, options)

  it('uses a saved token without logging in', async () => {
    const session = createSession({ token: token('saved') })

    await session.get('https://tractive/x')

    expect(http.login).not.toHaveBeenCalled()
    expect(http.get).toHaveBeenCalledWith('https://tractive/x', 'saved')
    expect(await session.userId()).toBe('tractive-user-1')
  })

  it('logs in when the saved token is about to expire', async () => {
    http.login.mockResolvedValue(token('fresh'))
    const session = createSession({ token: token('stale', 30_000) })

    await session.get('https://tractive/x')

    expect(http.login).toHaveBeenCalledWith(credentials)
    expect(http.get).toHaveBeenCalledWith('https://tractive/x', 'fresh')
  })

  it('hands every new token to onLogin so it can be saved', async () => {
    const fresh = token('fresh')
    http.login.mockResolvedValue(fresh)
    const onLogin = vi.fn().mockResolvedValue(undefined)

    await createSession({ onLogin }).get('https://tractive/x')

    expect(onLogin).toHaveBeenCalledWith(fresh)
  })
})
