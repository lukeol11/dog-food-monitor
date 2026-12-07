import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { UsersModule } from '../users/users.module.js'
import { AuthGuard } from './auth.guard.js'
import { FirebaseAuthService } from './firebase-auth.service.js'

@Module({
  imports: [UsersModule],
  providers: [FirebaseAuthService, AuthGuard, { provide: APP_GUARD, useExisting: AuthGuard }],
})
export class AuthModule {}
