import {
  TractiveApiError,
  TractiveErrorCode,
  TractiveLoginBackoffError,
  TractiveLoginBlockedError,
  type TractiveCredentials,
  type TractiveHttp,
  type TractiveImage,
  type TractiveToken,
} from './tractive-http.js'

const TOKEN_EXPIRY_BUFFER_MS = 60_000
const LOGIN_BACKOFF_BASE_MS = 30_000
const LOGIN_BACKOFF_MAX_MS = 30 * 60_000

export interface TractiveSessionOptions {
  token?: TractiveToken
  onLogin?: (token: TractiveToken) => Promise<void>
}

export class TractiveSession {
  private token?: TractiveToken
  private pendingLogin?: Promise<TractiveToken>
  private loginBlocked?: TractiveLoginBlockedError
  private loginRetryAt = 0
  private consecutiveLoginFailures = 0

  constructor(
    private readonly http: TractiveHttp,
    private readonly credentials: TractiveCredentials,
    private readonly options: TractiveSessionOptions = {},
  ) {
    this.token = options.token
  }

  get email(): string {
    return this.credentials.email
  }

  async userId(): Promise<string> {
    return (await this.getToken()).userId
  }

  get<T>(url: string): Promise<T> {
    return this.withToken((accessToken) => this.http.get<T>(url, accessToken))
  }

  getImage(url: string): Promise<TractiveImage> {
    return this.withToken((accessToken) => this.http.getImage(url, accessToken))
  }

  private async withToken<T>(
    call: (accessToken: string) => Promise<T>,
    isRetry = false,
  ): Promise<T> {
    const { accessToken } = await this.getToken()
    try {
      return await call(accessToken)
    } catch (err) {
      if (!(err instanceof TractiveApiError) || err.code !== TractiveErrorCode.TOKEN_INVALID) {
        throw err
      }
      if (isRetry) throw this.blockLogins('Tractive rejected a newly issued token', err)
      // Another request may already have replaced the rejected token
      if (this.token?.accessToken === accessToken) this.token = undefined
      return this.withToken(call, true)
    }
  }

  private async getToken(): Promise<TractiveToken> {
    if (this.loginBlocked) throw this.loginBlocked
    if (this.token && this.token.expiresAt.getTime() - TOKEN_EXPIRY_BUFFER_MS > Date.now()) {
      return this.token
    }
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

  private async login(): Promise<TractiveToken> {
    let token: TractiveToken
    try {
      token = await this.http.login(this.credentials)
    } catch (err) {
      if (!(err instanceof TractiveApiError)) throw err
      if (err.status === 0 || err.status === 429 || err.status >= 500) throw this.pauseLogins(err)
      throw this.blockLogins('Tractive rejected the login', err)
    }
    this.consecutiveLoginFailures = 0
    this.loginRetryAt = 0
    await this.options.onLogin?.(token)
    return token
  }

  private pauseLogins(error: TractiveApiError): TractiveLoginBackoffError {
    this.consecutiveLoginFailures++
    const backoff = Math.min(
      LOGIN_BACKOFF_BASE_MS * 2 ** (this.consecutiveLoginFailures - 1),
      LOGIN_BACKOFF_MAX_MS,
    )
    this.loginRetryAt = Date.now() + Math.max(backoff, error.retryAfterMs)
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
      `${reason}: ${error.message}. No more logins will be attempted until the Tractive account is reconnected.`,
    )
    return this.loginBlocked
  }
}
