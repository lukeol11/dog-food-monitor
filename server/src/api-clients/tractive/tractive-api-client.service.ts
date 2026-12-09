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
  type TractiveImage,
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
  image: 10 * MINUTE,
} as const

const PET_IMAGE_SIZE = 128

export const TrackerControl = { light: 'light', buzzer: 'buzzer' } as const
export type TrackerControl = (typeof TrackerControl)[keyof typeof TrackerControl]

const TRACKER_COMMANDS = {
  light: { path: 'led_control', capability: 'LED' },
  buzzer: { path: 'buzzer_control', capability: 'BUZZER' },
} satisfies Record<TrackerControl, { path: string; capability: string }>

interface RequestOptions {
  notFound: string
  ttl: number
  fresh?: boolean
}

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
    profilePictureId?: string | null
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

  async setControl(
    user: User,
    trackerId: string,
    control: TrackerControl,
    on: boolean,
  ): Promise<void> {
    const { path, capability } = TRACKER_COMMANDS[control]
    const tracker = await this.getTracker(user, trackerId)
    if (!tracker.capabilities?.includes(capability)) {
      throw new TractiveValidationError(`Tracker ${trackerId} has no ${control}`)
    }
    const session = await this.sessions.forUser(user)
    const url = `${TRACTIVE_GRAPH_URL}/tracker/${encodeURIComponent(trackerId)}/command/${path}/${on ? 'on' : 'off'}`
    await withNotFound(`Tracker ${trackerId} not found`, () => session.get<unknown>(url))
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

  async getPetImage(user: User, petId: string): Promise<TractiveImage> {
    const pictureId = (await this.getPet(user, petId)).details.profilePictureId
    if (!pictureId) throw new TractiveNotFoundError(`Pet ${petId} has no picture`)
    const size = `${PET_IMAGE_SIZE}_${PET_IMAGE_SIZE}_1`
    const url = `${TRACTIVE_GRAPH_URL}/media/resource/${encodeURIComponent(pictureId)}.${size}.jpg`
    return this.request(
      user,
      url,
      { notFound: `Pet ${petId} has no picture`, ttl: CACHE_TTL.image },
      (session) => session.getImage(url),
    )
  }

  getHealthOverview(
    user: User,
    petId: string,
    { fresh = false }: { fresh?: boolean } = {},
  ): Promise<HealthOverviewDto> {
    return this.get(user, `${TRACTIVE_APS_URL}/pet/${encodeURIComponent(petId)}/health/overview`, {
      notFound: `Pet ${petId} not found`,
      ttl: CACHE_TTL.health,
      fresh,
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

  private get<T>(user: User, url: string, options: RequestOptions): Promise<T> {
    return this.request(
      user,
      url,
      options,
      async (session) => normalize(await session.get<unknown>(url)) as T,
    )
  }

  private request<T>(
    user: User,
    url: string,
    { notFound, ttl, fresh }: RequestOptions,
    load: (session: TractiveSession) => Promise<T>,
  ): Promise<T> {
    return this.cached(
      user,
      url,
      ttl,
      (session) => withNotFound(notFound, () => load(session)),
      fresh,
    )
  }

  private async cached<T>(
    user: User,
    key: string,
    ttl: number,
    load: (session: TractiveSession) => Promise<T>,
    fresh = false,
  ): Promise<T> {
    const session = await this.sessions.forUser(user)
    const cacheKey = `tractive:${user.id}:${session.email}:${key}`
    if (!fresh) return this.cache.wrap(cacheKey, () => load(session), ttl)
    const value = await load(session)
    await this.cache.set(cacheKey, value, ttl)
    return value
  }
}

async function withNotFound<T>(notFound: string, load: () => Promise<T>): Promise<T> {
  try {
    return await load()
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
