import type {
  TractiveApiClient,
  TractivePet,
} from '../../src/api-clients/tractive/tractive-api-client.service.js'
import type { User } from '../../src/generated/prisma/client.js'
import { PetsService } from '../../src/pets/pets.service.js'

const user = { id: 'user-1' } as User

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
  let service: PetsService

  beforeEach(() => {
    tractive = { getPetIds: vi.fn(), getPet: vi.fn(), getHealthOverview: vi.fn() }
    service = new PetsService(tractive as unknown as TractiveApiClient)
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
})
