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
  const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {})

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
    error.mockRestore()
  })

  beforeEach(() => {
    log.mockClear()
    error.mockClear()
  })

  const httpMessages = (spy: typeof log) =>
    spy.mock.contexts
      .map((logger, i) => [
        (logger as unknown as { context?: string }).context,
        spy.mock.calls[i]![0],
      ])
      .filter(([context]) => context === 'HTTP')
      .map(([, message]) => message)

  it('logs the method, path, status and duration of each request', async () => {
    await request(app.getHttpServer()).get('/health/live').expect(200)
    expect(httpMessages(log)).toEqual([expect.stringMatching(/^GET \/health\/live 200 \d+ms$/)])
    expect(httpMessages(error)).toEqual([])
  })

  it('leaves the query string out of the log', async () => {
    await request(app.getHttpServer()).get('/users').query({ email: 'owner@example.com' })
    const messages = [...httpMessages(log), ...httpMessages(error)]
    expect(messages).toEqual([expect.stringMatching(/^GET \/users \d{3} \d+ms$/)])
  })

  it('logs non-OK responses as errors', async () => {
    await request(app.getHttpServer()).get('/pets/pet-1/health').expect(401)
    expect(httpMessages(error)).toEqual([
      expect.stringMatching(/^GET \/pets\/pet-1\/health 401 \d+ms$/),
    ])
    expect(httpMessages(log)).toEqual([])
  })
})
