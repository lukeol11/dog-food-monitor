import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { TractiveModule } from './tractive/tractive.module.js'
import { HealthModule } from './health/health.module.js'

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), TractiveModule, HealthModule],
})
export class AppModule {}
