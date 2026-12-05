import { BadRequestException, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { Dayjs } from 'dayjs'
import type { HardwareDto } from './dto/hardware.dto.js'
import type { HealthOverviewDto } from './dto/health-overview.dto.js'
import type { LocationDto } from './dto/location.dto.js'
import type { PositionDto } from './dto/position.dto.js'
import type { TrackerDto } from './dto/tracker.dto.js'
import { parseIsoTimestamp, unixToIso } from './iso-time.js'

export const TRACTIVE_GRAPH_URL = 'https://graph.tractive.com/4'
export const TRACTIVE_APS_URL = 'https://aps-api.tractive.com/api/1'
const TOKEN_EXPIRY_BUFFER_SECONDS = 60
const LOGIN_BACKOFF_BASE_MS = 30_000
const LOGIN_BACKOFF_MAX_MS = 30 * 60_000
const UNIX_TIME_FIELDS = new Set([
  'time',
  'time_rcvd',
  'created_at',
  'birthday',
  'prioritized_zone_last_seen_at',
  'prioritized_zone_entered_at',
])

export const TractiveErrorCode = {
  TOKEN_INVALID: 8002,
  ACCESS_DENIED: 8006,
} as const

export class TractiveApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: number | undefined,
    message: string,
  ) {
    super(message)
    this.name = 'TractiveApiError'
  }
}

export class TractiveLoginBlockedError extends TractiveApiError {
  override name = 'TractiveLoginBlockedError'
}

export class TractiveLoginBackoffError extends TractiveApiError {
  override name = 'TractiveLoginBackoffError'

  constructor(
    status: number,
    code: number | undefined,
    message: string,
    readonly retryAt: Date,
  ) {
    super(status, code, message)
  }
}

interface AuthToken {
  user_id: string
  access_token: string
  expires_at: number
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
    activitySettings?: {
      dailyActiveMinutesGoal: number | null
    }
  }
}

@Injectable()
export class TractiveApiClient {
  private readonly clientId: string
  private readonly email: string
  private readonly password: string
  private token?: AuthToken
  private pendingLogin?: Promise<AuthToken>
  private loginBlocked?: TractiveLoginBlockedError
  private loginRetryAt = 0
  private consecutiveLoginFailures = 0

  constructor(config: ConfigService) {
    this.clientId = config.getOrThrow<string>('TRACTIVE_CLIENT_ID')
    this.email = config.getOrThrow<string>('TRACTIVE_EMAIL')
    this.password = config.getOrThrow<string>('TRACTIVE_PASSWORD')
  }

  async getTrackerIds(): Promise<string[]> {
    const { user_id } = await this.getToken()
    const refs = await this.get<ObjectRef[]>(`${TRACTIVE_GRAPH_URL}/user/${user_id}/trackers`)
    return refs.map((ref) => ref._id)
  }

  getTracker(trackerId: string): Promise<TrackerDto> {
    return this.getNormalized(`${TRACTIVE_GRAPH_URL}/tracker/${encodeURIComponent(trackerId)}`)
  }

  getLocation(trackerId: string): Promise<LocationDto> {
    return this.getNormalized(
      `${TRACTIVE_GRAPH_URL}/device_pos_report/${encodeURIComponent(trackerId)}`,
    )
  }

  getHardware(trackerId: string): Promise<HardwareDto> {
    return this.getNormalized(
      `${TRACTIVE_GRAPH_URL}/device_hw_report/${encodeURIComponent(trackerId)}`,
    )
  }

  getPositionHistory(trackerId: string, from: string, to: string): Promise<PositionDto[][]> {
    const fromDate = requireIsoTimestamp(from, 'from')
    const toDate = requireIsoTimestamp(to, 'to')
    if (!fromDate.isBefore(toDate)) throw new BadRequestException('"from" must be before "to"')

    const params = new URLSearchParams({
      time_from: String(fromDate.unix()),
      time_to: String(toDate.unix()),
      format: 'json_segments',
    })
    return this.getNormalized(
      `${TRACTIVE_GRAPH_URL}/tracker/${encodeURIComponent(trackerId)}/positions?${params}`,
    )
  }

  async getPetIds(): Promise<string[]> {
    const { user_id } = await this.getToken()
    const refs = await this.get<ObjectRef[]>(
      `${TRACTIVE_GRAPH_URL}/user/${user_id}/trackable_objects`,
    )
    return refs.map((ref) => ref._id)
  }

  getPet(petId: string): Promise<TractivePet> {
    return this.getNormalized(`${TRACTIVE_GRAPH_URL}/trackable_object/${encodeURIComponent(petId)}`)
  }

  getHealthOverview(petId: string): Promise<HealthOverviewDto> {
    return this.getNormalized(
      `${TRACTIVE_APS_URL}/pet/${encodeURIComponent(petId)}/health/overview`,
    )
  }

