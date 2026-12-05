import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import {
  TractiveApiError,
  TractiveLoginBackoffError,
  TractiveLoginBlockedError,
  type TractiveApiClient,
  type TractivePet,
} from '../../src/tractive/tractive-api.client.js'
import { TractiveService } from '../../src/tractive/tractive.service.js'

const fakeApi = () => ({
  getTrackerIds: vi.fn(),
  getTracker: vi.fn(),
  getLocation: vi.fn(),
  getHardware: vi.fn(),
  getPositionHistory: vi.fn().mockResolvedValue([]),
  getPetIds: vi.fn(),
  getPet: vi.fn(),
  getHealthOverview: vi.fn(),
})

describe('TractiveService', () => {
  let api: ReturnType<typeof fakeApi>
  let service: TractiveService

  beforeEach(() => {
    api = fakeApi()
    service = new TractiveService(api as unknown as TractiveApiClient)
  })

  it('passes position history requests to the client', async () => {
    await service.getPositionHistory('ABCDEFGH', '2026-12-05', '2026-12-06')
    expect(api.getPositionHistory).toHaveBeenCalledWith('ABCDEFGH', '2026-12-05', '2026-12-06')
  })

  it('lets validation errors from the client through as 400', async () => {
    api.getPositionHistory.mockImplementation(() => {
      throw new BadRequestException('"from" must be before "to"')
    })
    await expect(
      service.getPositionHistory('ABCDEFGH', '2026-12-06', '2026-12-05'),
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  describe('error mapping', () => {
    it.each([
      ['a rejected login', new TractiveLoginBlockedError(403, 4002, 'Tractive rejected the login')],
      [
        'paused logins',
        new TractiveLoginBackoffError(0, undefined, 'Tractive login is paused', new Date()),
      ],
    ])('turns %s into 503, even with a 403 status', async (_, error) => {
      api.getTracker.mockRejectedValue(error)
      const result = await service.getTracker('ABCDEFGH').catch((e: unknown) => e)
      expect(result).toBeInstanceOf(ServiceUnavailableException)
      expect((result as Error).message).toBe(error.message)
    })

    it('turns Tractive "access denied" into 404', async () => {
      api.getTracker.mockRejectedValue(new TractiveApiError(403, 8006, 'Access denied'))
      await expect(service.getTracker('ZZZZZZZZ')).rejects.toThrow(
        new NotFoundException('Tracker ZZZZZZZZ not found'),
      )
    })

    it('turns an unknown pet on the health API (403, no code) into 404', async () => {
      api.getHealthOverview.mockRejectedValue(new TractiveApiError(403, undefined, 'Forbidden'))
      await expect(service.getHealthOverview('nope')).rejects.toBeInstanceOf(NotFoundException)
    })

    it('turns a rejected token into 502, not 404', async () => {
      api.getTracker.mockRejectedValue(new TractiveApiError(403, 8002, 'token invalid'))
      await expect(service.getTracker('ABCDEFGH')).rejects.toBeInstanceOf(BadGatewayException)
    })

    it('turns other Tractive failures into 502', async () => {
      api.getTrackerIds.mockRejectedValue(
        new TractiveApiError(0, undefined, 'Could not reach Tractive'),
      )
      const error = await service.getTrackers().catch((e: unknown) => e)
      expect(error).toBeInstanceOf(BadGatewayException)
      expect((error as Error).message).toBe('Could not reach Tractive')
    })

    it('lets unexpected errors through unchanged', async () => {
      const bug = new TypeError('bug')
      api.getTracker.mockRejectedValue(bug)
      await expect(service.getTracker('ABCDEFGH')).rejects.toBe(bug)
    })
  })

  it('returns battery level from the hardware report', async () => {
    api.getHardware.mockResolvedValue({ batteryLevel: 87 })
    expect(await service.getBattery('ABCDEFGH')).toEqual({ batteryLevel: 87 })
  })

  describe('pets', () => {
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

    it('maps the pet profile and drops home location and chip ID', async () => {
      api.getPet.mockResolvedValue(rawPet)

      const pet = await service.getPet('pet-1')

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
      api.getPetIds.mockResolvedValue(['pet-1', 'pet-2'])
      api.getPet.mockResolvedValue(rawPet)

      const pets = await service.getPets()

      expect(pets.map((p) => p.id)).toEqual(['pet-1', 'pet-2'])
    })
  })
})
