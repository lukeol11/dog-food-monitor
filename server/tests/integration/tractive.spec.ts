import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types.js'
import { AppModule } from '../../src/app.module.js'
import { AuthGuard } from '../../src/auth/auth.guard.js'
import { PrismaService } from '../../src/prisma/prisma.service.js'
import { createPrismaStub } from './prisma.stub.js'

describe('Tractive endpoints (integration)', () => {
  let app: INestApplication<App>
  const prisma = createPrismaStub()
  const fetchMock = vi.fn()
  let routes: Record<string, { status?: number; body: unknown }>

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

  beforeAll(async () => {
    vi.stubEnv('TRACTIVE_EMAIL', 'test@example.com')
    vi.stubEnv('TRACTIVE_PASSWORD', 'test-password')
    vi.stubEnv('TRACTIVE_CLIENT_ID', 'test-client-id')
    vi.stubGlobal('fetch', fetchMock)

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile()
    app = moduleRef.createNestApplication()
    await app.init()
  })

  afterAll(async () => {
    await app.close()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  beforeEach(() => {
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
      const path = pathname.replace(/^\/(4|api\/1)/, '')
      const route = routes[path]
      return Promise.resolve(
        route
          ? json(route.body, route.status)
          : json({ code: 8006, message: 'Access denied' }, 403),
      )
    })
  })

  const tractiveRequests = () =>
    fetchMock.mock.calls.map(([url]) => url as string).filter((u) => !u.endsWith('/auth/token'))

  it('GET /tractive/trackers lists tracker IDs', async () => {
    routes['/user/user-1/trackers'] = { body: [{ _id: 'ABCDEFGH', _type: 'tracker' }] }
    await request(app.getHttpServer()).get('/tractive/trackers').expect(200).expect(['ABCDEFGH'])
  })

  it('GET /tractive/trackers/:id strips _ fields, camelCases keys and returns ISO timestamps', async () => {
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
      .get('/tractive/trackers/ABCDEFGH')
      .expect(200)
      .expect({ hwId: 'ABCDEFGH', prioritizedZoneEnteredAt: '2026-12-05T00:00:00.000Z' })
  })

  it('GET /tractive/trackers/:id returns 404 for a tracker not on the account', async () => {
    const res = await request(app.getHttpServer()).get('/tractive/trackers/ZZZZZZZZ').expect(404)
    expect(res.body.message).toBe('Tracker ZZZZZZZZ not found')
  })

  it('GET /tractive/trackers/:id/battery returns the battery level', async () => {
    routes['/device_hw_report/ABCDEFGH'] = { body: { battery_level: 100, time: 1796428800 } }
    await request(app.getHttpServer())
      .get('/tractive/trackers/ABCDEFGH/battery')
      .expect(200)
      .expect({ batteryLevel: 100 })
  })

  it('GET /tractive/trackers/:id/history converts ISO query params for Tractive', async () => {
    routes['/tracker/ABCDEFGH/positions'] = { body: [[{ time: 1796428800, alt: 60 }]] }
    await request(app.getHttpServer())
      .get('/tractive/trackers/ABCDEFGH/history')
      .query({ from: '2026-12-05T00:00:00Z', to: '2026-12-05T12:00:00Z' })
      .expect(200)
      .expect([[{ time: '2026-12-05T00:00:00.000Z', alt: 60 }]])
    const params = new URL(tractiveRequests()[0]).searchParams
    expect(params.get('time_from')).toBe('1796428800')
    expect(params.get('time_to')).toBe('1796472000')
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
  ])('GET /tractive/trackers/:id/history returns 400 for %s', async (_, query, message) => {
    const res = await request(app.getHttpServer())
      .get('/tractive/trackers/ABCDEFGH/history')
      .query(query)
      .expect(400)
    expect(res.body.message).toMatch(message)
    expect(tractiveRequests()).toHaveLength(0)
  })

  it('GET /tractive/pets/:id/health returns the overview', async () => {
    const overview = { petId: 'pet-1', activity: { minutesActive: 146, minutesGoal: 60 } }
    routes['/pet/pet-1/health/overview'] = { body: overview }
    await request(app.getHttpServer())
      .get('/tractive/pets/pet-1/health')
      .expect(200)
      .expect(overview)
  })

  it('returns 502 when Tractive is unreachable for a data request', async () => {
    fetchMock.mockImplementation((url: string) =>
      url.endsWith('/auth/token')
        ? Promise.resolve(json(routes['/auth/token'].body))
        : Promise.reject(new TypeError('fetch failed')),
    )
    const res = await request(app.getHttpServer()).get('/tractive/pets').expect(502)
    expect(res.body.message).toBe('Could not reach Tractive: fetch failed')
  })
})

describe('Tractive endpoints when the login is rejected (integration)', () => {
  let app: INestApplication<App>
  const prisma = createPrismaStub()
  const fetchMock = vi.fn()

  beforeAll(async () => {
    vi.stubEnv('TRACTIVE_EMAIL', 'test@example.com')
    vi.stubEnv('TRACTIVE_PASSWORD', 'wrong-password')
    vi.stubEnv('TRACTIVE_CLIENT_ID', 'test-client-id')
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ code: 4002, message: 'Invalid credentials' }), { status: 401 }),
    )

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile()
    app = moduleRef.createNestApplication()
    await app.init()
  })

  afterAll(async () => {
    await app.close()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('returns 503 and stops logging in after Tractive rejects the credentials', async () => {
    const first = await request(app.getHttpServer()).get('/tractive/trackers').expect(503)
    const second = await request(app.getHttpServer()).get('/tractive/pets').expect(503)

    expect(first.body.message).toMatch(/^Tractive rejected the login: Invalid credentials/)
    expect(second.body.message).toBe(first.body.message)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
