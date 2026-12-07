import { Injectable, Logger } from '@nestjs/common'
import type { User } from '../../generated/prisma/client.js'
import { UsersService } from '../../users/users.service.js'
import {
  TractiveApiError,
  TractiveCredentialsRejectedError,
  TractiveHttp,
  TractiveNotConnectedError,
  type TractiveCredentials,
  type TractiveToken,
} from './tractive-http.js'
import { TractiveSession } from './tractive-session.js'

@Injectable()
export class TractiveSessionService {
  private readonly logger = new Logger(TractiveSessionService.name)
  private readonly sessions = new Map<string, TractiveSession>()

  constructor(
    private readonly http: TractiveHttp,
    private readonly users: UsersService,
  ) {}

  async forUser(user: User): Promise<TractiveSession> {
    const cached = this.sessions.get(user.id)
    if (cached) return cached

    const account = await this.users.getTractiveAccount(user.id)
    if (!account) throw new TractiveNotConnectedError('No Tractive account connected')

    const session = this.createSession(user.id, account.credentials, account.token)
    this.sessions.set(user.id, session)
    return session
  }

  async connect(user: User, credentials: TractiveCredentials): Promise<TractiveToken> {
    const token = await this.http.login(credentials).catch((err: unknown) => {
      if (
        err instanceof TractiveApiError &&
        err.status >= 400 &&
        err.status < 500 &&
        err.status !== 429
      ) {
        throw new TractiveCredentialsRejectedError('Tractive rejected these credentials')
      }
      throw err
    })
    await this.users.saveTractiveAccount(user.id, credentials, token)
    this.sessions.set(user.id, this.createSession(user.id, credentials, token))
    return token
  }

  async disconnect(user: User): Promise<void> {
    this.sessions.delete(user.id)
    await this.users.clearTractiveAccount(user.id)
  }

  private createSession(
    userId: string,
    credentials: TractiveCredentials,
    token?: TractiveToken,
  ): TractiveSession {
    return new TractiveSession(this.http, credentials, {
      token,
      onLogin: async (newToken) => {
        try {
          await this.users.saveTractiveSession(userId, credentials.email, newToken)
        } catch (err) {
          this.logger.warn(`Could not save Tractive session for user ${userId}: ${String(err)}`)
        }
      },
    })
  }
}
