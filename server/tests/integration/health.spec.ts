import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types.js'
import { AppModule } from '../../src/app.module.js'
import { PrismaService } from '../../src/prisma/prisma.service.js'
import { createPrismaStub } from './prisma.stub.js'

describe('Health endpoints (integration)', () => {
  let app: INestApplication<App>
  let prisma = createPrismaStub()
  const fetchMock = vi.fn()

  beforeEach(async () => {
    prisma = createPrismaStub()
    vi.stubEnv('TRACTIVE_EMAIL', 'test@example.com')
    vi.stubEnv('TRACTIVE_PASSWORD', 'test-password')
    vi.stubEnv('TRACTIVE_CLIENT_ID', 'test-client-id')
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile()
    app = moduleRef.createNestApplication()
    await app.init()
  })

  afterEach(async () => {
    await app.close()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  const respondWith = (graphStatus: number, apsStatus: number) =>
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        new Response(null, {
          status: url.includes('aps-api.tractive.com') ? apsStatus : graphStatus,
        }),
      ),
    )

  it('GET /health/live is up without checking anything external', async () => {
    await request(app.getHttpServer()).get('/health/live').expect(200).expect({
      status: 'ok',
      info: {},
      error: {},
      details: {},
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('GET /health/ready is up when the database answers', async () => {
    const res = await request(app.getHttpServer()).get('/health/ready').expect(200)

    expect(res.body.details).toMatchObject({ database: { status: 'up' } })
    expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith('SELECT 1')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('GET /health/ready returns 503 when the database query fails', async () => {
    prisma.$queryRawUnsafe.mockRejectedValue(new Error('Connection terminated unexpectedly'))

    const res = await request(app.getHttpServer()).get('/health/ready').expect(503)

    expect(res.body.error).toMatchObject({ database: { status: 'down' } })
  })

  it('GET /health/dependencies is up when both Tractive APIs answer', async () => {
    respondWith(404, 401)

    const res = await request(app.getHttpServer()).get('/health/dependencies').expect(200)

    expect(res.body.details).toMatchObject({
      'tractive-graph-api': { status: 'up' },
      'tractive-aps-api': { status: 'up' },
    })
  })

  it('GET /health/dependencies returns 503 and names the failing Tractive API', async () => {
    respondWith(404, 503)

    const res = await request(app.getHttpServer()).get('/health/dependencies').expect(503)

    expect(res.body.info).toMatchObject({ 'tractive-graph-api': { status: 'up' } })
    expect(res.body.error).toMatchObject({ 'tractive-aps-api': { status: 'down' } })
  })
})
