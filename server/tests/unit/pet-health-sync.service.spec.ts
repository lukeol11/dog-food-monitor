import dayjs from 'dayjs'
import type { HealthOverviewDto } from '../../src/api-clients/tractive/dto/health-overview.dto.js'
import type { TractiveApiClient } from '../../src/api-clients/tractive/tractive-api-client.service.js'
import { Prisma, type User } from '../../src/generated/prisma/client.js'
import { PetHealthSyncService, tractiveDay } from '../../src/pets/pet-health-sync.service.js'
import type { PrismaService } from '../../src/prisma/prisma.service.js'
import type { UsersService } from '../../src/users/users.service.js'

const user = { id: 'user-1', timezone: 'America/New_York' } as User

const overview = {
  petId: 'pet-1',
  activityDataSyncedAt: '2026-12-09T03:40:00.000Z',
  activity: {
    minutesActive: 146,
    minutesGoal: 60,
    hourlyDistribution: Array(24).fill(2),
    hourlyDistributionVeryActive: Array(24).fill(1),
  },
  rest: null,
  sleep: { minutesDaySleep: 120, minutesNightSleep: 540, minutesCalm: 180 },
  bark: { status: 'NORMAL', dayOffset: 0 },
  restingHeartRate: { status: 'NORMAL', dayOffset: 0 },
  restingRespiratoryRate: { status: 'NORMAL', dayOffset: 1 },
  scratch: { status: 'INFREQUENT', dayOffset: 0 },
  healthAlerts: { unseenCount: 0 },
  associatedData: [],
  separationPhaseStatus: { isPhaseOngoing: false, phaseStartedAt: null },
  stateTimeline: { segments: [{ startOffsetSeconds: 0, durationSeconds: 3600, state: 'SLEEP' }] },
} satisfies HealthOverviewDto

const segments = [{ startOffsetSeconds: 0, durationSeconds: 3600, state: 'SLEEP' }]

