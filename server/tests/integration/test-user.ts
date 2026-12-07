import type { ExecutionContext } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { randomBytes } from 'node:crypto'
import { EncryptionService } from '../../src/crypto/encryption.service.js'
import type { TractiveAccount, User } from '../../src/generated/prisma/client.js'

export const TEST_ENCRYPTION_KEY = randomBytes(32).toString('base64')

export const testEncryption = new EncryptionService(
  new ConfigService({ ENCRYPTION_KEY: TEST_ENCRYPTION_KEY }),
)

export function createTestUser(overrides: Partial<User> = {}): User {
  return {
    id: '7f9c2a4e-0000-4000-8000-000000000001',
    firebaseUid: 'firebase-1',
    email: 'owner@example.com',
    name: 'Owner',
    timezone: 'UTC',
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  }
}

export function createTractiveAccount(userId: string, password: string): TractiveAccount {
  return {
    userId,
    email: 'test@example.com',
    password: testEncryption.encrypt(password),
    tractiveUserId: null,
    sessionToken: null,
    sessionExpiresAt: null,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
  }
}

export const TEST_IDENTITY = { uid: 'firebase-1', email: 'owner@example.com', name: 'Owner' }

export function signedInAs(user: () => User | undefined) {
  return {
    canActivate: (context: ExecutionContext) => {
      const req = context.switchToHttp().getRequest<{ user?: User; identity: unknown }>()
      req.identity = TEST_IDENTITY
      req.user = user()
      return true
    },
  }
}
