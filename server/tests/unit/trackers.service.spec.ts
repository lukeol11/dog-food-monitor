import type { PositionDto } from '../../src/api-clients/tractive/dto/position.dto.js'
import type { TractiveApiClient } from '../../src/api-clients/tractive/tractive-api-client.service.js'
import type { TrackerPosition, User } from '../../src/generated/prisma/client.js'
import type { PrismaService } from '../../src/prisma/prisma.service.js'
import type { TrackerPositionSyncService } from '../../src/trackers/tracker-position-sync.service.js'
import { TrackersService } from '../../src/trackers/trackers.service.js'

const user = { id: 'user-1', timezone: 'UTC' } as User
const from = '2026-12-08T12:00:00Z'
const to = '2026-12-09T12:00:00Z'

const row = (time: string): TrackerPosition => ({
  id: time,
  trackerId: 'ABCDEFGH',
  time: new Date(time),
  latitude: 53.349805,
  longitude: -6.26031,
  altitudeM: 60,
  speed: null,
  courseDeg: null,
  positionUncertaintyM: 30,
  sensorUsed: 'GPS',
  createdAt: new Date(time),
})

const position = (time: string): PositionDto => ({
  time,
  latlong: [53.349805, -6.26031],
  alt: 60,
  speed: null,
  course: null,
  posUncertainty: 30,
  sensorUsed: 'GPS',
})

describe('TrackersService.getPositionHistory', () => {
  let tractive: Record<'getTracker' | 'getPositionHistory', ReturnType<typeof vi.fn>>
  let findMany: ReturnType<typeof vi.fn>
  let save: ReturnType<typeof vi.fn>
  let service: TrackersService

  beforeEach(() => {
    tractive = {
      getTracker: vi.fn().mockResolvedValue({ hwId: 'ABCDEFGH' }),
      getPositionHistory: vi.fn().mockResolvedValue([]),
    }
    findMany = vi.fn().mockResolvedValue([])
    save = vi.fn().mockResolvedValue(0)
    service = new TrackersService(
      tractive as unknown as TractiveApiClient,
      { trackerPosition: { findMany } } as unknown as PrismaService,
      { save } as unknown as TrackerPositionSyncService,
    )
  })

  it('reads saved positions for the range', async () => {
    await service.getPositionHistory(user, 'ABCDEFGH', from, to)

    expect(findMany).toHaveBeenCalledWith({
      where: {
        trackerId: 'ABCDEFGH',
        time: { gte: new Date('2026-12-08T12:00:00Z'), lte: new Date('2026-12-09T12:00:00Z') },
      },
      orderBy: { time: 'asc' },
    })
  })

  it('serves saved positions without asking Tractive, split at gaps over 15 minutes', async () => {
    findMany.mockResolvedValue([
      row('2026-12-09T08:00:00.000Z'),
      row('2026-12-09T08:10:00.000Z'),
      row('2026-12-09T09:00:00.000Z'),
    ])

    const segments = await service.getPositionHistory(user, 'ABCDEFGH', from, to)

    expect(segments.map((segment) => segment.map((p) => p.time))).toEqual([
      ['2026-12-09T08:00:00.000Z', '2026-12-09T08:10:00.000Z'],
      ['2026-12-09T09:00:00.000Z'],
    ])
    expect(segments[0]![0]).toEqual(position('2026-12-09T08:00:00.000Z'))
    expect(tractive.getPositionHistory).not.toHaveBeenCalled()
  })

  it('asks Tractive and saves the result when nothing is saved for the range', async () => {
    const fromTractive = [[position('2026-12-09T08:00:00.000Z')]]
    tractive.getPositionHistory.mockResolvedValue(fromTractive)

    const segments = await service.getPositionHistory(user, 'ABCDEFGH', from, to)

    expect(tractive.getPositionHistory).toHaveBeenCalledWith(user, 'ABCDEFGH', from, to)
    expect(save).toHaveBeenCalledWith('ABCDEFGH', fromTractive.flat())
    expect(segments).toBe(fromTractive)
  })

  it('still returns Tractive’s positions when saving them fails', async () => {
    const fromTractive = [[position('2026-12-09T08:00:00.000Z')]]
    tractive.getPositionHistory.mockResolvedValue(fromTractive)
    save.mockRejectedValue(new Error('db down'))

    await expect(service.getPositionHistory(user, 'ABCDEFGH', from, to)).resolves.toBe(fromTractive)
  })

  it('checks the tracker is on the user’s account before reading', async () => {
    tractive.getTracker.mockRejectedValue(new Error('Tracker nope not found'))

    await expect(service.getPositionHistory(user, 'nope', from, to)).rejects.toThrow('not found')
    expect(findMany).not.toHaveBeenCalled()
  })
})
