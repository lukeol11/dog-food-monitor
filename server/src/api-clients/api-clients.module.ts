import { CacheModule } from '@nestjs/cache-manager'
import { Module } from '@nestjs/common'
import { APP_FILTER } from '@nestjs/core'
import { UsersModule } from '../users/users.module.js'
import { TractiveApiClient } from './tractive/tractive-api-client.service.js'
import { TractiveExceptionFilter } from './tractive/tractive-exception.filter.js'
import { TractiveHttp } from './tractive/tractive-http.js'
import { TractiveSessionService } from './tractive/tractive-session.service.js'

@Module({
  imports: [UsersModule, CacheModule.register()],
  providers: [
    TractiveHttp,
    TractiveApiClient,
    TractiveSessionService,
    { provide: APP_FILTER, useClass: TractiveExceptionFilter },
  ],
  exports: [TractiveApiClient, TractiveSessionService],
})
export class ApiClientsModule {}
