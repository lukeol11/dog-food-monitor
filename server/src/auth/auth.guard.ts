import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Reflector } from '@nestjs/core'
import type { Request } from 'express'
import type { User } from '../generated/prisma/client.js'
import { UsersService, type FirebaseIdentity } from '../users/users.service.js'
import { ALLOW_UNREGISTERED } from './allow-unregistered.decorator.js'
import { FirebaseAuthService } from './firebase-auth.service.js'
import { IS_PUBLIC } from './public.decorator.js'

export type AuthenticatedRequest = Request & { identity: FirebaseIdentity; user?: User }

const LOCAL_DEV_IDENTITY: FirebaseIdentity = {
  uid: 'local-dev',
  email: 'dev@localhost',
  name: 'Local developer',
}

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name)
  private readonly enabled: boolean
  private readonly devEmail: string | undefined

  constructor(
    config: ConfigService,
    private readonly reflector: Reflector,
    private readonly firebaseAuth: FirebaseAuthService,
    private readonly users: UsersService,
  ) {
    this.enabled = config.get<string>('AUTH_ENABLED') !== 'false'
    this.devEmail = config.get<string>('AUTH_DEV_EMAIL') || undefined
    if (!this.enabled) {
      if (config.get<string>('NODE_ENV') === 'production') {
        throw new Error('AUTH_ENABLED=false is not allowed when NODE_ENV=production')
      }
      this.logger.warn(
        `AUTH_ENABLED=false: all requests act as ${this.devEmail ?? LOCAL_DEV_IDENTITY.email}`,
      )
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()]
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>()
    const identity = this.enabled ? await this.verify(req) : await this.devIdentity()
    const { email } = req.query
    if (
      this.enabled &&
      typeof email === 'string' &&
      email.toLowerCase() !== identity.email.toLowerCase()
    ) {
      throw new ForbiddenException('email does not match the signed-in account')
    }

    req.identity = identity
    req.user = await this.findUser(identity)
    if (!req.user && !this.reflector.getAllAndOverride<boolean>(ALLOW_UNREGISTERED, targets)) {
      throw new ForbiddenException('Account setup required')
    }
    return true
  }

  private async devIdentity(): Promise<FirebaseIdentity> {
    const email = this.devEmail
    if (!email) return LOCAL_DEV_IDENTITY
    const user = await this.lookUp(email, () => this.users.findByEmail(email))
    if (!user) return { ...LOCAL_DEV_IDENTITY, email }
    return { uid: user.firebaseUid, email: user.email, name: user.name ?? undefined }
  }

  private findUser(identity: FirebaseIdentity): Promise<User | undefined> {
    return this.lookUp(identity.uid, () => this.users.findByFirebaseUid(identity.uid))
  }

  private async lookUp(
    description: string,
    find: () => Promise<User | null>,
  ): Promise<User | undefined> {
    try {
      return (await find()) ?? undefined
    } catch (err) {
      this.logger.error(`Could not look up user ${description}: ${String(err)}`)
      throw new ServiceUnavailableException('Could not load your account, try again shortly')
    }
  }

  private async verify(req: Request): Promise<FirebaseIdentity> {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1]
    if (!token) throw new UnauthorizedException('Missing bearer token')

    let decoded
    try {
      decoded = await this.firebaseAuth.verifyIdToken(token)
    } catch {
      throw new UnauthorizedException('Invalid or expired token')
    }
    if (!decoded.email) throw new UnauthorizedException('Firebase account has no email address')
    if (!decoded.email_verified) {
      throw new ForbiddenException('Verify your email address before signing in')
    }
    return { uid: decoded.uid, email: decoded.email, name: decoded.name as string | undefined }
  }
}
