import { ConflictException, Injectable } from '@nestjs/common'
import { EncryptionService } from '../crypto/encryption.service.js'
import { Prisma, type User } from '../generated/prisma/client.js'
import { PrismaService } from '../prisma/prisma.service.js'
import type { TractiveCredentials, TractiveToken } from '../api-clients/tractive/tractive-http.js'

export interface FirebaseIdentity {
  uid: string
  email: string
  name?: string
}

export interface TractiveAccount {
  credentials: TractiveCredentials
  token?: TractiveToken
}

export interface TractiveAccountStatus {
  connected: boolean
  email: string | null
  sessionExpiresAt: Date | null
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  findByFirebaseUid(uid: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { firebaseUid: uid } })
  }

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } })
  }

  async create(
    identity: FirebaseIdentity,
    data: { name: string; timezone: string },
  ): Promise<User> {
    try {
      return await this.prisma.user.create({
        data: { firebaseUid: identity.uid, email: identity.email, ...data },
      })
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('An account with this email address already exists')
      }
      throw err
    }
  }

  findAllWithTractiveAccount(): Promise<User[]> {
    return this.prisma.user.findMany({ where: { tractiveAccount: { isNot: null } } })
  }

  update(userId: string, data: { name?: string; timezone?: string }): Promise<User> {
    return this.prisma.user.update({ where: { id: userId }, data })
  }

  async getTractiveAccountStatus(userId: string): Promise<TractiveAccountStatus> {
    const account = await this.prisma.tractiveAccount.findUnique({
      where: { userId },
      select: { email: true, sessionExpiresAt: true },
    })
    return {
      connected: Boolean(account),
      email: account?.email ?? null,
      sessionExpiresAt: account?.sessionExpiresAt ?? null,
    }
  }

  async getTractiveAccount(userId: string): Promise<TractiveAccount | null> {
    const account = await this.prisma.tractiveAccount.findUnique({ where: { userId } })
    if (!account) return null

    const { tractiveUserId, sessionToken, sessionExpiresAt } = account
    return {
      credentials: {
        email: account.email,
        password: this.encryption.decrypt(account.password),
      },
      token:
        tractiveUserId && sessionToken && sessionExpiresAt
          ? {
              userId: tractiveUserId,
              accessToken: this.encryption.decrypt(sessionToken),
              expiresAt: sessionExpiresAt,
            }
          : undefined,
    }
  }

  async saveTractiveAccount(
    userId: string,
    credentials: TractiveCredentials,
    token: TractiveToken,
  ): Promise<void> {
    const data = {
      email: credentials.email,
      password: this.encryption.encrypt(credentials.password),
      ...this.sessionFields(token),
    }
    await this.prisma.tractiveAccount.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    })
  }

  async saveTractiveSession(userId: string, email: string, token: TractiveToken): Promise<void> {
    await this.prisma.tractiveAccount.updateMany({
      where: { userId, email },
      data: this.sessionFields(token),
    })
  }

  async clearTractiveAccount(userId: string): Promise<void> {
    await this.prisma.tractiveAccount.deleteMany({ where: { userId } })
  }

  private sessionFields(token: TractiveToken) {
    return {
      tractiveUserId: token.userId,
      sessionToken: this.encryption.encrypt(token.accessToken),
      sessionExpiresAt: token.expiresAt,
    }
  }
}
