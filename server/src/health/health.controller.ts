import { Controller, Get } from '@nestjs/common'
import { HealthCheck, HealthCheckService, PrismaHealthIndicator } from '@nestjs/terminus'
import { PrismaService } from '../prisma/prisma.service.js'
import { TractiveHealthIndicator } from './tractive.health.js'

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly tractive: TractiveHealthIndicator,
    private readonly prismaHealth: PrismaHealthIndicator,
    private readonly prisma: PrismaService,
  ) {}

  @Get('live')
  @HealthCheck()
  live() {
    return this.health.check([])
  }

  @Get('ready')
  @HealthCheck()
  ready() {
    return this.health.check([
      () => this.prismaHealth.pingCheck('database', this.prisma, { timeout: 3000 }),
    ])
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
