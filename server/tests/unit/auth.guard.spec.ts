import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Reflector } from '@nestjs/core'
import { ALLOW_UNREGISTERED } from '../../src/auth/allow-unregistered.decorator.js'
import { AuthGuard } from '../../src/auth/auth.guard.js'
import type { FirebaseAuthService } from '../../src/auth/firebase-auth.service.js'
import type { UsersService } from '../../src/users/users.service.js'

const publicHandler = () => {}
const protectedHandler = () => {}
const unregisteredHandler = () => {}

const reflector = {
  getAllAndOverride: (key: string, [handler]: unknown[]) =>
    handler === (key === ALLOW_UNREGISTERED ? unregisteredHandler : publicHandler),
} as unknown as Reflector

function createContext(
  authorization?: string,
  isPublic = false,
  query: object = {},
  handler = isPublic ? publicHandler : protectedHandler,
) {
  const req: {
    headers: { authorization?: string }
    query: object
    user?: unknown
    identity?: unknown
  } = {
    headers: { authorization },
    query,
  }
  const context = {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext
  return { context, req }
}

describe('AuthGuard', () => {
  let verifyIdToken: ReturnType<typeof vi.fn>
  let findByFirebaseUid: ReturnType<typeof vi.fn>
  let findByEmail: ReturnType<typeof vi.fn>
  let guard: AuthGuard

  const createGuard = (env: Record<string, string> = {}) =>
    new AuthGuard(
      new ConfigService(env),
      reflector,
      { verifyIdToken } as unknown as FirebaseAuthService,
      { findByFirebaseUid, findByEmail } as unknown as UsersService,
    )

  beforeEach(() => {
    verifyIdToken = vi.fn()
    findByFirebaseUid = vi.fn().mockImplementation((uid) => ({ id: 'db-user', firebaseUid: uid }))
    findByEmail = vi.fn().mockResolvedValue(null)
    guard = createGuard()
  })

  it('lets public routes through without a token', async () => {
    await expect(guard.canActivate(createContext(undefined, true).context)).resolves.toBe(true)
    expect(verifyIdToken).not.toHaveBeenCalled()
    expect(findByFirebaseUid).not.toHaveBeenCalled()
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

  it('verifies the token with Firebase and puts the matching user on req.user', async () => {
    verifyIdToken.mockResolvedValue({
      uid: 'firebase-1',
      email: 'jane@example.com',
      email_verified: true,
      name: 'Jane',
    })
    const { context, req } = createContext('Bearer id-token')

    await expect(guard.canActivate(context)).resolves.toBe(true)
    expect(verifyIdToken).toHaveBeenCalledWith('id-token')
    expect(findByFirebaseUid).toHaveBeenCalledWith('firebase-1')
    expect(req.user).toEqual({ id: 'db-user', firebaseUid: 'firebase-1' })
    expect(req.identity).toEqual({ uid: 'firebase-1', email: 'jane@example.com', name: 'Jane' })
  })

  it('turns a database failure during the user lookup into 503', async () => {
    verifyIdToken.mockResolvedValue({
      uid: 'firebase-1',
      email: 'jane@example.com',
      email_verified: true,
    })
    findByFirebaseUid.mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:5432'))
    const { context, req } = createContext('Bearer id-token')

    await expect(guard.canActivate(context)).rejects.toThrow(
      new ServiceUnavailableException('Could not load your account, try again shortly'),
    )
    expect(req.user).toBeUndefined()
  })

  describe('a Firebase account with no user record', () => {
    beforeEach(() => {
      verifyIdToken.mockResolvedValue({
        uid: 'firebase-2',
        email: 'new@example.com',
        email_verified: true,
      })
      findByFirebaseUid.mockResolvedValue(null)
    })

    it('is refused with 403 on ordinary routes', async () => {
      await expect(guard.canActivate(createContext('Bearer id-token').context)).rejects.toThrow(
        new ForbiddenException('Account setup required'),
      )
    })

    it('reaches routes that allow unregistered accounts, with only the identity set', async () => {
      const { context, req } = createContext('Bearer id-token', false, {}, unregisteredHandler)

      await expect(guard.canActivate(context)).resolves.toBe(true)
      expect(req.user).toBeUndefined()
      expect(req.identity).toEqual({ uid: 'firebase-2', email: 'new@example.com' })
    })
  })

  it('rejects a Firebase account without an email address', async () => {
    verifyIdToken.mockResolvedValue({ uid: 'firebase-1' })
    await expect(guard.canActivate(createContext('Bearer id-token').context)).rejects.toThrow(
      new UnauthorizedException('Firebase account has no email address'),
    )
    expect(findByFirebaseUid).not.toHaveBeenCalled()
  })

  it('refuses a Firebase account whose email is not verified', async () => {
    verifyIdToken.mockResolvedValue({ uid: 'firebase-1', email: 'jane@example.com' })
    await expect(guard.canActivate(createContext('Bearer id-token').context)).rejects.toThrow(
      new ForbiddenException('Verify your email address before signing in'),
    )
    expect(findByFirebaseUid).not.toHaveBeenCalled()
  })

  it('turns a token Firebase rejects into 401', async () => {
    verifyIdToken.mockRejectedValue(new Error('auth/id-token-expired'))
    await expect(guard.canActivate(createContext('Bearer old-token').context)).rejects.toThrow(
      new UnauthorizedException('Invalid or expired token'),
    )
  })

  describe('email query parameter', () => {
    beforeEach(() => {
      verifyIdToken.mockResolvedValue({
        uid: 'firebase-1',
        email: 'jane@example.com',
        email_verified: true,
      })
    })

    it.each([['jane@example.com'], ['Jane@Example.com']])(
      'allows a request whose email matches the token (%s)',
      async (email) => {
        const { context } = createContext('Bearer id-token', false, { email })
        await expect(guard.canActivate(context)).resolves.toBe(true)
      },
    )

    it('rejects a request for another account with 403 before touching the database', async () => {
      const { context, req } = createContext('Bearer id-token', false, {
        email: 'someone-else@example.com',
      })
      await expect(guard.canActivate(context)).rejects.toThrow(
        new ForbiddenException('email does not match the signed-in account'),
      )
      expect(findByFirebaseUid).not.toHaveBeenCalled()
      expect(req.user).toBeUndefined()
    })

    it('still requires a valid token when an email is given', async () => {
      const { context } = createContext(undefined, false, { email: 'jane@example.com' })
      await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException)
    })
  })

  describe('AUTH_ENABLED', () => {
    it('acts as the local developer without a token when false', async () => {
      const disabled = createGuard({ AUTH_ENABLED: 'false' })
      const { context, req } = createContext()

      await expect(disabled.canActivate(context)).resolves.toBe(true)
      expect(verifyIdToken).not.toHaveBeenCalled()
      expect(findByFirebaseUid).toHaveBeenCalledWith('local-dev')
      expect(req.identity).toMatchObject({ uid: 'local-dev', email: 'dev@localhost' })
    })

    it('acts as the user with AUTH_DEV_EMAIL when false', async () => {
      findByEmail.mockResolvedValue({
        id: 'jane-id',
        firebaseUid: 'jane-uid',
        email: 'jane@example.com',
        name: 'Jane',
      })
      const disabled = createGuard({ AUTH_ENABLED: 'false', AUTH_DEV_EMAIL: 'Jane@example.com' })
      const { context, req } = createContext()

      await expect(disabled.canActivate(context)).resolves.toBe(true)
      expect(findByEmail).toHaveBeenCalledWith('Jane@example.com')
      expect(findByFirebaseUid).toHaveBeenCalledWith('jane-uid')
      expect(req.identity).toEqual({ uid: 'jane-uid', email: 'jane@example.com', name: 'Jane' })
    })

    it('uses AUTH_DEV_EMAIL for the local developer when no user has it', async () => {
      const disabled = createGuard({ AUTH_ENABLED: 'false', AUTH_DEV_EMAIL: 'new@example.com' })
      const { context, req } = createContext()

      await disabled.canActivate(context)

      expect(req.identity).toMatchObject({ uid: 'local-dev', email: 'new@example.com' })
    })

    it('ignores AUTH_DEV_EMAIL when true', async () => {
      const enabled = createGuard({ AUTH_ENABLED: 'true', AUTH_DEV_EMAIL: 'jane@example.com' })
      await expect(enabled.canActivate(createContext().context)).rejects.toBeInstanceOf(
        UnauthorizedException,
      )
      expect(findByEmail).not.toHaveBeenCalled()
    })

    it('returns 503 when the AUTH_DEV_EMAIL lookup fails', async () => {
      findByEmail.mockRejectedValue(new Error('connection refused'))
      const disabled = createGuard({ AUTH_ENABLED: 'false', AUTH_DEV_EMAIL: 'jane@example.com' })
      await expect(disabled.canActivate(createContext().context)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      )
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
