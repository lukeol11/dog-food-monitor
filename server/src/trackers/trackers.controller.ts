import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseEnumPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common'
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiExtraModels,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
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
import { TrackerControl } from '../api-clients/tractive/tractive-api-client.service.js'
import { CurrentUser } from '../auth/current-user.decorator.js'
import type { User } from '../generated/prisma/client.js'
import { LocationHistoryQueryDto } from './dto/location-history-query.dto.js'
import { ToggleDto } from './dto/toggle.dto.js'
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

  @Put(':id/:control')
  @HttpCode(204)
  @ApiParam({ name: 'control', enum: Object.values(TrackerControl) })
  @ApiNoContentResponse({ description: 'Tractive accepted the command' })
  @ApiBadRequestResponse({
    description:
      'Unknown control, "on" is not a boolean, or the tracker does not have that control',
  })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  setControl(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Param('control', new ParseEnumPipe(TrackerControl)) control: TrackerControl,
    @Body() { on }: ToggleDto,
  ): Promise<void> {
    return this.trackers.setControl(user, id, control, on)
  }

  @Get(':id/location')
  @ApiOkResponse({ type: LocationDto })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  getLocation(@CurrentUser() user: User, @Param('id') id: string): Promise<LocationDto> {
    return this.trackers.getLocation(user, id)
  }

  @Post(':id/location/sync')
  @HttpCode(204)
  @ApiNoContentResponse({
    description: 'Positions since the last saved one were fetched and saved',
  })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  syncLocation(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    return this.trackers.syncLocation(user, id)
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
