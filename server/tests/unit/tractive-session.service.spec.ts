import type { User } from '../../src/generated/prisma/client.js'
import {
  TractiveApiError,
  TractiveCredentialsRejectedError,
  TractiveNotConnectedError,
  type TractiveHttp,
} from '../../src/api-clients/tractive/tractive-http.js'
import { TractiveSessionService } from '../../src/api-clients/tractive/tractive-session.service.js'
import type { UsersService } from '../../src/users/users.service.js'

const user = { id: 'user-1' } as User
const credentials = { email: 'owner@example.com', password: 'secret' }
const token = {
  userId: 'tractive-user-1',
  accessToken: 'access',
  expiresAt: new Date(Date.now() + 3_600_000),
}

describe('TractiveSessionService', () => {
  let http: { login: ReturnType<typeof vi.fn>; get: ReturnType<typeof vi.fn> }
  let users: Record<
    'getTractiveAccount' | 'saveTractiveAccount' | 'saveTractiveSession' | 'clearTractiveAccount',
    ReturnType<typeof vi.fn>
  >
  let service: TractiveSessionService

  beforeEach(() => {
    http = { login: vi.fn(), get: vi.fn().mockResolvedValue({}) }
    users = {
      getTractiveAccount: vi.fn(),
      saveTractiveAccount: vi.fn(),
      saveTractiveSession: vi.fn().mockResolvedValue(undefined),
      clearTractiveAccount: vi.fn(),
    }
    service = new TractiveSessionService(
      http as unknown as TractiveHttp,
      users as unknown as UsersService,
    )
  })

  it('throws TractiveNotConnectedError when the user has no Tractive account', async () => {
    users.getTractiveAccount.mockResolvedValue(null)
    await expect(service.forUser(user)).rejects.toBeInstanceOf(TractiveNotConnectedError)
  })

  it('builds a session from the stored account once and reuses it', async () => {
    users.getTractiveAccount.mockResolvedValue({ credentials, token })

    const first = await service.forUser(user)
    const second = await service.forUser(user)

    expect(first).toBe(second)
    expect(users.getTractiveAccount).toHaveBeenCalledTimes(1)
    await first.get('https://tractive/x')
    expect(http.login).not.toHaveBeenCalled()
  })

  it('saves new tokens from logins, and keeps working if saving fails', async () => {
    users.getTractiveAccount.mockResolvedValue({ credentials })
    http.login.mockResolvedValue(token)
    users.saveTractiveSession.mockRejectedValueOnce(new Error('database down'))

    const session = await service.forUser(user)
    await expect(session.get('https://tractive/x')).resolves.toEqual({})

    expect(users.saveTractiveSession).toHaveBeenCalledWith('user-1', credentials.email, token)
  })

  it('verifies credentials by logging in before saving them', async () => {
    http.login.mockResolvedValue(token)

    expect(await service.connect(user, credentials)).toBe(token)
    expect(http.login).toHaveBeenCalledWith(credentials)
    expect(users.saveTractiveAccount).toHaveBeenCalledWith('user-1', credentials, token)
    expect(await service.forUser(user)).toBeDefined()
    expect(users.getTractiveAccount).not.toHaveBeenCalled()
  })

  it('does not save credentials Tractive rejects', async () => {
    http.login.mockRejectedValue(new TractiveApiError(401, 4002, 'Invalid credentials'))

    await expect(service.connect(user, credentials)).rejects.toBeInstanceOf(
      TractiveCredentialsRejectedError,
    )
    expect(users.saveTractiveAccount).not.toHaveBeenCalled()
  })

  it.each([
    ['rate limiting', 429],
    ['an outage', 0],
  ])(
    'reports %s while connecting as a Tractive failure, not bad credentials',
    async (_, status) => {
      const error = new TractiveApiError(status, undefined, 'unavailable')
      http.login.mockRejectedValue(error)

      await expect(service.connect(user, credentials)).rejects.toBe(error)
      expect(users.saveTractiveAccount).not.toHaveBeenCalled()
    },
  )

  it('forgets the session and clears stored credentials on disconnect', async () => {
    users.getTractiveAccount.mockResolvedValue({ credentials, token })
    await service.forUser(user)

    await service.disconnect(user)
    users.getTractiveAccount.mockResolvedValue(null)

    expect(users.clearTractiveAccount).toHaveBeenCalledWith('user-1')
    await expect(service.forUser(user)).rejects.toBeInstanceOf(TractiveNotConnectedError)
  })
})
