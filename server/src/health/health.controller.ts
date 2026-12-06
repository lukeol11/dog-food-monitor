import { Controller, Get } from '@nestjs/common'
import { HealthCheck, HealthCheckService, PrismaHealthIndicator } from '@nestjs/terminus'
import { Public } from '../auth/public.decorator.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { FirebaseHealthIndicator } from './firebase.health.js'
import { TractiveHealthIndicator } from './tractive.health.js'

@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly tractive: TractiveHealthIndicator,
    private readonly firebase: FirebaseHealthIndicator,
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
      () => this.firebase.checkAuth(),
    ])
  }
}
