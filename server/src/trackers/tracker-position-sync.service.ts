import { Injectable, Logger } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'
import dayjs, { type Dayjs } from 'dayjs'
import type { PositionDto } from '../api-clients/tractive/dto/position.dto.js'
import { TractiveApiClient } from '../api-clients/tractive/tractive-api-client.service.js'
import type { User } from '../generated/prisma/client.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { UsersService } from '../users/users.service.js'

const TRACTIVE_RETENTION_HOURS = 24

@Injectable()
export class TrackerPositionSyncService {
  private readonly logger = new Logger(TrackerPositionSyncService.name)

  constructor(
    private readonly users: UsersService,
    private readonly tractive: TractiveApiClient,
    private readonly prisma: PrismaService,
  ) {}

  @Cron(CronExpression.EVERY_30_MINUTES)
  async syncAll(): Promise<void> {
    const users = await this.users.findAllWithTractiveAccount()
    await Promise.all(
      users.map((user) =>
        this.syncUser(user).catch((err: unknown) => {
          this.logger.warn(`Could not sync positions for user ${user.id}: ${String(err)}`)
        }),
      ),
    )
  }

  async syncUser(user: User, now: Dayjs = dayjs()): Promise<void> {
    const trackerIds = await this.tractive.getTrackerIds(user)
    await Promise.all(
      trackerIds.map((trackerId) =>
        this.syncTracker(user, trackerId, now).catch((err: unknown) => {
          this.logger.warn(`Could not sync positions for tracker ${trackerId}: ${String(err)}`)
        }),
      ),
    )
  }

  async syncTracker(user: User, trackerId: string, now: Dayjs = dayjs()): Promise<number> {
    const latest = await this.prisma.trackerPosition.findFirst({
      where: { trackerId },
      orderBy: { time: 'desc' },
      select: { time: true },
    })
    const retentionStart = now.subtract(TRACTIVE_RETENTION_HOURS, 'hour')
    const afterLatest = latest && dayjs(latest.time).add(1, 'second')
    const from = afterLatest?.isAfter(retentionStart) ? afterLatest : retentionStart
    if (!from.isBefore(now)) return 0

    const segments = await this.tractive.getPositionHistory(
      user,
      trackerId,
      from.toISOString(),
      now.toISOString(),
    )
    return this.save(trackerId, segments.flat())
  }

  async save(trackerId: string, positions: PositionDto[]): Promise<number> {
    if (!positions.length) return 0
    const { count } = await this.prisma.trackerPosition.createMany({
      data: positions.map((position) => toRow(trackerId, position)),
      skipDuplicates: true,
    })
    return count
  }
}

function toRow(trackerId: string, position: PositionDto) {
  return {
    trackerId,
    time: dayjs(position.time).toDate(),
    latitude: position.latlong[0],
    longitude: position.latlong[1],
    altitudeM: position.alt,
    speed: position.speed ?? null,
    courseDeg: position.course ?? null,
    positionUncertaintyM: position.posUncertainty,
    sensorUsed: position.sensorUsed,
  }
}