  private async getNormalized<T>(url: string): Promise<T> {
    return normalize(await this.get<unknown>(url)) as T
  }

  private async get<T>(url: string, isRetry = false): Promise<T> {
    const { access_token } = await this.getToken()
    const res = await this.fetch(url, {
      headers: { ...this.baseHeaders(), Authorization: `Bearer ${access_token}` },
    })
    if (res.ok) return (await res.json()) as T

    const error = await toApiError(res)
    if (error.code === TractiveErrorCode.TOKEN_INVALID) {
      if (isRetry) throw this.blockLogins('Tractive rejected a newly issued token', error)
      // Another request may already have replaced the rejected token
      if (this.token?.access_token === access_token) this.token = undefined
      return this.get<T>(url, true)
    }
    throw error
  }

  private async getToken(): Promise<AuthToken> {
    if (this.loginBlocked) throw this.loginBlocked
    const now = Math.floor(Date.now() / 1000)
    if (this.token && this.token.expires_at - TOKEN_EXPIRY_BUFFER_SECONDS > now) return this.token
    if (Date.now() < this.loginRetryAt) {
      const retryAt = new Date(this.loginRetryAt)
      throw new TractiveLoginBackoffError(
        503,
        undefined,
        `Tractive login is paused after a failed attempt; next attempt after ${retryAt.toISOString()}`,
        retryAt,
      )
    }
    this.pendingLogin ??= this.login().finally(() => (this.pendingLogin = undefined))
    this.token = await this.pendingLogin
    return this.token
  }

  private async login(): Promise<AuthToken> {
    let res: Response
    try {
      res = await this.fetch(`${TRACTIVE_GRAPH_URL}/auth/token`, {
        method: 'POST',
        headers: this.baseHeaders(),
        body: JSON.stringify({
          platform_email: this.email,
          platform_token: this.password,
          grant_type: 'tractive',
        }),
      })
    } catch (err) {
      throw this.pauseLogins(err as TractiveApiError)
    }

    if (res.ok) {
      this.consecutiveLoginFailures = 0
      this.loginRetryAt = 0
      return (await res.json()) as AuthToken
    }

    const error = await toApiError(res)
    if (res.status === 429 || res.status >= 500) {
      throw this.pauseLogins(error, retryAfterMs(res))
    }
    throw this.blockLogins('Tractive rejected the login', error)
  }

  private pauseLogins(error: TractiveApiError, retryAfter = 0): TractiveLoginBackoffError {
    this.consecutiveLoginFailures++
    const backoff = Math.min(
      LOGIN_BACKOFF_BASE_MS * 2 ** (this.consecutiveLoginFailures - 1),
      LOGIN_BACKOFF_MAX_MS,
    )
    this.loginRetryAt = Date.now() + Math.max(backoff, retryAfter)
    const retryAt = new Date(this.loginRetryAt)
    return new TractiveLoginBackoffError(
      error.status,
      error.code,
      `Tractive login failed: ${error.message}. Next attempt after ${retryAt.toISOString()}`,
      retryAt,
    )
  }

  private blockLogins(reason: string, error: TractiveApiError): TractiveLoginBlockedError {
    this.token = undefined
    this.loginBlocked = new TractiveLoginBlockedError(
      error.status,
      error.code,
      `${reason}: ${error.message}. No more logins will be attempted until the server restarts; ` +
        'check the Tractive account and TRACTIVE_EMAIL/TRACTIVE_PASSWORD first.',
    )
    return this.loginBlocked
  }

  private baseHeaders() {
    return { 'X-Tractive-Client': this.clientId, 'Content-Type': 'application/json' }
  }

  private async fetch(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(url, init)
    } catch (err) {
      throw new TractiveApiError(
        0,
        undefined,
        `Could not reach Tractive: ${(err as Error).message}`,
      )
    }
  }
}

function requireIsoTimestamp(value: string | undefined, name: string): Dayjs {
  const date = parseIsoTimestamp(value)
  if (!date) {
    throw new BadRequestException(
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

function retryAfterMs(res: Response): number {
  const header = res.headers.get('retry-after')
  if (!header) return 0
  const seconds = Number(header)
  if (Number.isFinite(seconds)) return Math.max(seconds * 1000, 0)
  const date = Date.parse(header)
  return Number.isNaN(date) ? 0 : Math.max(date - Date.now(), 0)
}

async function toApiError(res: Response): Promise<TractiveApiError> {
  const body = (await res.json().catch(() => undefined)) as
    { code?: number; message?: string } | undefined
  return new TractiveApiError(
    res.status,
    body?.code,
    body?.message ?? `${res.status} ${res.statusText}`.trim(),
  )
}
