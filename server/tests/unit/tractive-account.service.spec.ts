import type { User } from '../../src/generated/prisma/client.js'
import { TractiveAccountService } from '../../src/tractive-account/tractive-account.service.js'
import type { TractiveSessionService } from '../../src/api-clients/tractive/tractive-session.service.js'
import type { UsersService } from '../../src/users/users.service.js'

const user = { id: 'user-1' } as User

describe('TractiveAccountService', () => {
  let sessions: Record<'connect' | 'disconnect', ReturnType<typeof vi.fn>>
  let getTractiveAccountStatus: ReturnType<typeof vi.fn>
  let service: TractiveAccountService

  beforeEach(() => {
    sessions = { connect: vi.fn(), disconnect: vi.fn().mockResolvedValue(undefined) }
    getTractiveAccountStatus = vi.fn()
    service = new TractiveAccountService(
      sessions as unknown as TractiveSessionService,
      { getTractiveAccountStatus } as unknown as UsersService,
    )
  })

  it('reports the connected account from the users service', async () => {
    getTractiveAccountStatus.mockResolvedValue({
      connected: true,
      email: 'owner@example.com',
      sessionExpiresAt: new Date('2026-12-13T00:00:00Z'),
    })

    expect(await service.get(user)).toEqual({
      connected: true,
      email: 'owner@example.com',
      sessionExpiresAt: '2026-12-13T00:00:00.000Z',
    })
  })

  it('reports a user with no Tractive account as disconnected', async () => {
    getTractiveAccountStatus.mockResolvedValue({
      connected: false,
      email: null,
      sessionExpiresAt: null,
    })

    expect(await service.get(user)).toEqual({
      connected: false,
      email: null,
      sessionExpiresAt: null,
    })
    expect(getTractiveAccountStatus).toHaveBeenCalledWith('user-1')
  })

  it('connects an account Tractive accepts', async () => {
    const credentials = { email: 'owner@example.com', password: 'secret' }
    sessions.connect.mockResolvedValue({
      userId: 't-1',
      accessToken: 'a',
      expiresAt: new Date('2026-12-13T00:00:00Z'),
    })

    expect(await service.connect(user, credentials)).toEqual({
      connected: true,
      email: 'owner@example.com',
      sessionExpiresAt: '2026-12-13T00:00:00.000Z',
    })
    expect(sessions.connect).toHaveBeenCalledWith(user, credentials)
  })

  it('disconnects the account', async () => {
    await service.disconnect(user)
    expect(sessions.disconnect).toHaveBeenCalledWith(user)
  })
})
