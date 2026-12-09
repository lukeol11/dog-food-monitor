import { MiddlewareConsumer, Module, NestModule, ValidationPipe } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { APP_PIPE } from '@nestjs/core'
import { ScheduleModule } from '@nestjs/schedule'
import { AuthModule } from './auth/auth.module.js'
import { HealthModule } from './health/health.module.js'
import { RequestLoggerMiddleware } from './logging/request-logger.middleware.js'
import { PetsModule } from './pets/pets.module.js'
import { PrismaModule } from './prisma/prisma.module.js'
import { TrackersModule } from './trackers/trackers.module.js'
import { TractiveAccountModule } from './tractive-account/tractive-account.module.js'
import { UsersModule } from './users/users.module.js'
import { WeatherModule } from './weather/weather.module.js'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    AuthModule,
    PrismaModule,
    UsersModule,
    PetsModule,
    TrackersModule,
    TractiveAccountModule,
    WeatherModule,
    HealthModule,
  ],
  providers: [
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes('{*path}')
  }
}
