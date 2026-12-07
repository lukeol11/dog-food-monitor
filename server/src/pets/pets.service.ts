import { Injectable } from '@nestjs/common'
import type { HealthOverviewDto } from '../api-clients/tractive/dto/health-overview.dto.js'
import {
  TractiveApiClient,
  type TractivePet,
} from '../api-clients/tractive/tractive-api-client.service.js'
import type { User } from '../generated/prisma/client.js'
import { PetDto } from './dto/pet.dto.js'

@Injectable()
export class PetsService {
  constructor(private readonly tractive: TractiveApiClient) {}

  async list(user: User): Promise<PetDto[]> {
    const ids = await this.tractive.getPetIds(user)
    return Promise.all(ids.map((id) => this.get(user, id)))
  }

  async get(user: User, id: string): Promise<PetDto> {
    return toPetDto(id, await this.tractive.getPet(user, id))
  }

  getHealth(user: User, id: string): Promise<HealthOverviewDto> {
    return this.tractive.getHealthOverview(user, id)
  }
}

function toPetDto(id: string, pet: TractivePet): PetDto {
  const { details } = pet
  return {
    id,
    trackerId: pet.deviceId,
    name: details.name,
    petType: details.petType,
    gender: details.gender,
    birthday: details.birthday ?? null,
    weightGrams: details.weight ?? null,
    neutered: details.neutered ?? null,
    dailyActiveMinutesGoal: details.activitySettings?.dailyActiveMinutesGoal ?? null,
  }
}
