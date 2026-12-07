import { INestApplication, Logger } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types.js'
import { AppModule } from '../../src/app.module.js'
import { PrismaService } from '../../src/prisma/prisma.service.js'
import { createPrismaStub } from './prisma.stub.js'

describe('Request logging (integration)', () => {
  let app: INestApplication<App>
  const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {})

  beforeAll(async () => {
    vi.stubEnv('AUTH_ENABLED', 'true')
    vi.stubEnv('FIREBASE_PROJECT_ID', 'test-project')
    vi.stubEnv('TRACTIVE_CLIENT_ID', 'test-client-id')

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(createPrismaStub())
      .compile()
    app = moduleRef.createNestApplication()
    await app.init()
  })

  afterAll(async () => {
    await app.close()
    vi.unstubAllEnvs()
    log.mockRestore()
  })

  beforeEach(() => {
    log.mockClear()
  })

  const loggedRoutes = () =>
    log.mock.contexts
      .map((logger, i) => [
        (logger as unknown as { context?: string }).context,
        log.mock.calls[i]![0],
      ])
      .filter(([context]) => context === 'HTTP')
      .map(([, message]) => message)

  it('logs the method and path of each request', async () => {
    await request(app.getHttpServer()).get('/health/live').expect(200)
    expect(loggedRoutes()).toEqual(['GET /health/live'])
  })

  it('leaves the query string out of the log', async () => {
    await request(app.getHttpServer()).get('/users').query({ email: 'owner@example.com' })
    expect(loggedRoutes()).toEqual(['GET /users'])
  })

  it('logs requests the auth guard rejects', async () => {
    await request(app.getHttpServer()).get('/pets/pet-1').expect(401)
    expect(loggedRoutes()).toEqual(['GET /pets/pet-1'])
  })
})