describe('PetHealthSyncService', () => {
  let tractive: Record<'getPetIds' | 'getPet' | 'getHealthOverview', ReturnType<typeof vi.fn>>
  let users: { findAllWithTractiveAccount: ReturnType<typeof vi.fn> }
  let upsert: ReturnType<typeof vi.fn>
  let service: PetHealthSyncService

  beforeEach(() => {
    tractive = {
      getPetIds: vi.fn().mockResolvedValue(['pet-1']),
      getPet: vi.fn().mockResolvedValue({ deviceId: 'ABCDEFGH' }),
      getHealthOverview: vi.fn().mockResolvedValue(overview),
    }
    users = { findAllWithTractiveAccount: vi.fn().mockResolvedValue([user]) }
    upsert = vi.fn().mockResolvedValue({})
    service = new PetHealthSyncService(
      users as unknown as UsersService,
      tractive as unknown as TractiveApiClient,
      { petHealth: { upsert } } as unknown as PrismaService,
    )
  })

  it('saves one row per pet, tracker and day', async () => {
    await service.syncUser(user, dayjs('2026-12-09T03:55:00Z'))

    const date = new Date('2026-12-09T00:00:00Z')
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { petId_trackerId_date: { petId: 'pet-1', trackerId: 'ABCDEFGH', date } },
        create: expect.objectContaining({ petId: 'pet-1', trackerId: 'ABCDEFGH', date }),
        update: expect.not.objectContaining({ petId: expect.anything() }),
      }),
    )
  })

  it('maps the overview into columns', async () => {
    await service.syncUser(user, dayjs('2026-12-09T12:00:00Z'))

    expect(upsert.mock.calls[0][0].update).toEqual({
      activityDataSyncedAt: new Date('2026-12-09T03:40:00.000Z'),
      activeMinutes: 146,
      activeMinutesGoal: 60,
      hourlyActiveMinutes: Array(24).fill(2),
      hourlyVeryActiveMinutes: Array(24).fill(1),
      daySleepMinutes: 120,
      nightSleepMinutes: 540,
      calmMinutes: 180,
      barkStatus: 'NORMAL',
      restingHeartRateStatus: 'NORMAL',
      restingRespiratoryRateStatus: 'NORMAL',
      scratchStatus: 'INFREQUENT',
      stateSegments: { deleteMany: {}, create: segments },
    })
  })

  it('saves the state timeline as segment rows', async () => {
    await service.syncUser(user)

    expect(upsert.mock.calls[0][0].create.stateSegments).toEqual({ create: segments })
  })

  it('replaces the day’s segments when it is saved again', async () => {
    await service.syncUser(user)

    expect(upsert.mock.calls[0][0].update.stateSegments).toEqual({
      deleteMany: {},
      create: segments,
    })
  })

  it('retries once when a concurrent save of the same day wins the race', async () => {
    const raced = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: 'test',
    })
    upsert.mockRejectedValueOnce(raced).mockResolvedValueOnce({ id: 'row-1' })

    await expect(service.syncPet(user, 'pet-1')).resolves.toEqual({ id: 'row-1' })
    expect(upsert).toHaveBeenCalledTimes(2)
  })

  it('does not retry other database errors', async () => {
    upsert.mockRejectedValue(new Error('connection lost'))

    await expect(service.syncPet(user, 'pet-1')).rejects.toThrow('connection lost')
    expect(upsert).toHaveBeenCalledTimes(1)
  })

  it('skips pets without a tracker', async () => {
    tractive.getPet.mockResolvedValue({ deviceId: null })
    await service.syncUser(user)
    expect(tractive.getHealthOverview).not.toHaveBeenCalled()
    expect(upsert).not.toHaveBeenCalled()
  })

  it('carries on with the next pet when one fails', async () => {
    tractive.getPetIds.mockResolvedValue(['pet-1', 'pet-2'])
    tractive.getHealthOverview.mockRejectedValueOnce(new Error('boom'))

    await service.syncUser(user)

    expect(upsert).toHaveBeenCalledTimes(1)
    expect(upsert.mock.calls[0][0].create.petId).toBe('pet-2')
  })

  it('carries on with the next user when one fails', async () => {
    const other = { id: 'user-2', timezone: 'UTC' } as User
    users.findAllWithTractiveAccount.mockResolvedValue([user, other])
    tractive.getPetIds.mockRejectedValueOnce(new Error('Tractive login blocked'))

    await service.syncAll()

    expect(tractive.getPetIds).toHaveBeenCalledWith(other)
    expect(upsert).toHaveBeenCalledTimes(1)
  })
})

describe('tractiveDay', () => {
  const withTimeline = (activityDataSyncedAt: string, elapsedSeconds: number) => ({
    ...overview,
    activityDataSyncedAt,
    stateTimeline: {
      segments: [{ startOffsetSeconds: 0, durationSeconds: elapsedSeconds, state: 'REST' }],
    },
  })

  it('labels the day Tractive started, worked out from its timeline', () => {
    const health = withTimeline('2026-12-09T11:14:22Z', 38_280)
    expect(tractiveDay(health, 'Europe/Dublin', dayjs('2026-12-09T11:17:00Z'))).toBe('2026-12-09')
  })

  it('keeps Tractive’s day when the user’s timezone is hours ahead of it', () => {
    const newYorkDayAt2250 = withTimeline('2026-12-09T03:50:00Z', 22 * 3600 + 50 * 60)
    expect(tractiveDay(newYorkDayAt2250, 'UTC', dayjs('2026-12-09T03:55:00Z'))).toBe('2026-12-08')
  })

  it('falls back to today in the user’s timezone before anything has synced', () => {
    const empty = { ...overview, stateTimeline: { segments: [] } }
    expect(tractiveDay(empty, 'Europe/Dublin', dayjs('2026-12-09T00:05:00Z'))).toBe('2026-12-09')
  })
})
