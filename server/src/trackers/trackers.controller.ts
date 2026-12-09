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
import { LocationHistoryQueryDto } from './dto/location-history-query.dto.js'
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
  @ApiQuery({
    name: 'id',
    required: false,
    description: 'Return only this tracker',
    example: 'ABCDEFGH',
  })
  @ApiOkResponse({
    type: TrackerDto,
    isArray: true,
    description: 'Every tracker on the account, or only the one with the given ID',
  })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  async list(@CurrentUser() user: User, @Query('id') id?: string): Promise<TrackerDto[]> {
    return id ? [await this.trackers.get(user, id)] : this.trackers.list(user)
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

  @Get(':id/location/history')
  @ApiExtraModels(PositionDto)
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
    @Query() { from, to }: LocationHistoryQueryDto,
  ): Promise<PositionDto[][]> {
    return this.trackers.getPositionHistory(user, id, from, to)
  }
}
