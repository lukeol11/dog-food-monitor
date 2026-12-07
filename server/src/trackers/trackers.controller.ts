import { Controller, Get, Param, Query } from '@nestjs/common'
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiExtraModels,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiQuery,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger'
import { HardwareDto } from '../api-clients/tractive/dto/hardware.dto.js'
import { LocationDto } from '../api-clients/tractive/dto/location.dto.js'
import { PositionDto } from '../api-clients/tractive/dto/position.dto.js'
import { TrackerDto } from '../api-clients/tractive/dto/tracker.dto.js'
import { CurrentUser } from '../auth/current-user.decorator.js'
import type { User } from '../generated/prisma/client.js'
import { TrackersService } from './trackers.service.js'

@ApiTags('trackers')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid Firebase ID token' })
@ApiConflictResponse({ description: 'No Tractive account connected' })
@ApiServiceUnavailableResponse({ description: 'Tractive login rejected or paused' })
@ApiBadGatewayResponse({ description: 'Tractive request failed' })
@Controller('trackers')
export class TrackersController {
  constructor(private readonly trackers: TrackersService) {}

  @Get()
  @ApiOkResponse({ type: TrackerDto, isArray: true })
  list(@CurrentUser() user: User): Promise<TrackerDto[]> {
    return this.trackers.list(user)
  }

  @Get(':id')
  @ApiOkResponse({ type: TrackerDto })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  get(@CurrentUser() user: User, @Param('id') id: string): Promise<TrackerDto> {
    return this.trackers.get(user, id)
  }

  @Get(':id/hardware')
  @ApiOkResponse({ type: HardwareDto })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  getHardware(@CurrentUser() user: User, @Param('id') id: string): Promise<HardwareDto> {
    return this.trackers.getHardware(user, id)
  }

  @Get(':id/location')
  @ApiOkResponse({ type: LocationDto })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  getLocation(@CurrentUser() user: User, @Param('id') id: string): Promise<LocationDto> {
    return this.trackers.getLocation(user, id)
  }

  @Get(':id/history')
  @ApiExtraModels(PositionDto)
  @ApiQuery({
    name: 'from',
    description: 'ISO 8601 timestamp (UTC if no offset)',
  })
  @ApiQuery({
    name: 'to',
    description: 'ISO 8601 timestamp (UTC if no offset)',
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
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ): Promise<PositionDto[][]> {
    return this.trackers.getPositionHistory(user, id, from, to)
  }
}
