import { Injectable, Logger } from '@nestjs/common'
import dayjs from 'dayjs'
import type { HardwareDto } from '../api-clients/tractive/dto/hardware.dto.js'
import type { LocationDto } from '../api-clients/tractive/dto/location.dto.js'
import type { PositionDto } from '../api-clients/tractive/dto/position.dto.js'
import type { TrackerDto } from '../api-clients/tractive/dto/tracker.dto.js'
import { parseIsoTimestamp } from '../api-clients/tractive/iso-time.js'
import {
  TractiveApiClient,
  type TrackerControl,
} from '../api-clients/tractive/tractive-api-client.service.js'
import type { TrackerPosition, User } from '../generated/prisma/client.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { TrackerPositionSyncService } from './tracker-position-sync.service.js'

const SEGMENT_GAP_MINUTES = 15

@Injectable()
export class TrackersService {
  private readonly logger = new Logger(TrackersService.name)

  constructor(
    private readonly tractive: TractiveApiClient,
    private readonly prisma: PrismaService,
    private readonly positionSync: TrackerPositionSyncService,
  ) {}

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

  setControl(user: User, id: string, control: TrackerControl, on: boolean): Promise<void> {
    return this.tractive.setControl(user, id, control, on)
  }

  async syncLocation(user: User, id: string): Promise<void> {
    await this.tractive.getTracker(user, id)
    await this.positionSync.syncTracker(user, id)
  }

  async getPositionHistory(
    user: User,
    id: string,
    from: string,
    to: string,
  ): Promise<PositionDto[][]> {
    await this.tractive.getTracker(user, id)
    const rows = await this.prisma.trackerPosition.findMany({
      where: {
        trackerId: id,
        time: { gte: parseIsoTimestamp(from)?.toDate(), lte: parseIsoTimestamp(to)?.toDate() },
      },
      orderBy: { time: 'asc' },
    })
    if (rows.length) return splitIntoSegments(rows.map(toPositionDto))

    const segments = await this.tractive.getPositionHistory(user, id, from, to)
    await this.positionSync.save(id, segments.flat()).catch((err: unknown) => {
      this.logger.warn(`Could not save positions for tracker ${id}: ${String(err)}`)
    })
    return segments
  }
}

function toPositionDto(row: TrackerPosition): PositionDto {
  return {
    time: dayjs(row.time).toISOString(),
    latlong: [row.latitude, row.longitude],
    alt: row.altitudeM,
    speed: row.speed,
    course: row.courseDeg,
    posUncertainty: row.positionUncertaintyM,
    sensorUsed: row.sensorUsed,
  }
}

function splitIntoSegments(positions: PositionDto[]): PositionDto[][] {
  const segments: PositionDto[][] = []
  let previous: PositionDto | undefined
  for (const position of positions) {
    const gap = previous ? dayjs(position.time).diff(previous.time, 'minute', true) : Infinity
    if (gap > SEGMENT_GAP_MINUTES) segments.push([])
    segments.at(-1)!.push(position)
    previous = position
  }
  return segments
}
