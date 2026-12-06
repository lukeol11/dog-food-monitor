import { UnauthorizedException, type ExecutionContext } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Reflector } from '@nestjs/core'
import { AuthGuard } from '../../src/auth/auth.guard.js'
import type { FirebaseAuthService } from '../../src/auth/firebase-auth.service.js'

const publicHandler = () => {}
const protectedHandler = () => {}

const reflector = {
  getAllAndOverride: (_: string, [handler]: unknown[]) => handler === publicHandler,
} as unknown as Reflector

function createContext(authorization?: string, isPublic = false) {
  const req: { headers: { authorization?: string }; user?: unknown } = {
    headers: { authorization },
  }
  const context = {
    getHandler: () => (isPublic ? publicHandler : protectedHandler),
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext
  return { context, req }
}

describe('AuthGuard', () => {
  let verifyIdToken: ReturnType<typeof vi.fn>
  let guard: AuthGuard

  const createGuard = (env: Record<string, string> = {}) =>
    new AuthGuard(new ConfigService(env), reflector, {
      verifyIdToken,
    } as unknown as FirebaseAuthService)

  beforeEach(() => {
    verifyIdToken = vi.fn()
    guard = createGuard()
  })

  it('lets public routes through without a token', async () => {
    await expect(guard.canActivate(createContext(undefined, true).context)).resolves.toBe(true)
    expect(verifyIdToken).not.toHaveBeenCalled()
  })

  it.each([
    ['no Authorization header', undefined],
    ['a non-bearer header', 'Basic abc'],
    ['an empty bearer token', 'Bearer '],
  ])('rejects %s with 401 without contacting Firebase', async (_, header) => {
    await expect(guard.canActivate(createContext(header).context)).rejects.toThrow(
      new UnauthorizedException('Missing bearer token'),
    )
    expect(verifyIdToken).not.toHaveBeenCalled()
  })

  it('verifies the token with Firebase and puts the decoded token on req.user', async () => {
    const decoded = { uid: 'user-1', email: 'jane@example.com' }
    verifyIdToken.mockResolvedValue(decoded)
    const { context, req } = createContext('Bearer id-token')

    await expect(guard.canActivate(context)).resolves.toBe(true)
    expect(verifyIdToken).toHaveBeenCalledWith('id-token')
    expect(req.user).toEqual(decoded)
  })

  it('turns a token Firebase rejects into 401', async () => {
    verifyIdToken.mockRejectedValue(new Error('auth/id-token-expired'))
    await expect(guard.canActivate(createContext('Bearer old-token').context)).rejects.toThrow(
      new UnauthorizedException('Invalid or expired token'),
    )
  })

  describe('AUTH_ENABLED', () => {
    it('allows every route without a token when false', async () => {
      const disabled = createGuard({ AUTH_ENABLED: 'false' })
      await expect(disabled.canActivate(createContext().context)).resolves.toBe(true)
      expect(verifyIdToken).not.toHaveBeenCalled()
    })

    it('refuses to start disabled in production', () => {
      expect(() => createGuard({ AUTH_ENABLED: 'false', NODE_ENV: 'production' })).toThrow(
        'AUTH_ENABLED=false is not allowed when NODE_ENV=production',
      )
    })

    it('still enforces tokens when true', async () => {
      const enabled = createGuard({ AUTH_ENABLED: 'true' })
      await expect(enabled.canActivate(createContext().context)).rejects.toBeInstanceOf(
        UnauthorizedException,
      )
    })
  })
})
