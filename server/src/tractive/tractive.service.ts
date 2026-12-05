import {
  BadGatewayException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { BatteryDto } from './dto/battery.dto.js'
import { HardwareDto } from './dto/hardware.dto.js'
import { HealthOverviewDto } from './dto/health-overview.dto.js'
import { LocationDto } from './dto/location.dto.js'
import { PetDto } from './dto/pet.dto.js'
import { PositionDto } from './dto/position.dto.js'
import { TrackerDto } from './dto/tracker.dto.js'
import {
  TractiveApiClient,
  TractiveApiError,
  TractiveErrorCode,
  TractiveLoginBackoffError,
  TractiveLoginBlockedError,
  type TractivePet,
} from './tractive-api.client.js'

@Injectable()
export class TractiveService {
  constructor(private readonly api: TractiveApiClient) {}

  getTrackers(): Promise<string[]> {
    return this.call(() => this.api.getTrackerIds())
  }

  getTracker(trackerId: string): Promise<TrackerDto> {
    return this.call(() => this.api.getTracker(trackerId), `Tracker ${trackerId} not found`)
  }

  getLocation(trackerId: string): Promise<LocationDto> {
    return this.call(() => this.api.getLocation(trackerId), `Tracker ${trackerId} not found`)
  }

  getHardware(trackerId: string): Promise<HardwareDto> {
    return this.call(() => this.api.getHardware(trackerId), `Tracker ${trackerId} not found`)
  }

  async getBattery(trackerId: string): Promise<BatteryDto> {
    const hardware = await this.getHardware(trackerId)
    return { batteryLevel: hardware.batteryLevel }
  }

  getPositionHistory(trackerId: string, from: string, to: string): Promise<PositionDto[][]> {
    return this.call(
      () => this.api.getPositionHistory(trackerId, from, to),
      `Tracker ${trackerId} not found`,
    )
  }

  async getPets(): Promise<PetDto[]> {
    const ids = await this.call(() => this.api.getPetIds())
    return Promise.all(ids.map((id) => this.getPet(id)))
  }

  async getPet(petId: string): Promise<PetDto> {
    const pet = await this.call(() => this.api.getPet(petId), `Pet ${petId} not found`)
    return toPetDto(petId, pet)
  }

  getHealthOverview(petId: string): Promise<HealthOverviewDto> {
    return this.call(() => this.api.getHealthOverview(petId), `Pet ${petId} not found`)
  }

  private async call<T>(request: () => Promise<T>, notFoundMessage?: string): Promise<T> {
    try {
      return await request()
    } catch (err) {
      if (!(err instanceof TractiveApiError)) throw err
      if (err instanceof TractiveLoginBlockedError || err instanceof TractiveLoginBackoffError) {
        throw new ServiceUnavailableException(err.message, { cause: err })
      }
      if (notFoundMessage && err.status === 403 && err.code !== TractiveErrorCode.TOKEN_INVALID) {
        throw new NotFoundException(notFoundMessage)
      }
      throw new BadGatewayException(err.message, { cause: err })
    }
  }
}

function toPetDto(petId: string, pet: TractivePet): PetDto {
  const { details } = pet
  return {
    id: petId,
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
