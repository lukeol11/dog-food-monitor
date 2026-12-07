import { CACHE_MANAGER } from '@nestjs/cache-manager'
import { Inject, Injectable } from '@nestjs/common'
import type { Cache } from 'cache-manager'
import type { Dayjs } from 'dayjs'
import type { HardwareDto } from './dto/hardware.dto.js'
import type { HealthOverviewDto } from './dto/health-overview.dto.js'
import type { LocationDto } from './dto/location.dto.js'
import type { PositionDto } from './dto/position.dto.js'
import type { TrackerDto } from './dto/tracker.dto.js'
import { parseIsoTimestamp, unixToIso } from './iso-time.js'
import type { User } from '../../generated/prisma/client.js'
import {
  TRACTIVE_APS_URL,
  TRACTIVE_GRAPH_URL,
  TractiveApiError,
  TractiveErrorCode,
  TractiveLoginBackoffError,
  TractiveLoginBlockedError,
  TractiveNotFoundError,
  TractiveValidationError,
} from './tractive-http.js'
import { TractiveSessionService } from './tractive-session.service.js'
import type { TractiveSession } from './tractive-session.js'

const UNIX_TIME_FIELDS = new Set([
  'time',
  'time_rcvd',
  'created_at',
  'birthday',
  'prioritized_zone_last_seen_at',
  'prioritized_zone_entered_at',
])

const MINUTE = 60_000

const CACHE_TTL = {
  ids: 5 * MINUTE,
  profile: 5 * MINUTE,
  location: 5_000,
  hardware: MINUTE,
  positions: 5 * MINUTE,
  health: 5 * MINUTE,
} as const

interface ObjectRef {
  _id: string
  _type: string
}

export interface TractivePet {
  deviceId: string
  details: {
    name: string
    petType: string
    gender: string
    birthday: string | null
    weight: number | null
    neutered: boolean | null
    activitySettings?: {
      dailyActiveMinutesGoal: number | null
    }
  }
}

@Injectable()
export class TractiveApiClient {
  constructor(
    private readonly sessions: TractiveSessionService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  getTrackerIds(user: User): Promise<string[]> {
    return this.getIds(user, 'trackers')
  }

  getTracker(user: User, trackerId: string): Promise<TrackerDto> {
    return this.get(user, `${TRACTIVE_GRAPH_URL}/tracker/${encodeURIComponent(trackerId)}`, {
      notFound: `Tracker ${trackerId} not found`,
      ttl: CACHE_TTL.profile,
    })
  }

  getLocation(user: User, trackerId: string): Promise<LocationDto> {
    return this.get(
      user,
      `${TRACTIVE_GRAPH_URL}/device_pos_report/${encodeURIComponent(trackerId)}`,
      { notFound: `Tracker ${trackerId} not found`, ttl: CACHE_TTL.location },
    )
  }

  getHardware(user: User, trackerId: string): Promise<HardwareDto> {
    return this.get(
      user,
      `${TRACTIVE_GRAPH_URL}/device_hw_report/${encodeURIComponent(trackerId)}`,
      { notFound: `Tracker ${trackerId} not found`, ttl: CACHE_TTL.hardware },
    )
  }

  async getPositionHistory(
    user: User,
    trackerId: string,
    from: string,
    to: string,
  ): Promise<PositionDto[][]> {
    const fromDate = requireIsoTimestamp(from, 'from')
    const toDate = requireIsoTimestamp(to, 'to')
    if (!fromDate.isBefore(toDate)) throw new TractiveValidationError('"from" must be before "to"')

    const params = new URLSearchParams({
      time_from: String(fromDate.unix()),
      time_to: String(toDate.unix()),
      format: 'json_segments',
    })
    return this.get(
      user,
      `${TRACTIVE_GRAPH_URL}/tracker/${encodeURIComponent(trackerId)}/positions?${params}`,
      { notFound: `Tracker ${trackerId} not found`, ttl: CACHE_TTL.positions },
    )
  }

  getPetIds(user: User): Promise<string[]> {
    return this.getIds(user, 'trackable_objects')
  }

  getPet(user: User, petId: string): Promise<TractivePet> {
    return this.get(user, `${TRACTIVE_GRAPH_URL}/trackable_object/${encodeURIComponent(petId)}`, {
      notFound: `Pet ${petId} not found`,
      ttl: CACHE_TTL.profile,
    })
  }

  getHealthOverview(user: User, petId: string): Promise<HealthOverviewDto> {
    return this.get(user, `${TRACTIVE_APS_URL}/pet/${encodeURIComponent(petId)}/health/overview`, {
      notFound: `Pet ${petId} not found`,
      ttl: CACHE_TTL.health,
    })
  }

  private getIds(user: User, collection: 'trackers' | 'trackable_objects'): Promise<string[]> {
    return this.cached(user, collection, CACHE_TTL.ids, async (session) => {
      const refs = await session.get<ObjectRef[]>(
        `${TRACTIVE_GRAPH_URL}/user/${await session.userId()}/${collection}`,
      )
      return refs.map((ref) => ref._id)
    })
  }

  private get<T>(
    user: User,
    url: string,
    { notFound, ttl }: { notFound: string; ttl: number },
  ): Promise<T> {
    return this.cached(user, url, ttl, async (session) => {
      try {
        return normalize(await session.get<unknown>(url)) as T
      } catch (err) {
        if (
          err instanceof TractiveApiError &&
          !(err instanceof TractiveLoginBlockedError) &&
          !(err instanceof TractiveLoginBackoffError) &&
          err.status === 403 &&
          err.code !== TractiveErrorCode.TOKEN_INVALID
        ) {
          throw new TractiveNotFoundError(notFound)
        }
        throw err
      }
    })
  }

  private async cached<T>(
    user: User,
    key: string,
    ttl: number,
    load: (session: TractiveSession) => Promise<T>,
  ): Promise<T> {
    const session = await this.sessions.forUser(user)
    return this.cache.wrap(`tractive:${user.id}:${session.email}:${key}`, () => load(session), ttl)
  }
}

function requireIsoTimestamp(value: string | undefined, name: string): Dayjs {
  const date = parseIsoTimestamp(value)
  if (!date) {
    throw new TractiveValidationError(
      `"${name}" must be an ISO 8601 timestamp, e.g. 2026-12-05T09:00:00Z`,
    )
  }
  return date
}

export function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize)
  if (value === null || typeof value !== 'object') return value
  const result: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(value)) {
    if (key.startsWith('_')) continue
    result[toCamelCase(key)] =
      UNIX_TIME_FIELDS.has(key) && typeof field === 'number' ? unixToIso(field) : normalize(field)
  }
  return result
}

export function toCamelCase(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase())
}
