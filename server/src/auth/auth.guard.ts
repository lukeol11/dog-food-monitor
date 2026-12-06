import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Reflector } from '@nestjs/core'
import type { Request } from 'express'
import type { DecodedIdToken } from 'firebase-admin/auth'
import { FirebaseAuthService } from './firebase-auth.service.js'
import { IS_PUBLIC } from './public.decorator.js'

export type AuthenticatedRequest = Request & { user: DecodedIdToken }

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly enabled: boolean

  constructor(
    config: ConfigService,
    private readonly reflector: Reflector,
    private readonly firebaseAuth: FirebaseAuthService,
  ) {
    this.enabled = config.get<string>('AUTH_ENABLED') !== 'false'
    if (!this.enabled) {
      if (config.get<string>('NODE_ENV') === 'production') {
        throw new Error('AUTH_ENABLED=false is not allowed when NODE_ENV=production')
      }
      new Logger(AuthGuard.name).warn('AUTH_ENABLED=false: all routes are unauthenticated')
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.enabled) return true

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) return true

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>()
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1]
    if (!token) throw new UnauthorizedException('Missing bearer token')

    try {
      req.user = await this.firebaseAuth.verifyIdToken(token)
      return true
    } catch {
      throw new UnauthorizedException('Invalid or expired token')
    }
  }
}
