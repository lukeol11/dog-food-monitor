import { Injectable } from '@nestjs/common'
import type { HardwareDto } from '../api-clients/tractive/dto/hardware.dto.js'
import type { LocationDto } from '../api-clients/tractive/dto/location.dto.js'
import type { PositionDto } from '../api-clients/tractive/dto/position.dto.js'
import type { TrackerDto } from '../api-clients/tractive/dto/tracker.dto.js'
import { TractiveApiClient } from '../api-clients/tractive/tractive-api-client.service.js'
import type { User } from '../generated/prisma/client.js'

@Injectable()
export class TrackersService {
  constructor(private readonly tractive: TractiveApiClient) {}

  async list(user: User): Promise<TrackerDto[]> {
    const ids = await this.tractive.getTrackerIds(user)
    return Promise.all(ids.map((id) => this.get(user, id)))
  }

  get(user: User, id: string): Promise<TrackerDto> {
    return this.tractive.getTracker(user, id)
  }

  getHardware(user: User, id: string): Promise<HardwareDto> {
    return this.tractive.getHardware(user, id)
  }

  getLocation(user: User, id: string): Promise<LocationDto> {
    return this.tractive.getLocation(user, id)
  }

  getPositionHistory(user: User, id: string, from: string, to: string): Promise<PositionDto[][]> {
    return this.tractive.getPositionHistory(user, id, from, to)
  }
}
