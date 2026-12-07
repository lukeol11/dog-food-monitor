import { ConflictException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { randomBytes } from 'node:crypto'
import { EncryptionService } from '../../src/crypto/encryption.service.js'
import { Prisma } from '../../src/generated/prisma/client.js'
import type { PrismaService } from '../../src/prisma/prisma.service.js'
import { UsersService } from '../../src/users/users.service.js'

const baseUser = {
  id: 'user-1',
  firebaseUid: 'firebase-1',
  email: 'owner@example.com',
  name: 'Owner',
  createdAt: new Date(),
  updatedAt: new Date(),
}

describe('UsersService', () => {
  let prisma: {
    user: Record<'findUnique' | 'create' | 'update', ReturnType<typeof vi.fn>>
    tractiveAccount: Record<
      'findUnique' | 'upsert' | 'updateMany' | 'deleteMany',
      ReturnType<typeof vi.fn>
    >
  }
  let encryption: EncryptionService
  let service: UsersService

  beforeEach(() => {
    prisma = {
      user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
      tractiveAccount: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
        updateMany: vi.fn(),
        deleteMany: vi.fn(),
      },
    }
    encryption = new EncryptionService(
      new ConfigService({ ENCRYPTION_KEY: randomBytes(32).toString('base64') }),
    )
    service = new UsersService(prisma as unknown as PrismaService, encryption)
  })

  it('looks a user up by Firebase uid without creating one', async () => {
    prisma.user.findUnique.mockResolvedValue(null)

    expect(await service.findByFirebaseUid('firebase-1')).toBeNull()
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { firebaseUid: 'firebase-1' } })
    expect(prisma.user.create).not.toHaveBeenCalled()
  })

  it('creates a user from the Firebase identity and the setup details', async () => {
    prisma.user.create.mockResolvedValue(baseUser)

    await service.create(
      { uid: 'firebase-1', email: 'owner@example.com', name: 'From Firebase' },
      { name: 'Owner', timezone: 'Europe/Dublin' },
    )

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: {
        firebaseUid: 'firebase-1',
        email: 'owner@example.com',
        name: 'Owner',
        timezone: 'Europe/Dublin',
      },
    })
  })

  it('turns a duplicate email into 409', async () => {
    prisma.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    )

    await expect(
      service.create(
        { uid: 'firebase-2', email: 'owner@example.com' },
        { name: 'Owner', timezone: 'UTC' },
      ),
    ).rejects.toThrow(new ConflictException('An account with this email address already exists'))
  })

  describe('getTractiveAccountStatus', () => {
    it('reports the connected Tractive login without reading secrets', async () => {
      const sessionExpiresAt = new Date('2026-12-13T00:00:00Z')
      prisma.tractiveAccount.findUnique.mockResolvedValue({
        email: 'tractive@example.com',
        sessionExpiresAt,
      })

      expect(await service.getTractiveAccountStatus('user-1')).toEqual({
        connected: true,
        email: 'tractive@example.com',
        sessionExpiresAt,
      })
      expect(prisma.tractiveAccount.findUnique).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        select: { email: true, sessionExpiresAt: true },
      })
    })

    it('reports a user with no Tractive account as disconnected', async () => {
      prisma.tractiveAccount.findUnique.mockResolvedValue(null)

      expect(await service.getTractiveAccountStatus('user-1')).toEqual({
        connected: false,
        email: null,
        sessionExpiresAt: null,
      })
    })
  })

  it('stores the Tractive password and token encrypted, never in plain text', async () => {
    const expiresAt = new Date('2026-12-13T00:00:00Z')

    await service.saveTractiveAccount(
      'user-1',
      { email: 'tractive@example.com', password: 'tractive-secret' },
      { userId: 'tractive-user-1', accessToken: 'access-token', expiresAt },
    )

    const { where, create, update } = prisma.tractiveAccount.upsert.mock.calls[0]![0]
    expect(where).toEqual({ userId: 'user-1' })
    expect(create).toEqual({ userId: 'user-1', ...update })
    expect(update).toMatchObject({
      email: 'tractive@example.com',
      tractiveUserId: 'tractive-user-1',
      sessionExpiresAt: expiresAt,
    })
    expect(update.password).not.toContain('tractive-secret')
    expect(update.sessionToken).not.toContain('access-token')
    expect(encryption.decrypt(update.password)).toBe('tractive-secret')
    expect(encryption.decrypt(update.sessionToken)).toBe('access-token')
  })

  it('stores a refreshed session encrypted, only for the Tractive account it belongs to', async () => {
    const expiresAt = new Date('2026-12-14T00:00:00Z')

    await service.saveTractiveSession('user-1', 'tractive@example.com', {
      userId: 'tractive-user-1',
      accessToken: 'new-token',
      expiresAt,
    })

    const { where, data } = prisma.tractiveAccount.updateMany.mock.calls[0]![0]
    expect(where).toEqual({ userId: 'user-1', email: 'tractive@example.com' })
    expect(data).toMatchObject({ tractiveUserId: 'tractive-user-1', sessionExpiresAt: expiresAt })
    expect(encryption.decrypt(data.sessionToken)).toBe('new-token')
  })

  describe('getTractiveAccount', () => {
    const stored = (overrides: object = {}) => ({
      userId: 'user-1',
      email: 'tractive@example.com',
      password: encryption.encrypt('tractive-secret'),
      tractiveUserId: null,
      sessionToken: null,
      sessionExpiresAt: null,
      ...overrides,
    })

    it('returns null when no Tractive account is connected', async () => {
      prisma.tractiveAccount.findUnique.mockResolvedValue(null)
      expect(await service.getTractiveAccount('user-1')).toBeNull()
    })

    it('decrypts the stored credentials and session', async () => {
      const expiresAt = new Date('2026-12-13T00:00:00Z')
      prisma.tractiveAccount.findUnique.mockResolvedValue(
        stored({
          tractiveUserId: 'tractive-user-1',
          sessionToken: encryption.encrypt('access-token'),
          sessionExpiresAt: expiresAt,
        }),
      )

      expect(await service.getTractiveAccount('user-1')).toEqual({
        credentials: { email: 'tractive@example.com', password: 'tractive-secret' },
        token: { userId: 'tractive-user-1', accessToken: 'access-token', expiresAt },
      })
    })

    it('returns credentials without a token when no session is saved', async () => {
      prisma.tractiveAccount.findUnique.mockResolvedValue(stored())

      const account = await service.getTractiveAccount('user-1')
      expect(account?.token).toBeUndefined()
    })
  })

  it('deletes the Tractive account on disconnect', async () => {
    await service.clearTractiveAccount('user-1')

    expect(prisma.tractiveAccount.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } })
  })
})
