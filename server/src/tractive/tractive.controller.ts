import { Controller, Get, Param, Query } from '@nestjs/common'
import {
  ApiBadGatewayResponse,
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiExtraModels,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiQuery,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger'
import { BatteryDto } from './dto/battery.dto.js'
import { HardwareDto } from './dto/hardware.dto.js'
import { HealthOverviewDto } from './dto/health-overview.dto.js'
import { LocationDto } from './dto/location.dto.js'
import { PetDto } from './dto/pet.dto.js'
import { PositionDto } from './dto/position.dto.js'
import { TrackerDto } from './dto/tracker.dto.js'
import { TractiveService } from './tractive.service.js'

@ApiTags('tractive')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid Firebase ID token' })
@ApiBadGatewayResponse({ description: 'Tractive request failed' })
@ApiServiceUnavailableResponse({
  description:
    'Tractive login rejected (blocked until restart) or paused after a temporary failure',
})
@Controller('tractive')
export class TractiveController {
  constructor(private readonly tractive: TractiveService) {}

  @Get('trackers')
  @ApiOkResponse({ type: 'string', isArray: true, example: ['ABCDEFGH'] })
  getTrackers(): Promise<string[]> {
    return this.tractive.getTrackers()
  }

  @Get('trackers/:id')
  @ApiOkResponse({ type: TrackerDto })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  getTracker(@Param('id') id: string): Promise<TrackerDto> {
    return this.tractive.getTracker(id)
  }

  @Get('trackers/:id/location')
  @ApiOkResponse({ type: LocationDto })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  getLocation(@Param('id') id: string): Promise<LocationDto> {
    return this.tractive.getLocation(id)
  }

  @Get('trackers/:id/hardware')
  @ApiOkResponse({ type: HardwareDto })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  getHardware(@Param('id') id: string): Promise<HardwareDto> {
    return this.tractive.getHardware(id)
  }

  @Get('trackers/:id/battery')
  @ApiOkResponse({ type: BatteryDto })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  getBattery(@Param('id') id: string): Promise<BatteryDto> {
    return this.tractive.getBattery(id)
  }

  @Get('trackers/:id/history')
  @ApiExtraModels(PositionDto)
  @ApiQuery({
    name: 'from',
    description: 'ISO 8601 timestamp (UTC if no offset)',
    example: '2026-12-05T00:00:00Z',
  })
  @ApiQuery({
    name: 'to',
    description: 'ISO 8601 timestamp (UTC if no offset)',
    example: '2026-12-05T12:00:00Z',
  })
  @ApiOkResponse({
    description: 'Positions grouped into segments',
    schema: {
      type: 'array',
      items: { type: 'array', items: { $ref: getSchemaPath(PositionDto) } },
    },
  })
  @ApiBadRequestResponse({ description: 'Invalid timestamps, or "from" is not before "to"' })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  getPositionHistory(
    @Param('id') id: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ): Promise<PositionDto[][]> {
    return this.tractive.getPositionHistory(id, from, to)
  }

  @Get('pets')
  @ApiOkResponse({ type: PetDto, isArray: true })
  getPets(): Promise<PetDto[]> {
    return this.tractive.getPets()
  }

  @Get('pets/:id')
  @ApiOkResponse({ type: PetDto })
  @ApiNotFoundResponse({ description: 'Pet not found' })
  getPet(@Param('id') id: string): Promise<PetDto> {
    return this.tractive.getPet(id)
  }

  @Get('pets/:id/health')
  @ApiOkResponse({ type: HealthOverviewDto })
  @ApiNotFoundResponse({ description: 'Pet not found' })
  getHealthOverview(@Param('id') id: string): Promise<HealthOverviewDto> {
    return this.tractive.getHealthOverview(id)
  }
}
