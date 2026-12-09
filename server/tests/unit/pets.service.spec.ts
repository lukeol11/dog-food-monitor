import { createCache } from 'cache-manager'
import type {
  TractiveApiClient,
  TractivePet,
} from '../../src/api-clients/tractive/tractive-api-client.service.js'
import type { User } from '../../src/generated/prisma/client.js'
import type { PetHealthSyncService } from '../../src/pets/pet-health-sync.service.js'
import type { PetHealthWithSegments } from '../../src/pets/pet-health.query.js'
import type { PrismaService } from '../../src/prisma/prisma.service.js'
import { PetsService } from '../../src/pets/pets.service.js'

const user = { id: 'user-1', timezone: 'Europe/Dublin' } as User

const rawPet: TractivePet & { homeLocation: number[]; details: { chipId: string } } = {
  deviceId: 'ABCDEFGH',
  homeLocation: [53.3, -6.2],
  details: {
    name: 'Rex',
    petType: 'DOG',
    gender: 'F',
    birthday: '2020-01-01T00:00:00.000Z',
    weight: 12000,
    neutered: true,
    chipId: '000000000000000',
    activitySettings: { dailyActiveMinutesGoal: 60 },
  },
}

describe('PetsService', () => {
  let tractive: Record<'getPetIds' | 'getPet' | 'getHealthOverview', ReturnType<typeof vi.fn>>
  let findMany: ReturnType<typeof vi.fn>
  let syncPet: ReturnType<typeof vi.fn>
  let service: PetsService

  beforeEach(() => {
    tractive = { getPetIds: vi.fn(), getPet: vi.fn(), getHealthOverview: vi.fn() }
    findMany = vi.fn().mockResolvedValue([])
    syncPet = vi.fn().mockResolvedValue(null)
    service = new PetsService(
      tractive as unknown as TractiveApiClient,
      { petHealth: { findMany } } as unknown as PrismaService,
      { syncPet } as unknown as PetHealthSyncService,
      createCache(),
    )
  })

  it('asks Tractive for the signed-in user’s pet', async () => {
    tractive.getPet.mockResolvedValue(rawPet)
    await service.get(user, 'pet-1')
    expect(tractive.getPet).toHaveBeenCalledWith(user, 'pet-1')
  })

  it('maps the pet profile and drops home location and chip ID', async () => {
    tractive.getPet.mockResolvedValue(rawPet)

    const pet = await service.get(user, 'pet-1')

    expect(pet).toEqual({
      id: 'pet-1',
      trackerId: 'ABCDEFGH',
      name: 'Rex',
      petType: 'DOG',
      gender: 'F',
      birthday: '2020-01-01T00:00:00.000Z',
      weightGrams: 12000,
      neutered: true,
      dailyActiveMinutesGoal: 60,
    })
    expect(JSON.stringify(pet)).not.toMatch(/53\.3|000000000000000/)
  })

  it('lists every pet on the account', async () => {
    tractive.getPetIds.mockResolvedValue(['pet-1', 'pet-2'])
    tractive.getPet.mockResolvedValue(rawPet)

    const pets = await service.list(user)

    expect(pets.map((p) => p.id)).toEqual(['pet-1', 'pet-2'])
  })

  describe('getHealthHistory', () => {
    const row: PetHealthWithSegments = {
      id: 'row-1',
      petId: 'pet-1',
      trackerId: 'ABCDEFGH',
      date: new Date('2026-12-08T00:00:00Z'),
      activityDataSyncedAt: new Date('2026-12-08T23:40:00Z'),
      activeMinutes: 146,
      activeMinutesGoal: 60,
      hourlyActiveMinutes: Array(24).fill(1),
      hourlyVeryActiveMinutes: Array(24).fill(0),
      daySleepMinutes: 120,
      nightSleepMinutes: 540,
      calmMinutes: 180,
      barkStatus: 'NORMAL',
      restingHeartRateStatus: 'NORMAL',
      restingRespiratoryRateStatus: 'NORMAL',
      scratchStatus: 'INFREQUENT',
      stateSegments: [
        {
          id: 'segment-1',
          petHealthId: 'row-1',
          startOffsetSeconds: 0,
          durationSeconds: 3600,
          state: 'SLEEP',
        },
      ],
      createdAt: new Date('2026-12-08T00:55:00Z'),
      updatedAt: new Date('2026-12-08T23:55:00Z'),
    }

    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-12-09T10:00:00Z'))
      tractive.getPet.mockResolvedValue(rawPet)
    })

    afterEach(() => vi.useRealTimers())

    it('defaults to the last 7 days in the user’s timezone', async () => {
      await service.getHealthHistory(user, 'pet-1', {})

      expect(findMany).toHaveBeenCalledWith({
        include: { stateSegments: { orderBy: { startOffsetSeconds: 'asc' } } },
        where: {
          petId: 'pet-1',
          date: { gte: new Date('2026-12-03T00:00:00Z'), lte: new Date('2026-12-09T00:00:00Z') },
        },
        orderBy: { date: 'asc' },
      })
    })

    it('maps saved rows to plain dates and drops internal IDs', async () => {
      findMany.mockResolvedValue([row])

      const [day] = await service.getHealthHistory(user, 'pet-1', {})

      expect(day).toMatchObject({
        date: '2026-12-08',
        trackerId: 'ABCDEFGH',
        activeMinutes: 146,
        activityDataSyncedAt: '2026-12-08T23:40:00.000Z',
        updatedAt: '2026-12-08T23:55:00.000Z',
        stateTimeline: [{ startOffsetSeconds: 0, durationSeconds: 3600, state: 'SLEEP' }],
      })
      expect(day).not.toHaveProperty('id')
      expect(day).not.toHaveProperty('petId')
    })

    it('fetches and saves today from Tractive when it has not been saved yet', async () => {
      findMany.mockResolvedValue([row])
      syncPet.mockResolvedValue({ ...row, id: 'row-2', date: new Date('2026-12-09T00:00:00Z') })

      const days = await service.getHealthHistory(user, 'pet-1', {})

      expect(syncPet).toHaveBeenCalledWith(user, 'pet-1')
      expect(days.map((day) => day.date)).toEqual(['2026-12-08', '2026-12-09'])
    })

    it('replaces the saved row when Tractive is still on an earlier day', async () => {
      findMany.mockResolvedValue([row])
      syncPet.mockResolvedValue({ ...row, activeMinutes: 200 })

      const days = await service.getHealthHistory(user, 'pet-1', {})

      expect(days).toHaveLength(1)
      expect(days[0]).toMatchObject({ date: '2026-12-08', activeMinutes: 200 })
    })

    it('does not fetch when today is already saved', async () => {
      findMany.mockResolvedValue([{ ...row, date: new Date('2026-12-09T00:00:00Z') }])
      await service.getHealthHistory(user, 'pet-1', {})
      expect(syncPet).not.toHaveBeenCalled()
    })

    it('does not fetch when the range ends before today', async () => {
      await service.getHealthHistory(user, 'pet-1', { from: '2026-12-01', to: '2026-12-08' })
      expect(syncPet).not.toHaveBeenCalled()
    })

    it('waits before retrying today after a failed fetch', async () => {
      syncPet.mockRejectedValue(new Error('Tractive request failed'))

      await service.getHealthHistory(user, 'pet-1', {})
      await service.getHealthHistory(user, 'pet-1', {})
      expect(syncPet).toHaveBeenCalledTimes(1)

      vi.advanceTimersByTime(5 * 60_000 + 1)
      await service.getHealthHistory(user, 'pet-1', {})
      expect(syncPet).toHaveBeenCalledTimes(2)
    })

    it('returns the saved days when fetching today fails', async () => {
      findMany.mockResolvedValue([row])
      syncPet.mockRejectedValue(new Error('Tractive request failed'))

      const days = await service.getHealthHistory(user, 'pet-1', {})

      expect(days.map((day) => day.date)).toEqual(['2026-12-08'])
    })

    it('checks the pet is on the user’s account before reading', async () => {
      tractive.getPet.mockRejectedValue(new Error('Pet nope not found'))
      await expect(service.getHealthHistory(user, 'nope', {})).rejects.toThrow('not found')
      expect(findMany).not.toHaveBeenCalled()
    })

    it('rejects a reversed range', async () => {
      await expect(
        service.getHealthHistory(user, 'pet-1', { from: '2026-12-09', to: '2026-12-01' }),
      ).rejects.toThrow('"from" must not be after "to"')
    })

    it('rejects a range longer than a year', async () => {
      await expect(
        service.getHealthHistory(user, 'pet-1', { from: '2025-01-01', to: '2026-12-09' }),
      ).rejects.toThrow('At most 366 days')
    })
  })
})
