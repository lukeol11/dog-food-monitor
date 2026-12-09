import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

export const TRACTIVE_GRAPH_URL = 'https://graph.tractive.com/4'
export const TRACTIVE_APS_URL = 'https://aps-api.tractive.com/api/1'

export const TractiveErrorCode = {
  TOKEN_INVALID: 8002,
  ACCESS_DENIED: 8006,
} as const

export class TractiveValidationError extends Error {
  override name = 'TractiveValidationError'
}

export class TractiveNotFoundError extends Error {
  override name = 'TractiveNotFoundError'
}

export class TractiveNotConnectedError extends Error {
  override name = 'TractiveNotConnectedError'
}

export class TractiveCredentialsRejectedError extends Error {
  override name = 'TractiveCredentialsRejectedError'
}

export class TractiveApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: number | undefined,
    message: string,
    readonly retryAfterMs = 0,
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

export interface TractiveCredentials {
  email: string
  password: string
}

export interface TractiveImage {
  contentType: string
  data: Buffer
}

export interface TractiveToken {
  userId: string
  accessToken: string
  expiresAt: Date
}

@Injectable()
export class TractiveHttp {
  constructor(private readonly config: ConfigService) {}

  async login(credentials: TractiveCredentials): Promise<TractiveToken> {
    const res = await this.fetch(`${TRACTIVE_GRAPH_URL}/auth/token`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        platform_email: credentials.email,
        platform_token: credentials.password,
        grant_type: 'tractive',
      }),
    })
    if (!res.ok) throw await toApiError(res)
    const body = (await res.json()) as { user_id: string; access_token: string; expires_at: number }
    return {
      userId: body.user_id,
      accessToken: body.access_token,
      expiresAt: new Date(body.expires_at * 1000),
    }
  }

  async get<T>(url: string, accessToken: string): Promise<T> {
    const res = await this.authorizedFetch(url, accessToken)
    return (await res.json()) as T
  }

  async getImage(url: string, accessToken: string): Promise<TractiveImage> {
    const res = await this.authorizedFetch(url, accessToken)
    return {
      contentType: res.headers.get('content-type') ?? 'image/jpeg',
      data: Buffer.from(await res.arrayBuffer()),
    }
  }

  private async authorizedFetch(url: string, accessToken: string): Promise<Response> {
    const res = await this.fetch(url, {
      headers: { ...this.headers(), Authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) throw await toApiError(res)
    return res
  }

  private headers() {
    return {
      'X-Tractive-Client': this.config.getOrThrow<string>('TRACTIVE_CLIENT_ID'),
      'Content-Type': 'application/json',
    }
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
    retryAfterMs(res),
  )
}
