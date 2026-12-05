import { Controller, Get } from '@nestjs/common'
import { HealthCheck, HealthCheckService } from '@nestjs/terminus'
import { TractiveHealthIndicator } from './tractive.health.js'

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly tractive: TractiveHealthIndicator,
  ) {}

  @Get('live')
  @HealthCheck()
  live() {
    return this.health.check([])
  }

  @Get('dependencies')
  @HealthCheck()
  dependencies() {
    return this.health.check([
      () => this.tractive.checkGraphApi(),
      () => this.tractive.checkApsApi(),
    ])
  }
}
