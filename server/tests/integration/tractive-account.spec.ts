import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types.js'
import { AppModule } from '../../src/app.module.js'
import { AuthGuard } from '../../src/auth/auth.guard.js'
import { PrismaService } from '../../src/prisma/prisma.service.js'
import { createPrismaStub } from './prisma.stub.js'
import { TEST_ENCRYPTION_KEY, createTestUser, signedInAs, testEncryption } from './test-user.js'

describe('Tractive account (integration)', () => {
  let app: INestApplication<App>
  const prisma = createPrismaStub()
  const fetchMock = vi.fn()
  const user = createTestUser({ id: '7f9c2a4e-0000-4000-8000-000000000013' })

  beforeAll(async () => {
    vi.stubEnv('ENCRYPTION_KEY', TEST_ENCRYPTION_KEY)
    vi.stubEnv('TRACTIVE_CLIENT_ID', 'test-client-id')
    vi.stubGlobal('fetch', fetchMock)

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

  beforeEach(() => {
    fetchMock.mockReset()
    prisma.tractiveAccount.upsert.mockClear()
  })

  const tokenResponse = () =>
    new Response(
      JSON.stringify({
        user_id: 'tractive-user-1',
        access_token: 'access-token',
        expires_at: 1797033600,
      }),
      { status: 200 },
    )

  it('asks the user to connect an account before using Tractive data (409)', async () => {
    const res = await request(app.getHttpServer()).get('/pets').expect(409)
    expect(res.body.message).toMatch(/Connect a Tractive account first/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('GET /users/tractive-account reports no account', async () => {
    await request(app.getHttpServer())
      .get('/users/tractive-account')
      .query({ email: 'owner@example.com' })
      .expect(200)
      .expect({ connected: false, email: null, sessionExpiresAt: null })
  })

  it('requires the email query parameter', async () => {
    await request(app.getHttpServer()).get('/users/tractive-account').expect(400)
  })

  it('PUT /users/tractive-account validates the body', async () => {
    await request(app.getHttpServer())
      .put('/users/tractive-account')
      .query({ email: 'owner@example.com' })
      .send({ email: 'not-an-email', password: '' })
      .expect(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('PUT /users/tractive-account returns 400 and saves nothing when Tractive rejects the login', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ code: 4002, message: 'Invalid credentials' }), { status: 401 }),
    )
    const res = await request(app.getHttpServer())
      .put('/users/tractive-account')
      .query({ email: 'owner@example.com' })
      .send({ email: 'test@example.com', password: 'wrong' })
      .expect(400)
    expect(res.body.message).toBe('Tractive rejected these credentials')
    expect(prisma.tractiveAccount.upsert).not.toHaveBeenCalled()
  })

  it('PUT /users/tractive-account verifies the login and stores the secrets encrypted', async () => {
    fetchMock.mockResolvedValue(tokenResponse())

    await request(app.getHttpServer())
      .put('/users/tractive-account')
      .query({ email: 'owner@example.com' })
      .send({ email: 'test@example.com', password: 'test-password' })
      .expect(200)
      .expect({
        connected: true,
        email: 'test@example.com',
        sessionExpiresAt: '2026-12-12T00:00:00.000Z',
      })

    const saved = prisma.tractiveAccounts.get(user.id)!
    expect(JSON.stringify(saved)).not.toMatch(/test-password|access-token/)
    expect(testEncryption.decrypt(saved.password)).toBe('test-password')
  })

  it('uses the connected account for later requests without logging in again', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify([]), { status: 200 }))
    await request(app.getHttpServer()).get('/pets').expect(200).expect([])
    expect(fetchMock.mock.calls.map(([url]) => url as string)).toEqual([
      'https://graph.tractive.com/4/user/tractive-user-1/trackable_objects',
    ])
  })

  it('DELETE /users/tractive-account forgets the account', async () => {
    await request(app.getHttpServer())
      .delete('/users/tractive-account')
      .query({ email: 'owner@example.com' })
      .expect(204)
    await request(app.getHttpServer())
      .get('/users/tractive-account')
      .query({ email: 'owner@example.com' })
      .expect(200)
      .expect({ connected: false, email: null, sessionExpiresAt: null })
    await request(app.getHttpServer()).get('/pets').expect(409)
  })
})
