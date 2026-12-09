import { ConfigService } from '@nestjs/config'
import { createCache } from 'cache-manager'
import {
  TractiveApiClient,
  toCamelCase,
} from '../../src/api-clients/tractive/tractive-api-client.service.js'
import {
  TRACTIVE_APS_URL,
  TRACTIVE_GRAPH_URL,
  TractiveHttp,
  TractiveLoginBackoffError,
  TractiveLoginBlockedError,
  TractiveNotFoundError,
  TractiveValidationError,
} from '../../src/api-clients/tractive/tractive-http.js'
import type { TractiveSessionService } from '../../src/api-clients/tractive/tractive-session.service.js'
import { TractiveSession } from '../../src/api-clients/tractive/tractive-session.js'
import type { User } from '../../src/generated/prisma/client.js'

const user = { id: 'user-1' } as User

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const token = (access_token = 'token-1', expiresIn = 3600) => ({
  user_id: 'user-1',
  access_token,
  expires_at: Math.floor(Date.now() / 1000) + expiresIn,
})

describe('TractiveApiClient', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  let client: TractiveApiClient
  let session: TractiveSession

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    client = new TractiveApiClient(
      {
        forUser: () => Promise.resolve(session),
      } as unknown as TractiveSessionService,
      createCache(),
    )
    session = new TractiveSession(
      new TractiveHttp(new ConfigService({ TRACTIVE_CLIENT_ID: 'test-client-id' })),
      { email: 'me@example.com', password: 'secret' },
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('logs in with credentials in the JSON body, not the URL', async () => {
    fetchMock.mockResolvedValueOnce(json(token())).mockResolvedValueOnce(json({ _id: 'ABCDEFGH' }))

    await client.getTracker(user, 'ABCDEFGH')

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`${TRACTIVE_GRAPH_URL}/auth/token`)
    expect(url).not.toContain('secret')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({
      platform_email: 'me@example.com',
      platform_token: 'secret',
      grant_type: 'tractive',
    })
  })

  it('sends the bearer token and reuses it until it expires', async () => {
    fetchMock
      .mockResolvedValueOnce(json(token()))
      .mockResolvedValueOnce(json([{ _id: 'ABCDEFGH', _type: 'tracker' }]))
      .mockResolvedValueOnce(json({ battery_level: 90 }))

    expect(await client.getTrackerIds(user)).toEqual(['ABCDEFGH'])
    await client.getHardware(user, 'ABCDEFGH')

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[1][0]).toBe(`${TRACTIVE_GRAPH_URL}/user/user-1/trackers`)
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe('Bearer token-1')
    expect(fetchMock.mock.calls[2][1].headers['X-Tractive-Client']).toBe('test-client-id')
  })

  it('logs in again when the token is about to expire', async () => {
    fetchMock
      .mockResolvedValueOnce(json(token('old', 30)))
      .mockResolvedValueOnce(json({}))
      .mockResolvedValueOnce(json(token('new')))
      .mockResolvedValueOnce(json({}))

    await client.getTracker(user, 'ABCDEFGH')
    await client.getTracker(user, 'BBBBBBBB')

    expect(fetchMock.mock.calls[3][1].headers.Authorization).toBe('Bearer new')
  })

  it('shares one login between concurrent requests', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(url.endsWith('/auth/token') ? json(token()) : json({})),
    )

    await Promise.all([
      client.getTracker(user, 'A'),
      client.getLocation(user, 'A'),
      client.getHardware(user, 'A'),
    ])

    const logins = fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/token'))
    expect(logins).toHaveLength(1)
  })

  it('logs in again and retries once when Tractive rejects the token', async () => {
    fetchMock
      .mockResolvedValueOnce(json(token('revoked')))
      .mockResolvedValueOnce(json({ code: 8002, message: 'token invalid' }, 403))
      .mockResolvedValueOnce(json(token('fresh')))
      .mockResolvedValueOnce(json({ hw_id: 'ABCDEFGH' }))

    expect(await client.getTracker(user, 'ABCDEFGH')).toEqual({ hwId: 'ABCDEFGH' })
    expect(fetchMock.mock.calls[3][1].headers.Authorization).toBe('Bearer fresh')
  })

  it('throws TractiveNotFoundError when Tractive denies access to a resource', async () => {
    fetchMock
      .mockResolvedValueOnce(json(token()))
      .mockResolvedValueOnce(json({ code: 8006, message: 'Access denied' }, 403))

    await expect(client.getTracker(user, 'ZZZZZZZZ')).rejects.toThrow(
      new TractiveNotFoundError('Tracker ZZZZZZZZ not found'),
    )
  })

  it('throws TractiveApiError with the status and Tractive error code', async () => {
    fetchMock
      .mockResolvedValueOnce(json(token()))
      .mockResolvedValueOnce(json({ code: 1001, message: 'Bad request' }, 400))

    await expect(client.getTracker(user, 'ABCDEFGH')).rejects.toMatchObject({
      name: 'TractiveApiError',
      status: 400,
      code: 1001,
      message: 'Bad request',
    })
  })

  it('wraps network failures on data requests in TractiveApiError', async () => {
    fetchMock
      .mockResolvedValueOnce(json(token()))
      .mockRejectedValueOnce(new TypeError('fetch failed'))

    await expect(client.getTracker(user, 'ABCDEFGH')).rejects.toMatchObject({
      name: 'TractiveApiError',
      status: 0,
      message: 'Could not reach Tractive: fetch failed',
    })
  })

  describe('login protection', () => {
    const logins = () => fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/token'))

    afterEach(() => {
      vi.useRealTimers()
    })

    it.each([
      ['bad credentials (401)', 401],
      ['forbidden / locked (403)', 403],
      ['bad request (400)', 400],
    ])('stops logging in after %s', async (_, status) => {
      fetchMock.mockResolvedValue(json({ code: 4002, message: 'Invalid credentials' }, status))

      const first = await client.getTracker(user, 'ABCDEFGH').catch((e: unknown) => e)
      const second = await client.getHardware(user, 'ABCDEFGH').catch((e: unknown) => e)

      expect(first).toBeInstanceOf(TractiveLoginBlockedError)
      expect(second).toBe(first)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect((first as Error).message).toMatch(/^Tractive rejected the login: Invalid credentials/)
      expect((first as Error).message).not.toContain('secret')
    })

    it('makes only one login attempt when concurrent requests hit a rejected login', async () => {
      fetchMock.mockResolvedValue(json({ code: 4002, message: 'Invalid credentials' }, 401))

      const results = await Promise.allSettled([
        client.getTracker(user, 'A'),
        client.getLocation(user, 'A'),
        client.getHardware(user, 'A'),
      ])

      expect(results.every((r) => r.status === 'rejected')).toBe(true)
      expect(logins()).toHaveLength(1)
    })

    it('blocks logins when a newly issued token is rejected straight away', async () => {
      fetchMock
        .mockResolvedValueOnce(json(token('old')))
        .mockResolvedValueOnce(json({ code: 8002, message: 'token invalid' }, 403))
        .mockResolvedValueOnce(json(token('new')))
        .mockResolvedValueOnce(json({ code: 8002, message: 'token invalid' }, 403))

      await expect(client.getTracker(user, 'ABCDEFGH')).rejects.toBeInstanceOf(
        TractiveLoginBlockedError,
      )
      await expect(client.getTracker(user, 'ABCDEFGH')).rejects.toBeInstanceOf(
        TractiveLoginBlockedError,
      )
      expect(logins()).toHaveLength(2)
      expect(fetchMock).toHaveBeenCalledTimes(4)
    })

    it('does not let concurrent requests discard a token another request just refreshed', async () => {
      let issued = 0
      let t1Revoked = false
      fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
        if (url.endsWith('/auth/token')) return json(token(`t${++issued}`))
        const auth = (init.headers as Record<string, string>).Authorization
        if (auth !== 'Bearer t1' || !t1Revoked) return json({})
        if (url.includes('device_pos_report')) await new Promise((r) => setTimeout(r, 20))
        return json({ code: 8002, message: 'token invalid' }, 403)
      })

      await client.getTracker(user, 'A')
      t1Revoked = true
      await Promise.all([client.getTracker(user, 'A'), client.getLocation(user, 'A')])

      expect(logins()).toHaveLength(2)
    })

    it.each([
      ['a network failure', () => Promise.reject(new TypeError('fetch failed'))],
      ['a 5xx', () => Promise.resolve(json({ message: 'Bad Gateway' }, 502))],
    ])('pauses logins with exponential backoff after %s', async (_, failure) => {
      vi.useFakeTimers({ now: new Date('2026-12-05T00:00:00Z') })
      fetchMock.mockImplementation(failure)

      const first = await client.getTracker(user, 'A').catch((e: unknown) => e)
      expect(first).toBeInstanceOf(TractiveLoginBackoffError)
      expect((first as TractiveLoginBackoffError).retryAt.toISOString()).toBe(
        '2026-12-05T00:00:30.000Z',
      )

      await expect(client.getTracker(user, 'A')).rejects.toBeInstanceOf(TractiveLoginBackoffError)
      expect(logins()).toHaveLength(1)

      vi.advanceTimersByTime(30_000)
      const second = await client.getTracker(user, 'A').catch((e: unknown) => e)
      expect(logins()).toHaveLength(2)
      expect((second as TractiveLoginBackoffError).retryAt.toISOString()).toBe(
        '2026-12-05T00:01:30.000Z',
      )
    })

    it('caps the backoff at 30 minutes', async () => {
      vi.useFakeTimers({ now: new Date('2026-12-05T00:00:00Z') })
      fetchMock.mockRejectedValue(new TypeError('fetch failed'))

      const pausesInSeconds: number[] = []
      for (let i = 0; i < 9; i++) {
        const error = (await client
          .getTracker(user, 'A')
          .catch((e: unknown) => e)) as TractiveLoginBackoffError
        pausesInSeconds.push((error.retryAt.getTime() - Date.now()) / 1000)
        vi.setSystemTime(error.retryAt)
      }

      expect(pausesInSeconds).toEqual([30, 60, 120, 240, 480, 960, 1800, 1800, 1800])
      expect(logins()).toHaveLength(9)
    })

    it('honours Retry-After on 429', async () => {
      vi.useFakeTimers({ now: new Date('2026-12-05T00:00:00Z') })
      fetchMock.mockResolvedValueOnce(
        new Response('{}', { status: 429, headers: { 'Retry-After': '600' } }),
      )

      const error = (await client
        .getTracker(user, 'A')
        .catch((e: unknown) => e)) as TractiveLoginBackoffError

      expect(error).toBeInstanceOf(TractiveLoginBackoffError)
      expect(error.retryAt.toISOString()).toBe('2026-12-05T00:10:00.000Z')
    })

    it('resets the backoff after a successful login', async () => {
      vi.useFakeTimers({ now: new Date('2026-12-05T00:00:00Z') })
      fetchMock
        .mockRejectedValueOnce(new TypeError('fetch failed'))
        .mockResolvedValueOnce(json(token('ok', 31)))
        .mockResolvedValueOnce(json({}))
        .mockRejectedValueOnce(new TypeError('fetch failed'))

      await client.getTracker(user, 'A').catch(() => {})
      vi.advanceTimersByTime(30_000)
      await client.getTracker(user, 'A')
      const error = (await client
        .getTracker(user, 'B')
        .catch((e: unknown) => e)) as TractiveLoginBackoffError

      expect(error.retryAt.getTime() - Date.now()).toBe(30_000)
    })
  })

  describe('caching', () => {
    const dataRequests = () =>
      fetchMock.mock.calls.filter(([url]) => !(url as string).endsWith('/auth/token'))

    beforeEach(() => {
      fetchMock.mockImplementation((url: string) =>
        Promise.resolve(
          url.endsWith('/auth/token') ? json(token()) : json({ _id: 'x', hw_id: 'x' }),
        ),
      )
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('serves a repeated request from the cache', async () => {
      const first = await client.getTracker(user, 'ABCDEFGH')
      const second = await client.getTracker(user, 'ABCDEFGH')

      expect(second).toEqual(first)
      expect(dataRequests()).toHaveLength(1)
    })

    it('does not share cached data between users or Tractive accounts', async () => {
      await client.getTracker(user, 'ABCDEFGH')
      await client.getTracker({ ...user, id: 'user-2' } as User, 'ABCDEFGH')
      session = new TractiveSession(
        new TractiveHttp(new ConfigService({ TRACTIVE_CLIENT_ID: 'test-client-id' })),
        { email: 'other@example.com', password: 'secret' },
      )
      await client.getTracker(user, 'ABCDEFGH')

      expect(dataRequests()).toHaveLength(3)
    })

    it('does not cache failures', async () => {
      fetchMock.mockImplementation((url: string) =>
        Promise.resolve(url.endsWith('/auth/token') ? json(token()) : json({}, 500)),
      )
      await expect(client.getTracker(user, 'ABCDEFGH')).rejects.toBeDefined()

      fetchMock.mockImplementation((url: string) =>
        Promise.resolve(url.endsWith('/auth/token') ? json(token()) : json({ _id: 'x' })),
      )
      await client.getTracker(user, 'ABCDEFGH')

      expect(dataRequests()).toHaveLength(2)
    })

    it('skips the cache for a fresh health overview and caches the new value', async () => {
      fetchMock
        .mockResolvedValueOnce(json(token()))
        .mockResolvedValueOnce(json({ pet_id: 'old' }))
        .mockResolvedValueOnce(json({ pet_id: 'new' }))

      await client.getHealthOverview(user, 'pet-1')
      expect(await client.getHealthOverview(user, 'pet-1', { fresh: true })).toEqual({
        petId: 'new',
      })
      expect(await client.getHealthOverview(user, 'pet-1')).toEqual({ petId: 'new' })
      expect(fetchMock).toHaveBeenCalledTimes(3)
    })

    it('fetches the location again once its 5 second cache expires', async () => {
      vi.useFakeTimers({ now: new Date('2026-12-05T00:00:00Z'), toFake: ['Date'] })

      await client.getLocation(user, 'ABCDEFGH')
      vi.setSystemTime(new Date('2026-12-05T00:00:04Z'))
      await client.getLocation(user, 'ABCDEFGH')
      expect(dataRequests()).toHaveLength(1)

      vi.setSystemTime(new Date('2026-12-05T00:00:06Z'))
      await client.getLocation(user, 'ABCDEFGH')
      expect(dataRequests()).toHaveLength(2)
    })
  })

  it('builds the position history and health overview URLs', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(url.endsWith('/auth/token') ? json(token()) : json([])),
    )

    await client.getPositionHistory(
      user,
      'ABCDEFGH',
      '2026-12-05T00:00:00Z',
      '2026-12-05T12:00:00Z',
    )
    await client.getHealthOverview(user, 'pet-1')

    const urls = fetchMock.mock.calls.map(([url]) => url)
    expect(urls).toContain(
      `${TRACTIVE_GRAPH_URL}/tracker/ABCDEFGH/positions?time_from=1796428800&time_to=1796472000&format=json_segments`,
    )
    expect(urls).toContain(`${TRACTIVE_APS_URL}/pet/pet-1/health/overview`)
  })

  describe('pet image', () => {
    const image = () =>
      new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } })

    it('fetches the pet’s profile picture with the bearer token', async () => {
      fetchMock
        .mockResolvedValueOnce(json(token()))
        .mockResolvedValueOnce(json({ details: { profile_picture_id: 'pic-1' } }))
        .mockResolvedValueOnce(image())

      const result = await client.getPetImage(user, 'pet-1')

      expect(result).toEqual({ contentType: 'image/png', data: Buffer.from([1, 2, 3]) })
      const [url, init] = fetchMock.mock.calls[2]
      expect(url).toBe(`${TRACTIVE_GRAPH_URL}/media/resource/pic-1.128_128_1.jpg`)
      expect(init.headers.Authorization).toBe('Bearer token-1')
    })

    it('throws TractiveNotFoundError when the pet has no picture', async () => {
      fetchMock
        .mockResolvedValueOnce(json(token()))
        .mockResolvedValueOnce(json({ details: { profile_picture_id: null } }))

      await expect(client.getPetImage(user, 'pet-1')).rejects.toThrow(
        new TractiveNotFoundError('Pet pet-1 has no picture'),
      )
      expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('logs in again and retries once when Tractive rejects the token', async () => {
      fetchMock
        .mockResolvedValueOnce(json(token('stale')))
        .mockResolvedValueOnce(json({ details: { profile_picture_id: 'pic-1' } }))
        .mockResolvedValueOnce(json({ code: 8002, message: 'Token invalid' }, 401))
        .mockResolvedValueOnce(json(token('fresh')))
        .mockResolvedValueOnce(image())

      expect((await client.getPetImage(user, 'pet-1')).data).toEqual(Buffer.from([1, 2, 3]))
      expect(fetchMock.mock.calls[4][1].headers.Authorization).toBe('Bearer fresh')
    })
  })

  describe('position history timestamps', () => {
    beforeEach(() => {
      fetchMock.mockImplementation((url: string) =>
        Promise.resolve(url.endsWith('/auth/token') ? json(token()) : json([])),
      )
    })

    const queryOf = () => new URL(fetchMock.mock.calls.at(-1)![0]).searchParams

    it.each([
      ['an offset', '2026-12-05T02:00:00+02:00', 1796428800],
      ['no offset (UTC)', '2026-12-05T00:00', 1796428800],
      ['a plain date', '2026-12-06', 1796515200],
      ['milliseconds (floored)', '2026-12-05T12:00:00.500Z', 1796472000],
    ])('converts ISO with %s to unix seconds', async (_, iso, unix) => {
      await client.getPositionHistory(user, 'ABCDEFGH', iso, '2026-12-31')
      expect(queryOf().get('time_from')).toBe(String(unix))
    })

    it.each([
      ['missing', undefined],
      ['unix seconds', '1796515200'],
      ['non-ISO text', 'yesterday'],
      ['an invalid month', '2026-13-01T00:00:00Z'],
    ])('rejects %s before calling Tractive', async (_, from) => {
      await expect(
        client.getPositionHistory(user, 'ABCDEFGH', from as string, '2026-12-31'),
      ).rejects.toThrow(
        new TractiveValidationError(
          '"from" must be an ISO 8601 timestamp, e.g. 2026-12-05T09:00:00Z',
        ),
      )
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('rejects "from" not before "to"', async () => {
      await expect(
        client.getPositionHistory(user, 'ABCDEFGH', '2026-12-05T12:00:00Z', '2026-12-05T12:00:00Z'),
      ).rejects.toThrow(new TractiveValidationError('"from" must be before "to"'))
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('compares instants, not strings, for the "from before to" check', async () => {
      await client.getPositionHistory(
        user,
        'ABCDEFGH',
        '2026-12-05T13:00:00+02:00',
        '2026-12-05T12:00:00Z',
      )
      expect(queryOf().get('time_from')).toBe('1796468400')
    })
  })

  describe('response normalizing', () => {
    it('drops every key starting with _, at any depth', async () => {
      fetchMock.mockResolvedValueOnce(json(token())).mockResolvedValueOnce(
        json({
          hw_id: 'ABCDEFGH',
          _id: 'ABCDEFGH',
          _type: 'trackable_object',
          _version: 'abc',
          details: { name: 'Rex', _id: 'x', activity_settings: { daily_goal: 1, _type: 'y' } },
          list: [{ a: 1, _id: 'z' }],
        }),
      )

      expect(await client.getPet(user, 'pet-1')).toEqual({
        hwId: 'ABCDEFGH',
        details: { name: 'Rex', activitySettings: { dailyGoal: 1 } },
        list: [{ a: 1 }],
      })
    })

    it('converts unix-second time fields to ISO strings, including nested and in arrays', async () => {
      fetchMock.mockResolvedValueOnce(json(token())).mockResolvedValueOnce(
        json([
          [
            { time: 1796428800, latlong: [0, 0], alt: 60 },
            { time: 1796428860, latlong: [0, 0], alt: 61 },
          ],
        ]),
      )

      const history = await client.getPositionHistory(user, 'ABCDEFGH', '2026-12-05', '2026-12-06')

      expect(history).toEqual([
        [
          { time: '2026-12-05T00:00:00.000Z', latlong: [0, 0], alt: 60 },
          { time: '2026-12-05T00:01:00.000Z', latlong: [0, 0], alt: 61 },
        ],
      ])
    })

    it('converts every known time field and leaves other numbers and nulls alone', async () => {
      fetchMock.mockResolvedValueOnce(json(token())).mockResolvedValueOnce(
        json({
          time: 1796428800,
          time_rcvd: 1796428815,
          prioritized_zone_last_seen_at: 1796428800,
          prioritized_zone_entered_at: null,
          created_at: 1796428800,
          details: { birthday: 1577836800 },
          altitude: 1796428800,
        }),
      )

      expect(await client.getLocation(user, 'ABCDEFGH')).toEqual({
        time: '2026-12-05T00:00:00.000Z',
        timeRcvd: '2026-12-05T00:00:15.000Z',
        prioritizedZoneLastSeenAt: '2026-12-05T00:00:00.000Z',
        prioritizedZoneEnteredAt: null,
        createdAt: '2026-12-05T00:00:00.000Z',
        details: { birthday: '2020-01-01T00:00:00.000Z' },
        altitude: 1796428800,
      })
    })

    it('still reads tracker and pet IDs from _id before stripping', async () => {
      fetchMock
        .mockResolvedValueOnce(json(token()))
        .mockResolvedValueOnce(json([{ _id: 'ABCDEFGH', _type: 'tracker' }]))
        .mockResolvedValueOnce(json([{ _id: 'pet-1', _type: 'trackable_object' }]))

      expect(await client.getTrackerIds(user)).toEqual(['ABCDEFGH'])
      expect(await client.getPetIds(user)).toEqual(['pet-1'])
    })

    it('converts snake_case keys to camelCase at any depth, leaving values alone', async () => {
      fetchMock.mockResolvedValueOnce(json(token())).mockResolvedValueOnce(
        json({
          power_saving_zone_id: 'zone_1',
          capabilities: ['LT_BLE', 'WIFI_ZONE'],
          details: { pet_type: 'DOG', activity_settings: { daily_active_minutes_goal: 60 } },
          segments: [{ pos_uncertainty: 30 }],
          minutesActive: 146,
        }),
      )

      expect(await client.getPet(user, 'pet-1')).toEqual({
        powerSavingZoneId: 'zone_1',
        capabilities: ['LT_BLE', 'WIFI_ZONE'],
        details: { petType: 'DOG', activitySettings: { dailyActiveMinutesGoal: 60 } },
        segments: [{ posUncertainty: 30 }],
        minutesActive: 146,
      })
    })
  })

  it.each([
    ['hw_id', 'hwId'],
    ['prioritized_zone_last_seen_at', 'prioritizedZoneLastSeenAt'],
    ['latlong', 'latlong'],
    ['minutesActive', 'minutesActive'],
    ['fw_version_2', 'fwVersion2'],
  ])('toCamelCase(%s) is %s', (input, expected) => {
    expect(toCamelCase(input)).toBe(expected)
  })

  it('escapes IDs so they cannot change the request path', async () => {
    fetchMock.mockResolvedValueOnce(json(token())).mockResolvedValueOnce(json({}))

    await client.getTracker(user, '../user/someone-else')

    expect(fetchMock.mock.calls[1][0]).toBe(
      `${TRACTIVE_GRAPH_URL}/tracker/..%2Fuser%2Fsomeone-else`,
    )
  })
})
