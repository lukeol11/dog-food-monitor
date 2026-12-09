import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import dayjs, { type Dayjs } from 'dayjs'
import type { HealthOverviewDto } from '../api-clients/tractive/dto/health-overview.dto.js'
import { TractiveApiClient } from '../api-clients/tractive/tractive-api-client.service.js'
import { Prisma, type User } from '../generated/prisma/client.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { UsersService } from '../users/users.service.js'
import { localDate, toDbDate } from './local-date.js'
import { type PetHealthWithSegments, withSegments } from './pet-health.query.js'

@Injectable()
export class PetHealthSyncService {
  private readonly logger = new Logger(PetHealthSyncService.name)

  constructor(
    private readonly users: UsersService,
    private readonly tractive: TractiveApiClient,
    private readonly prisma: PrismaService,
  ) {}

  @Cron('55 * * * *')
  async syncAll(): Promise<void> {
    const users = await this.users.findAllWithTractiveAccount()
    await Promise.all(
      users.map((user) =>
        this.syncUser(user).catch((err: unknown) => {
          this.logger.warn(`Could not sync pet health for user ${user.id}: ${String(err)}`)
        }),
      ),
    )
  }

  async syncUser(user: User, now: Dayjs = dayjs()): Promise<void> {
    const petIds = await this.tractive.getPetIds(user)
    await Promise.all(
      petIds.map((petId) =>
        this.syncPet(user, petId, now).catch((err: unknown) => {
          this.logger.warn(`Could not sync health for pet ${petId}: ${String(err)}`)
        }),
      ),
    )
  }

  async syncPet(
    user: User,
    petId: string,
    now: Dayjs = dayjs(),
    { fresh = false }: { fresh?: boolean } = {},
  ): Promise<PetHealthWithSegments | null> {
    const pet = await this.tractive.getPet(user, petId)
    if (!pet.deviceId) return null
    const health = await this.tractive.getHealthOverview(user, petId, { fresh })
    const date = toDbDate(tractiveDay(health, user.timezone, now))
    const data = toRow(health)
    const segments = toSegments(health)
    const upsert = () =>
      this.prisma.petHealth.upsert({
        where: { petId_trackerId_date: { petId, trackerId: pet.deviceId, date } },
        create: {
          petId,
          trackerId: pet.deviceId,
          date,
          ...data,
          stateSegments: { create: segments },
        },
        update: { ...data, stateSegments: { deleteMany: {}, create: segments } },
        ...withSegments,
      })
    try {
      return await upsert()
    } catch (err) {
      if (!isUniqueViolation(err)) throw err
      return upsert()
    }
  }
}

export function tractiveDay(health: HealthOverviewDto, timezone: string, now: Dayjs): string {
  const { segments } = health.stateTimeline
  if (!segments.length) return localDate(timezone, now)
  const elapsedSeconds = Math.max(
    ...segments.map(
      ({ startOffsetSeconds, durationSeconds }) => startOffsetSeconds + durationSeconds,
    ),
  )
  const dayStart = dayjs(health.activityDataSyncedAt).subtract(elapsedSeconds, 'second')
  return localDate(timezone, dayStart.add(12, 'hour'))
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'
}

function toRow(health: HealthOverviewDto) {
  return {
    activityDataSyncedAt: dayjs(health.activityDataSyncedAt).toDate(),
    activeMinutes: health.activity.minutesActive,
    activeMinutesGoal: health.activity.minutesGoal,
    hourlyActiveMinutes: health.activity.hourlyDistribution,
    hourlyVeryActiveMinutes: health.activity.hourlyDistributionVeryActive,
    daySleepMinutes: health.sleep.minutesDaySleep,
    nightSleepMinutes: health.sleep.minutesNightSleep,
    calmMinutes: health.sleep.minutesCalm,
    barkStatus: health.bark.status,
    restingHeartRateStatus: health.restingHeartRate.status,
    restingRespiratoryRateStatus: health.restingRespiratoryRate.status,
    scratchStatus: health.scratch.status,
  }
}

function toSegments(health: HealthOverviewDto) {
  return health.stateTimeline.segments.map(({ startOffsetSeconds, durationSeconds, state }) => ({
    startOffsetSeconds,
    durationSeconds,
    state,
  }))
}
