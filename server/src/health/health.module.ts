import { Module } from '@nestjs/common'
import { TerminusModule } from '@nestjs/terminus'
import { HealthController } from './health.controller.js'
import { FirebaseHealthIndicator } from './firebase.health.js'
import { TractiveHealthIndicator } from './tractive.health.js'

@Module({
  imports: [TerminusModule],
  controllers: [HealthController],
  providers: [TractiveHealthIndicator, FirebaseHealthIndicator],
})
export class HealthModule {}
