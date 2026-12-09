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

describe('Pets endpoints (integration)', () => {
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

  const rawPet = {
    _id: 'pet-1',
    _type: 'tracker_object',
    device_id: 'ABCDEFGH',
    home_location: [53.3, -6.2],
    details: {
      name: 'Rex',
      pet_type: 'DOG',
      gender: 'F',
      birthday: 1577836800,
      weight: 12000,
      neutered: true,
      chip_id: '000000000000000',
      activity_settings: { daily_active_minutes_goal: 60 },
    },
  }

  const pet = {
    id: 'pet-1',
    trackerId: 'ABCDEFGH',
    name: 'Rex',
    petType: 'DOG',
    gender: 'F',
    birthday: '2020-01-01T00:00:00.000Z',
    weightGrams: 12000,
    neutered: true,
    dailyActiveMinutesGoal: 60,
  }

  it('GET /pets lists the pets on the user’s Tractive account', async () => {
    routes['/user/user-1/trackable_objects'] = { body: [{ _id: 'pet-1', _type: 'tracker_object' }] }
    routes['/trackable_object/pet-1'] = { body: rawPet }
    await request(app.getHttpServer()).get('/pets').expect(200).expect([pet])
  })

  it('GET /pets?id= returns only that pet, without home location or chip ID', async () => {
    routes['/trackable_object/pet-1'] = { body: rawPet }
    const res = await request(app.getHttpServer()).get('/pets?id=pet-1').expect(200).expect([pet])
    expect(JSON.stringify(res.body)).not.toMatch(/53\.3|000000000000000/)
  })

  it('GET /pets?id= returns 404 for a pet not on the account', async () => {
    const res = await request(app.getHttpServer()).get('/pets?id=nope').expect(404)
    expect(res.body.message).toBe('Pet nope not found')
  })

  it('serves repeated requests from the cache', async () => {
    routes['/trackable_object/pet-1'] = { body: rawPet }
    await request(app.getHttpServer()).get('/pets?id=pet-1').expect(200)
    await request(app.getHttpServer()).get('/pets?id=pet-1').expect(200)

    const petRequests = fetchMock.mock.calls.filter(([url]) =>
      (url as string).endsWith('/trackable_object/pet-1'),
    )
    expect(petRequests).toHaveLength(1)
  })

  it('GET /pets/:id/image returns the pet’s profile picture', async () => {
    routes['/trackable_object/pet-1'] = {
      body: { ...rawPet, details: { ...rawPet.details, profile_picture_id: 'pic-1' } },
    }
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47])
    const routeJson = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url: string) =>
      new URL(url).pathname === '/4/media/resource/pic-1.128_128_1.jpg'
        ? Promise.resolve(new Response(png, { headers: { 'Content-Type': 'image/png' } }))
        : routeJson(url),
    )

    const res = await request(app.getHttpServer()).get('/pets/pet-1/image').expect(200)

    expect(res.headers['content-type']).toBe('image/png')
    expect(res.headers['cache-control']).toBe('private, max-age=600')
    expect(res.body).toEqual(png)
  })

  it('GET /pets/:id/image returns 404 when the pet has no picture', async () => {
    routes['/trackable_object/pet-1'] = { body: rawPet }
    const res = await request(app.getHttpServer()).get('/pets/pet-1/image').expect(404)
    expect(res.body.message).toBe('Pet pet-1 has no picture')
  })

  it('GET /pets/:id/health returns the overview', async () => {
    const overview = { petId: 'pet-1', activity: { minutesActive: 146, minutesGoal: 60 } }
    routes['/pet/pet-1/health/overview'] = { body: overview }
    await request(app.getHttpServer()).get('/pets/pet-1/health').expect(200).expect(overview)
  })

  it('POST /pets/:id/health/sync skips the cache and saves the latest health data', async () => {
    routes['/trackable_object/pet-1'] = { body: rawPet }
    routes['/pet/pet-1/health/overview'] = {
      body: {
        pet_id: 'pet-1',
        activity_data_synced_at: '2026-12-09T03:40:00.000Z',
        activity: {
          minutes_active: 146,
          minutes_goal: 60,
          hourly_distribution: [],
          hourly_distribution_very_active: [],
        },
        sleep: { minutes_day_sleep: 120, minutes_night_sleep: 540, minutes_calm: 180 },
        bark: { status: 'NORMAL' },
        resting_heart_rate: { status: 'NORMAL' },
        resting_respiratory_rate: { status: 'NORMAL' },
        scratch: { status: 'NORMAL' },
        state_timeline: { segments: [] },
      },
    }
    await request(app.getHttpServer()).get('/pets/pet-1/health').expect(200)

    await request(app.getHttpServer()).post('/pets/pet-1/health/sync').expect(204)

    const overviewRequests = fetchMock.mock.calls.filter(([url]) =>
      (url as string).endsWith('/pet/pet-1/health/overview'),
    )
    expect(overviewRequests).toHaveLength(2)
    expect(prisma.petHealth.upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          petId_trackerId_date: expect.objectContaining({ petId: 'pet-1', trackerId: 'ABCDEFGH' }),
        },
        update: expect.objectContaining({ activeMinutes: 146 }),
      }),
    )
  })

  it('POST /pets/:id/health/sync returns 404 for a pet not on the account', async () => {
    const res = await request(app.getHttpServer()).post('/pets/nope/health/sync').expect(404)
    expect(res.body.message).toBe('Pet nope not found')
  })

  it('GET /pets/:id/health/history returns saved days for the requested range', async () => {
    routes['/trackable_object/pet-1'] = { body: rawPet }
    prisma.petHealth.findMany.mockResolvedValueOnce([
      {
        id: 'row-1',
        petId: 'pet-1',
        trackerId: 'ABCDEFGH',
        date: new Date('2026-12-08T00:00:00Z'),
        activityDataSyncedAt: new Date('2026-12-08T23:40:00Z'),
        activeMinutes: 146,
        activeMinutesGoal: 60,
        hourlyActiveMinutes: [],
        hourlyVeryActiveMinutes: [],
        daySleepMinutes: 120,
        nightSleepMinutes: 540,
        calmMinutes: 180,
        barkStatus: 'NORMAL',
        restingHeartRateStatus: 'NORMAL',
        restingRespiratoryRateStatus: 'NORMAL',
        scratchStatus: 'NORMAL',
        stateSegments: [],
        createdAt: new Date('2026-12-08T00:55:00Z'),
        updatedAt: new Date('2026-12-08T23:55:00Z'),
      },
    ])

    const res = await request(app.getHttpServer())
      .get('/pets/pet-1/health/history?from=2026-12-01&to=2026-12-08')
      .expect(200)

    expect(res.body).toHaveLength(1)
    expect(res.body[0]).toMatchObject({ date: '2026-12-08', activeMinutes: 146 })
  })

  it('GET /pets/:id/health/history rejects dates that are not YYYY-MM-DD', async () => {
    const res = await request(app.getHttpServer())
      .get('/pets/pet-1/health/history?from=2026-12-01T00:00:00Z')
      .expect(400)
    expect(res.body.message).toContain('"from" must be a date in the form YYYY-MM-DD')
  })

  it('GET /pets/:id/health/history rejects "from" after "to"', async () => {
    const res = await request(app.getHttpServer())
      .get('/pets/pet-1/health/history?from=2026-12-09&to=2026-12-01')
      .expect(400)
    expect(res.body.message).toContain('"from" must not be after "to"')
  })

  it('returns 502 when Tractive is unreachable', async () => {
    fetchMock.mockImplementation((url: string) =>
      url.endsWith('/auth/token')
        ? Promise.resolve(json(routes['/auth/token'].body))
        : Promise.reject(new TypeError('fetch failed')),
    )
    const res = await request(app.getHttpServer()).get('/pets').expect(502)
    expect(res.body.message).toBe('Could not reach Tractive: fetch failed')
  })
})

describe('Pets endpoints when the Tractive login is rejected (integration)', () => {
  let app: INestApplication<App>
  const prisma = createPrismaStub()
  const fetchMock = vi.fn()
  const user = createTestUser({ id: '7f9c2a4e-0000-4000-8000-000000000012' })
  const password = 'wrong-password'

  beforeAll(async () => {
    vi.stubEnv('ENCRYPTION_KEY', TEST_ENCRYPTION_KEY)
    vi.stubEnv('TRACTIVE_CLIENT_ID', 'test-client-id')
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ code: 4002, message: 'Invalid credentials' }), { status: 401 }),
    )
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

  it('returns 503 and stops logging in after Tractive rejects the credentials', async () => {
    const first = await request(app.getHttpServer()).get('/pets').expect(503)
    const second = await request(app.getHttpServer()).get('/pets?id=pet-1').expect(503)

    expect(first.body.message).toMatch(/^Tractive rejected the login: Invalid credentials/)
    expect(second.body.message).toBe(first.body.message)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
