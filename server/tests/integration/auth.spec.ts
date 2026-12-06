import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types.js'
import { AppModule } from '../../src/app.module.js'
import { PrismaService } from '../../src/prisma/prisma.service.js'
import { createPrismaStub } from './prisma.stub.js'

describe('Authentication (integration)', () => {
  let app: INestApplication<App>
  const fetchMock = vi.fn()

  beforeAll(async () => {
    vi.stubEnv('AUTH_ENABLED', 'true')
    vi.stubEnv('FIREBASE_PROJECT_ID', 'test-project')
    vi.stubEnv('TRACTIVE_EMAIL', 'test@example.com')
    vi.stubEnv('TRACTIVE_PASSWORD', 'test-password')
    vi.stubEnv('TRACTIVE_CLIENT_ID', 'test-client-id')
    vi.stubGlobal('fetch', fetchMock)

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(createPrismaStub())
      .compile()
    app = moduleRef.createNestApplication()
    await app.init()
  })

  afterAll(async () => {
    await app.close()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('rejects a protected route without a token', async () => {
    const res = await request(app.getHttpServer()).get('/tractive/trackers').expect(401)
    expect(res.body.message).toBe('Missing bearer token')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects a malformed token', async () => {
    const res = await request(app.getHttpServer())
      .get('/tractive/pets')
      .set('Authorization', 'Bearer not-a-jwt')
      .expect(401)
    expect(res.body.message).toBe('Invalid or expired token')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('keeps health endpoints public', async () => {
    await request(app.getHttpServer()).get('/health/live').expect(200)
  })
})
