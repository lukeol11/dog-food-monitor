import type { MockInstance } from 'vitest'
import { CACHE_MANAGER } from '@nestjs/cache-manager'
import { INestApplication } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { OpenWeatherAPI } from 'openweather-api-node'
import request from 'supertest'
import type { Cache } from 'cache-manager'
import { App } from 'supertest/types.js'
import { AppModule } from '../../src/app.module.js'
import { AuthGuard } from '../../src/auth/auth.guard.js'
import { PrismaService } from '../../src/prisma/prisma.service.js'
import { createPrismaStub } from './prisma.stub.js'
import {
  TEST_ENCRYPTION_KEY,
  createTestUser,
  createTractiveAccount,
  signedInAs,
} from './test-user.js'

describe('Weather endpoint (integration)', () => {
  let app: INestApplication<App>
  const prisma = createPrismaStub()
  const fetchMock = vi.fn()
  const user = createTestUser({ id: '7f9c2a4e-0000-4000-8000-000000000021' })
  let routes: Record<string, { status?: number; body: unknown }>
  let getCurrent: MockInstance<OpenWeatherAPI['getCurrent']>

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

  beforeAll(async () => {
    vi.stubEnv('ENCRYPTION_KEY', TEST_ENCRYPTION_KEY)
    vi.stubEnv('TRACTIVE_CLIENT_ID', 'test-client-id')
    vi.stubEnv('OPEN_WEATHER_MAP_API_KEY', 'test-weather-key')
    vi.stubGlobal('fetch', fetchMock)
    prisma.tractiveAccounts.set(user.id, createTractiveAccount(user.id, 'test-password'))

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AuthGuard)
      .useValue(signedInAs(() => user))
      .compile()
    app = moduleRef.createNestApplication()
    await app.init()
  })

  afterAll(async () => {
    await app.close()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  afterEach(() => getCurrent.mockRestore())

  beforeEach(async () => {
    await app.get<Cache>(CACHE_MANAGER).clear()
    fetchMock.mockReset()
    routes = {
      '/auth/token': {
        body: {
          user_id: 'user-1',
          access_token: 'token',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        },
      },
      '/device_pos_report/ABCDEFGH': {
        body: { time: 1796634000, latlong: [53.349805, -6.26031] },
      },
    }
    getCurrent = vi.spyOn(OpenWeatherAPI.prototype, 'getCurrent').mockResolvedValue({
      lat: 53.35,
      lon: -6.26,
      dt: new Date('2026-12-07T09:00:00Z'),
      dtRaw: 1796634000,
      timezone: undefined,
      timezoneOffset: 0,
      astronomical: {
        sunrise: new Date('2026-12-07T08:00:00Z'),
        sunriseRaw: 1796630400,
        sunset: new Date('2026-12-07T16:00:00Z'),
        sunsetRaw: 1796659200,
      },
      weather: {
        temp: { cur: 8.4, min: 7, max: 9 },
        feelsLike: { cur: 5.9 },
        pressure: 1012,
        humidity: 87,
        dewPoint: undefined,
        clouds: 75,
        uvi: undefined,
        visibility: 10000,
        wind: { speed: 4.6, deg: 230, gust: undefined },
        rain: 0,
        snow: 0,
        conditionId: 500,
        main: 'Rain',
        description: 'light rain',
        icon: { url: 'http://openweathermap.org/img/wn/10d@2x.png', raw: '10d' },
      },
    })
    fetchMock.mockImplementation((url: string) => {
      const { pathname } = new URL(url)
      const route = routes[pathname.replace(/^\/(4|api\/1)/, '')]
      return Promise.resolve(
        route
          ? json(route.body, route.status)
          : json({ code: 8006, message: 'Access denied' }, 403),
      )
    })
  })

  it('GET /trackers/:id/weather returns the weather at the tracker’s last position', async () => {
    const res = await request(app.getHttpServer()).get('/trackers/ABCDEFGH/weather').expect(200)

    expect(res.body).toMatchObject({
      latlong: [53.349805, -6.26031],
      locationTime: '2026-12-07T09:00:00.000Z',
      condition: 'Rain',
      temperatureC: 8.4,
    })
    expect(getCurrent).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'test-weather-key', coordinates: { lat: 53.35, lon: -6.26 } }),
    )
  })

  it('serves repeated requests for a tracker from the cache', async () => {
    await request(app.getHttpServer()).get('/trackers/ABCDEFGH/weather').expect(200)
    await request(app.getHttpServer()).get('/trackers/ABCDEFGH/weather').expect(200)
    expect(getCurrent).toHaveBeenCalledTimes(1)
  })

  it('stores the reading in the database', async () => {
    prisma.weatherReading.create.mockClear()
    await request(app.getHttpServer()).get('/trackers/ABCDEFGH/weather').expect(200)
    expect(prisma.weatherReading.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        trackerId: 'ABCDEFGH',
        latitude: 53.349805,
        temperatureC: 8.4,
      }),
    })
  })

  it('returns 404 for a tracker not on the account', async () => {
    await request(app.getHttpServer()).get('/trackers/nope/weather').expect(404)
    expect(getCurrent).not.toHaveBeenCalled()
  })

  it('returns 503 when OpenWeatherMap rejects the API key', async () => {
    getCurrent.mockRejectedValue(
      new Error(JSON.stringify({ cod: 401, message: 'Invalid API key' })),
    )
    const res = await request(app.getHttpServer()).get('/trackers/ABCDEFGH/weather').expect(503)
    expect(res.body.message).toBe('OpenWeatherMap rejected the API key')
  })

  it('returns 502 when OpenWeatherMap fails', async () => {
    getCurrent.mockRejectedValue(new Error(JSON.stringify({ cod: 500, message: 'Internal error' })))
    const res = await request(app.getHttpServer()).get('/trackers/ABCDEFGH/weather').expect(502)
    expect(res.body.message).toBe('OpenWeatherMap request failed: Internal error')
  })

  it('returns 503 when no API key is configured', async () => {
    const config = app.get(ConfigService)
    const get = config.get.bind(config)
    const spy = vi
      .spyOn(config, 'get')
      .mockImplementation((key: string) => (key === 'OPEN_WEATHER_MAP_API_KEY' ? '' : get(key)))
    try {
      const res = await request(app.getHttpServer()).get('/trackers/ABCDEFGH/weather').expect(503)
      expect(res.body.message).toBe('Weather is not configured on this server')
    } finally {
      spy.mockRestore()
    }
  })
})
