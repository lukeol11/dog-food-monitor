import { Injectable } from '@nestjs/common'
import type { TractiveCredentials } from '../api-clients/tractive/tractive-http.js'
import { TractiveSessionService } from '../api-clients/tractive/tractive-session.service.js'
import type { User } from '../generated/prisma/client.js'
import { UsersService } from '../users/users.service.js'
import { TractiveAccountDto } from './dto/tractive-account.dto.js'

@Injectable()
export class TractiveAccountService {
  constructor(
    private readonly sessions: TractiveSessionService,
    private readonly users: UsersService,
  ) {}

  async get(user: User): Promise<TractiveAccountDto> {
    const status = await this.users.getTractiveAccountStatus(user.id)
    return { ...status, sessionExpiresAt: status.sessionExpiresAt?.toISOString() ?? null }
  }

  async connect(user: User, credentials: TractiveCredentials): Promise<TractiveAccountDto> {
    const token = await this.sessions.connect(user, credentials)
    return {
      connected: true,
      email: credentials.email,
      sessionExpiresAt: token.expiresAt.toISOString(),
    }
  }

  disconnect(user: User): Promise<void> {
    return this.sessions.disconnect(user)
  }
}
