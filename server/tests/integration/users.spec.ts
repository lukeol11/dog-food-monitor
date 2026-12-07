import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types.js'
import { AppModule } from '../../src/app.module.js'
import { AuthGuard } from '../../src/auth/auth.guard.js'
import { PrismaService } from '../../src/prisma/prisma.service.js'
import { createPrismaStub } from './prisma.stub.js'
import { createTestUser, signedInAs } from './test-user.js'

describe('Users endpoints (integration)', () => {
  let app: INestApplication<App>
  const prisma = createPrismaStub()
  let registered = true
  const user = createTestUser()

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AuthGuard)
      .useValue(signedInAs(() => (registered ? user : undefined)))
      .compile()
    app = moduleRef.createNestApplication()
    await app.init()
  })

  afterAll(() => app.close())

  beforeEach(() => {
    registered = true
  })

  it('GET /users returns the signed-in user', async () => {
    const res = await request(app.getHttpServer())
      .get('/users')
      .query({ email: 'owner@example.com' })
      .expect(200)
    expect(res.body).toEqual({
      id: user.id,
      firebaseUid: 'firebase-1',
      email: 'owner@example.com',
      name: 'Owner',
      timezone: 'UTC',
      createdAt: '2026-12-01T00:00:00.000Z',
    })
  })

  it.each([
    ['missing', {}],
    ['not an email', { email: 'owner' }],
  ])('GET /users returns 400 when email is %s', async (_, query) => {
    await request(app.getHttpServer()).get('/users').query(query).expect(400)
  })

  it('PATCH /users updates the name', async () => {
    prisma.user.update.mockResolvedValue({ ...user, name: 'Jane' })
    await request(app.getHttpServer())
      .patch('/users')
      .query({ email: 'owner@example.com' })
      .send({ name: 'Jane' })
      .expect(200)
      .expect((res) => expect(res.body.name).toBe('Jane'))
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: user.id },
      data: { name: 'Jane' },
    })
  })

  it.each([
    ['an empty name', { name: '' }],
    ['fields that cannot be changed', { email: 'other@example.com' }],
  ])('PATCH /users rejects %s', async (_, body) => {
    prisma.user.update.mockClear()
    await request(app.getHttpServer())
      .patch('/users')
      .query({ email: 'owner@example.com' })
      .send(body)
      .expect(400)
    expect(prisma.user.update).not.toHaveBeenCalled()
  })

  describe('an account that has not been set up', () => {
    beforeEach(() => {
      registered = false
      prisma.user.create.mockReset()
    })

    it('GET /users returns 404', async () => {
      await request(app.getHttpServer())
        .get('/users')
        .query({ email: 'owner@example.com' })
        .expect(404)
    })

    it('POST /users creates the user from the signed-in identity', async () => {
      prisma.user.create.mockResolvedValue({ ...user, name: 'Jane', timezone: 'Europe/Dublin' })

      const res = await request(app.getHttpServer())
        .post('/users')
        .query({ email: 'owner@example.com' })
        .send({ name: 'Jane', timezone: 'Europe/Dublin' })
        .expect(201)

      expect(res.body).toMatchObject({ name: 'Jane', timezone: 'Europe/Dublin' })
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          firebaseUid: 'firebase-1',
          email: 'owner@example.com',
          name: 'Jane',
          timezone: 'Europe/Dublin',
        },
      })
    })

    it.each([
      ['no name', { timezone: 'Europe/Dublin' }],
      ['an invalid time zone', { name: 'Jane', timezone: 'Mars/Olympus' }],
    ])('POST /users rejects %s', async (_, body) => {
      await request(app.getHttpServer())
        .post('/users')
        .query({ email: 'owner@example.com' })
        .send(body)
        .expect(400)
      expect(prisma.user.create).not.toHaveBeenCalled()
    })
  })

  it('POST /users returns 409 when the account is already set up', async () => {
    prisma.user.create.mockClear()
    await request(app.getHttpServer())
      .post('/users')
      .query({ email: 'owner@example.com' })
      .send({ name: 'Jane', timezone: 'Europe/Dublin' })
      .expect(409)
    expect(prisma.user.create).not.toHaveBeenCalled()
  })
})
