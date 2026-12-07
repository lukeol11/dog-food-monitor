import { CacheModule } from '@nestjs/cache-manager'
import { Module } from '@nestjs/common'
import { APP_FILTER } from '@nestjs/core'
import { UsersModule } from '../users/users.module.js'
import { OpenWeatherMapApiClient } from './open-weather-map/open-weather-map-api-client.service.js'
import { OpenWeatherMapExceptionFilter } from './open-weather-map/open-weather-map-exception.filter.js'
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
    OpenWeatherMapApiClient,
    { provide: APP_FILTER, useClass: TractiveExceptionFilter },
    { provide: APP_FILTER, useClass: OpenWeatherMapExceptionFilter },
  ],
  exports: [CacheModule, TractiveApiClient, TractiveSessionService, OpenWeatherMapApiClient],
})
export class ApiClientsModule {}
