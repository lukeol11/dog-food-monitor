import dayjs from 'dayjs'
import type { PositionDto } from '../../src/api-clients/tractive/dto/position.dto.js'
import type { TractiveApiClient } from '../../src/api-clients/tractive/tractive-api-client.service.js'
import type { User } from '../../src/generated/prisma/client.js'
import type { PrismaService } from '../../src/prisma/prisma.service.js'
import { TrackerPositionSyncService } from '../../src/trackers/tracker-position-sync.service.js'
import type { UsersService } from '../../src/users/users.service.js'

const user = { id: 'user-1', timezone: 'UTC' } as User
const now = dayjs('2026-12-09T12:00:00Z')

const position = (time: string): PositionDto => ({
  time,
  latlong: [53.349805, -6.26031],
  alt: 60,
  speed: null,
  course: null,
  posUncertainty: 30,
  sensorUsed: 'KNOWN_WIFI',
})

describe('TrackerPositionSyncService', () => {
  let tractive: Record<'getTrackerIds' | 'getPositionHistory', ReturnType<typeof vi.fn>>
  let users: { findAllWithTractiveAccount: ReturnType<typeof vi.fn> }
  let findFirst: ReturnType<typeof vi.fn>
  let createMany: ReturnType<typeof vi.fn>
  let service: TrackerPositionSyncService

  beforeEach(() => {
    tractive = {
      getTrackerIds: vi.fn().mockResolvedValue(['ABCDEFGH']),
      getPositionHistory: vi.fn().mockResolvedValue([]),
    }
    users = { findAllWithTractiveAccount: vi.fn().mockResolvedValue([user]) }
    findFirst = vi.fn().mockResolvedValue(null)
    createMany = vi.fn(({ data }: { data: unknown[] }) => Promise.resolve({ count: data.length }))
    service = new TrackerPositionSyncService(
      users as unknown as UsersService,
      tractive as unknown as TractiveApiClient,
      { trackerPosition: { findFirst, createMany } } as unknown as PrismaService,
    )
  })

  it('fetches the past 24 hours when nothing has been saved', async () => {
    await service.syncTracker(user, 'ABCDEFGH', now)

    expect(tractive.getPositionHistory).toHaveBeenCalledWith(
      user,
      'ABCDEFGH',
      '2026-12-08T12:00:00.000Z',
      '2026-12-09T12:00:00.000Z',
    )
  })

  it('fetches the past 24 hours when the latest saved position is older than that', async () => {
    findFirst.mockResolvedValue({ time: new Date('2026-12-01T00:00:00Z') })

    await service.syncTracker(user, 'ABCDEFGH', now)

    expect(tractive.getPositionHistory.mock.calls[0][2]).toBe('2026-12-08T12:00:00.000Z')
  })

  it('fetches from just after the latest saved position', async () => {
    findFirst.mockResolvedValue({ time: new Date('2026-12-09T11:31:00Z') })

    await service.syncTracker(user, 'ABCDEFGH', now)

    expect(tractive.getPositionHistory.mock.calls[0][2]).toBe('2026-12-09T11:31:01.000Z')
  })

  it('saves every position across segments, skipping ones already saved', async () => {
    tractive.getPositionHistory.mockResolvedValue([
      [position('2026-12-09T11:00:00.000Z'), position('2026-12-09T11:05:00.000Z')],
      [position('2026-12-09T11:40:00.000Z')],
    ])

    const count = await service.syncTracker(user, 'ABCDEFGH', now)

    expect(count).toBe(3)
    expect(createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        {
          trackerId: 'ABCDEFGH',
          time: new Date('2026-12-09T11:00:00.000Z'),
          latitude: 53.349805,
          longitude: -6.26031,
          altitudeM: 60,
          speed: null,
          courseDeg: null,
          positionUncertaintyM: 30,
          sensorUsed: 'KNOWN_WIFI',
        },
      ]),
      skipDuplicates: true,
    })
  })

  it('does not write when Tractive returns no positions', async () => {
    await service.syncTracker(user, 'ABCDEFGH', now)
    expect(createMany).not.toHaveBeenCalled()
  })

  it('skips the request when the latest saved position is now', async () => {
    findFirst.mockResolvedValue({ time: now.toDate() })
    await service.syncTracker(user, 'ABCDEFGH', now)
    expect(tractive.getPositionHistory).not.toHaveBeenCalled()
  })

  it('carries on with the next tracker and user when one fails', async () => {
    const other = { id: 'user-2', timezone: 'UTC' } as User
    users.findAllWithTractiveAccount.mockResolvedValue([user, other])
    tractive.getTrackerIds.mockRejectedValueOnce(new Error('Tractive login blocked'))
    tractive.getPositionHistory.mockResolvedValue([[position('2026-12-09T11:00:00.000Z')]])

    await service.syncAll()

    expect(tractive.getTrackerIds).toHaveBeenCalledWith(other)
    expect(createMany).toHaveBeenCalledTimes(1)
  })
})
