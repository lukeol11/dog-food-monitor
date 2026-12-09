import { CACHE_MANAGER } from '@nestjs/cache-manager'
import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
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

describe('Trackers endpoints (integration)', () => {
  let app: INestApplication<App>
  const prisma = createPrismaStub()
  const fetchMock = vi.fn()
  const user = createTestUser({ id: '7f9c2a4e-0000-4000-8000-000000000011' })
  const password = 'test-password'
  let routes: Record<string, { status?: number; body: unknown }>

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

  beforeAll(async () => {
    vi.stubEnv('ENCRYPTION_KEY', TEST_ENCRYPTION_KEY)
    vi.stubEnv('TRACTIVE_CLIENT_ID', 'test-client-id')
    vi.stubGlobal('fetch', fetchMock)
    prisma.tractiveAccounts.set(user.id, createTractiveAccount(user.id, password))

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
    }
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

  const tractiveRequests = () =>
    fetchMock.mock.calls.map(([url]) => url as string).filter((u) => !u.endsWith('/auth/token'))

  it('GET /trackers lists the trackers on the user’s Tractive account', async () => {
    routes['/user/user-1/trackers'] = { body: [{ _id: 'ABCDEFGH', _type: 'tracker' }] }
    routes['/tracker/ABCDEFGH'] = { body: { _id: 'ABCDEFGH', hw_id: 'ABCDEFGH' } }
    await request(app.getHttpServer())
      .get('/trackers')
      .expect(200)
      .expect([{ hwId: 'ABCDEFGH' }])
  })

  it('GET /trackers?id= strips _ fields, camelCases keys and returns ISO timestamps', async () => {
    routes['/tracker/ABCDEFGH'] = {
      body: {
        hw_id: 'ABCDEFGH',
        prioritized_zone_entered_at: 1796428800,
        _id: 'ABCDEFGH',
        _type: 'tracker',
        _version: 'abc',
      },
    }
    await request(app.getHttpServer())
      .get('/trackers?id=ABCDEFGH')
      .expect(200)
      .expect([{ hwId: 'ABCDEFGH', prioritizedZoneEnteredAt: '2026-12-05T00:00:00.000Z' }])
    expect(tractiveRequests().some((url) => url.endsWith('/trackers'))).toBe(false)
  })

  it('GET /trackers?id= returns 404 for a tracker not on the account', async () => {
    const res = await request(app.getHttpServer()).get('/trackers?id=ZZZZZZZZ').expect(404)
    expect(res.body.message).toBe('Tracker ZZZZZZZZ not found')
  })

  it('GET /trackers/:id/hardware returns the hardware report with battery level', async () => {
    routes['/device_hw_report/ABCDEFGH'] = {
      body: { _id: 'ABCDEFGH', battery_level: 87, battery_state: 'REGULAR', time: 1796428800 },
    }
    await request(app.getHttpServer())
      .get('/trackers/ABCDEFGH/hardware')
      .expect(200)
      .expect({ batteryLevel: 87, batteryState: 'REGULAR', time: '2026-12-05T00:00:00.000Z' })
  })

  const trackerWith = (capabilities: string[]) => ({
    body: { _id: 'ABCDEFGH', hw_id: 'ABCDEFGH', capabilities },
  })

  it.each([
    ['light', 'led_control'],
    ['buzzer', 'buzzer_control'],
  ])('PUT /trackers/:id/%s sends the %s command to Tractive', async (path, command) => {
    routes['/tracker/ABCDEFGH'] = trackerWith(['LED', 'BUZZER'])
    routes[`/tracker/ABCDEFGH/command/${command}/on`] = { body: { pending: true } }
    routes[`/tracker/ABCDEFGH/command/${command}/off`] = { body: { pending: true } }

    await request(app.getHttpServer())
      .put(`/trackers/ABCDEFGH/${path}`)
      .send({ on: true })
      .expect(204)
    await request(app.getHttpServer())
      .put(`/trackers/ABCDEFGH/${path}`)
      .send({ on: false })
      .expect(204)

    expect(tractiveRequests().filter((url) => url.includes('/command/'))).toEqual([
      `https://graph.tractive.com/4/tracker/ABCDEFGH/command/${command}/on`,
      `https://graph.tractive.com/4/tracker/ABCDEFGH/command/${command}/off`,
    ])
  })

  it('PUT /trackers/:id/light sends the command every time, without caching', async () => {
    routes['/tracker/ABCDEFGH'] = trackerWith(['LED'])
    routes['/tracker/ABCDEFGH/command/led_control/on'] = { body: { pending: true } }
    await request(app.getHttpServer()).put('/trackers/ABCDEFGH/light').send({ on: true })
    await request(app.getHttpServer()).put('/trackers/ABCDEFGH/light').send({ on: true })
    expect(tractiveRequests().filter((url) => url.includes('/command/'))).toHaveLength(2)
  })

  it.each([
    ['light', 'BUZZER', 'Tracker ABCDEFGH has no light'],
    ['buzzer', 'LED', 'Tracker ABCDEFGH has no buzzer'],
  ])(
    'PUT /trackers/:id/%s returns 400 without sending a command when the tracker lacks it',
    async (path, otherCapability, message) => {
      routes['/tracker/ABCDEFGH'] = trackerWith([otherCapability])
      const res = await request(app.getHttpServer())
        .put(`/trackers/ABCDEFGH/${path}`)
        .send({ on: true })
        .expect(400)
      expect(res.body.message).toBe(message)
      expect(tractiveRequests().some((url) => url.includes('/command/'))).toBe(false)
    },
  )

  it('PUT /trackers/:id/:control rejects an unknown control', async () => {
    await request(app.getHttpServer())
      .put('/trackers/ABCDEFGH/siren')
      .send({ on: true })
      .expect(400)
    expect(tractiveRequests()).toEqual([])
  })

  it('PUT /trackers/:id/light rejects a body without a boolean "on"', async () => {
    await request(app.getHttpServer())
      .put('/trackers/ABCDEFGH/light')
      .send({ on: 'yes' })
      .expect(400)
    expect(tractiveRequests()).toEqual([])
  })

  it('PUT /trackers/:id/buzzer returns 404 for a tracker not on the account', async () => {
    const res = await request(app.getHttpServer())
      .put('/trackers/ZZZZZZZZ/buzzer')
      .send({ on: true })
      .expect(404)
    expect(res.body.message).toBe('Tracker ZZZZZZZZ not found')
  })

  it('GET /trackers/:id/location returns the latest position', async () => {
    routes['/device_pos_report/ABCDEFGH'] = {
      body: { latlong: [53.3, -6.2], time: 1796428800 },
    }
    await request(app.getHttpServer())
      .get('/trackers/ABCDEFGH/location')
      .expect(200)
      .expect({ latlong: [53.3, -6.2], time: '2026-12-05T00:00:00.000Z' })
  })

  it('POST /trackers/:id/location/sync saves the positions Tractive returns', async () => {
    routes['/tracker/ABCDEFGH'] = { body: { _id: 'ABCDEFGH', hw_id: 'ABCDEFGH' } }
    routes['/tracker/ABCDEFGH/positions'] = {
      body: [
        [
          {
            time: 1796428800,
            latlong: [53.3, -6.2],
            alt: 60,
            speed: null,
            course: null,
            pos_uncertainty: 30,
            sensor_used: 'GPS',
          },
        ],
      ],
    }

    await request(app.getHttpServer()).post('/trackers/ABCDEFGH/location/sync').expect(204)

    expect(prisma.trackerPosition.createMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            trackerId: 'ABCDEFGH',
            time: new Date('2026-12-05T00:00:00Z'),
            latitude: 53.3,
            longitude: -6.2,
          }),
        ],
      }),
    )
  })

  it('POST /trackers/:id/location/sync returns 404 for a tracker not on the account', async () => {
    const res = await request(app.getHttpServer())
      .post('/trackers/ZZZZZZZZ/location/sync')
      .expect(404)
    expect(res.body.message).toBe('Tracker ZZZZZZZZ not found')
  })

  it('GET /trackers/:id/location/history asks Tractive when nothing is saved', async () => {
    routes['/tracker/ABCDEFGH'] = { body: { _id: 'ABCDEFGH', hw_id: 'ABCDEFGH' } }
    routes['/tracker/ABCDEFGH/positions'] = { body: [[{ time: 1796428800, alt: 60 }]] }
    await request(app.getHttpServer())
      .get('/trackers/ABCDEFGH/location/history')
      .query({ from: '2026-12-05T00:00:00Z', to: '2026-12-05T12:00:00Z' })
      .expect(200)
      .expect([[{ time: '2026-12-05T00:00:00.000Z', alt: 60 }]])
    const positionsRequest = tractiveRequests().find((url) => url.includes('/positions'))!
    const params = new URL(positionsRequest).searchParams
    expect(params.get('time_from')).toBe('1796428800')
    expect(params.get('time_to')).toBe('1796472000')
  })

  it('GET /trackers/:id/location/history serves saved positions without asking Tractive', async () => {
    routes['/tracker/ABCDEFGH'] = { body: { _id: 'ABCDEFGH', hw_id: 'ABCDEFGH' } }
    prisma.trackerPosition.findMany.mockResolvedValueOnce([
      {
        id: 'row-1',
        trackerId: 'ABCDEFGH',
        time: new Date('2026-12-05T06:00:00Z'),
        latitude: 53.3,
        longitude: -6.2,
        altitudeM: 60,
        speed: null,
        courseDeg: null,
        positionUncertaintyM: 30,
        sensorUsed: 'GPS',
        createdAt: new Date('2026-12-05T06:30:00Z'),
      },
    ])

    await request(app.getHttpServer())
      .get('/trackers/ABCDEFGH/location/history')
      .query({ from: '2026-12-05T00:00:00Z', to: '2026-12-05T12:00:00Z' })
      .expect(200)
      .expect([
        [
          {
            time: '2026-12-05T06:00:00.000Z',
            latlong: [53.3, -6.2],
            alt: 60,
            speed: null,
            course: null,
            posUncertainty: 30,
            sensorUsed: 'GPS',
          },
        ],
      ])
    expect(tractiveRequests().some((url) => url.includes('/positions'))).toBe(false)
  })

  it.each([
    [
      'a non-ISO "from"',
      { from: 'yesterday', to: '2026-12-05T12:00:00Z' },
      /"from" must be an ISO/,
    ],
    ['a missing "to"', { from: '2026-12-05T00:00:00Z' }, /"to" must be an ISO/],
    [
      '"from" after "to"',
      { from: '2026-12-05T12:00:00Z', to: '2026-12-05T00:00:00Z' },
      /"from" must be before "to"/,
    ],
  ])('GET /trackers/:id/location/history returns 400 for %s', async (_, query, message) => {
    const res = await request(app.getHttpServer())
      .get('/trackers/ABCDEFGH/location/history')
      .query(query)
      .expect(400)
    expect(res.body.message).toEqual(expect.arrayContaining([expect.stringMatching(message)]))
    expect(tractiveRequests()).toHaveLength(0)
  })
})
