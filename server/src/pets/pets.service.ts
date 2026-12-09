import { CACHE_MANAGER } from '@nestjs/cache-manager'
import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common'
import type { Cache } from 'cache-manager'
import dayjs from 'dayjs'
import type { HealthOverviewDto } from '../api-clients/tractive/dto/health-overview.dto.js'
import type { TractiveImage } from '../api-clients/tractive/tractive-http.js'
import {
  TractiveApiClient,
  type TractivePet,
} from '../api-clients/tractive/tractive-api-client.service.js'
import type { User } from '../generated/prisma/client.js'
import { PrismaService } from '../prisma/prisma.service.js'
import type { HealthHistoryQueryDto } from './dto/health-history-query.dto.js'
import type { PetHealthDto } from './dto/pet-health.dto.js'
import { PetDto } from './dto/pet.dto.js'
import { addDays, fromDbDate, localDate, toDbDate } from './local-date.js'
import { PetHealthSyncService } from './pet-health-sync.service.js'
import { type PetHealthWithSegments, withSegments } from './pet-health.query.js'

const DEFAULT_HISTORY_DAYS = 7
const MAX_HISTORY_DAYS = 366
const FAILED_FETCH_BACKOFF_MS = 5 * 60_000

@Injectable()
export class PetsService {
  private readonly logger = new Logger(PetsService.name)

  constructor(
    private readonly tractive: TractiveApiClient,
    private readonly prisma: PrismaService,
    private readonly healthSync: PetHealthSyncService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  async list(user: User): Promise<PetDto[]> {
    const ids = await this.tractive.getPetIds(user)
    return Promise.all(ids.map((id) => this.get(user, id)))
  }

  async get(user: User, id: string): Promise<PetDto> {
    return toPetDto(id, await this.tractive.getPet(user, id))
  }

  getImage(user: User, id: string): Promise<TractiveImage> {
    return this.tractive.getPetImage(user, id)
  }

  async syncHealth(user: User, id: string): Promise<void> {
    await this.healthSync.syncPet(user, id, dayjs(), { fresh: true })
  }

  getHealth(user: User, id: string): Promise<HealthOverviewDto> {
    return this.tractive.getHealthOverview(user, id)
  }

  async getHealthHistory(
    user: User,
    id: string,
    query: HealthHistoryQueryDto,
  ): Promise<PetHealthDto[]> {
    const today = localDate(user.timezone)
    const to = query.to ?? today
    const from = query.from ?? addDays(to, 1 - DEFAULT_HISTORY_DAYS)
    if (from > to) throw new BadRequestException('"from" must not be after "to"')
    if (addDays(from, MAX_HISTORY_DAYS) <= to) {
      throw new BadRequestException(`At most ${MAX_HISTORY_DAYS} days can be requested`)
    }

    await this.tractive.getPet(user, id)
    const rows = await this.prisma.petHealth.findMany({
      ...withSegments,
      where: { petId: id, date: { gte: toDbDate(from), lte: toDbDate(to) } },
      orderBy: { date: 'asc' },
    })
    if (from <= today && today <= to && !rows.some((row) => fromDbDate(row.date) === today)) {
      const saved = await this.fetchToday(user, id, today)
      if (saved) return mergeSaved(rows, saved, from, to).map(toPetHealthDto)
    }
    return rows.map(toPetHealthDto)
  }

  private async fetchToday(
    user: User,
    id: string,
    today: string,
  ): Promise<PetHealthWithSegments | null> {
    const failedKey = `pet-health:fetch-failed:${id}:${today}`
    if (await this.cache.get(failedKey)) return null
    try {
      return await this.healthSync.syncPet(user, id)
    } catch (err) {
      this.logger.warn(`Could not fetch today's health for pet ${id}: ${String(err)}`)
      await this.cache.set(failedKey, true, FAILED_FETCH_BACKOFF_MS)
      return null
    }
  }
}

function mergeSaved(
  rows: PetHealthWithSegments[],
  saved: PetHealthWithSegments,
  from: string,
  to: string,
): PetHealthWithSegments[] {
  const date = fromDbDate(saved.date)
  if (date < from || date > to) return rows
  const others = rows.filter(
    (row) => fromDbDate(row.date) !== date || row.trackerId !== saved.trackerId,
  )
  return [...others, saved].sort((a, b) => fromDbDate(a.date).localeCompare(fromDbDate(b.date)))
}

function toPetDto(id: string, pet: TractivePet): PetDto {
  const { details } = pet
  return {
    id,
    trackerId: pet.deviceId,
    name: details.name,
    petType: details.petType,
    gender: details.gender,
    birthday: details.birthday ?? null,
    weightGrams: details.weight ?? null,
    neutered: details.neutered ?? null,
    dailyActiveMinutesGoal: details.activitySettings?.dailyActiveMinutesGoal ?? null,
  }
}

function toPetHealthDto(row: PetHealthWithSegments): PetHealthDto {
  const { id: _id, petId: _petId, createdAt: _createdAt, date, stateSegments, ...fields } = row
  return {
    ...fields,
    date: fromDbDate(date),
    activityDataSyncedAt: dayjs(row.activityDataSyncedAt).toISOString(),
    updatedAt: dayjs(row.updatedAt).toISOString(),
    stateTimeline: stateSegments.map(({ startOffsetSeconds, durationSeconds, state }) => ({
      startOffsetSeconds,
      durationSeconds,
      state,
    })),
  }
}
