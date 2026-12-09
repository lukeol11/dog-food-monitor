import { Controller, Get, Param, Query } from '@nestjs/common'
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { HealthOverviewDto } from '../api-clients/tractive/dto/health-overview.dto.js'
import { CurrentUser } from '../auth/current-user.decorator.js'
import type { User } from '../generated/prisma/client.js'
import { HealthHistoryQueryDto } from './dto/health-history-query.dto.js'
import { PetHealthDto } from './dto/pet-health.dto.js'
import { PetDto } from './dto/pet.dto.js'
import { PetsService } from './pets.service.js'

@ApiTags('pets')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid Firebase ID token' })
@ApiConflictResponse({ description: 'No Tractive account connected' })
@ApiServiceUnavailableResponse({ description: 'Tractive login rejected or paused' })
@ApiBadGatewayResponse({ description: 'Tractive request failed' })
@Controller('pets')
export class PetsController {
  constructor(private readonly pets: PetsService) {}

  @Get()
  @ApiOkResponse({ type: PetDto, isArray: true })
  list(@CurrentUser() user: User): Promise<PetDto[]> {
    return this.pets.list(user)
  }

  @Get(':id')
  @ApiOkResponse({ type: PetDto })
  @ApiNotFoundResponse({ description: 'Pet not found' })
  get(@CurrentUser() user: User, @Param('id') id: string): Promise<PetDto> {
    return this.pets.get(user, id)
  }

  @Get(':id/health')
  @ApiOkResponse({ type: HealthOverviewDto })
  @ApiNotFoundResponse({ description: 'Pet not found' })
  getHealth(@CurrentUser() user: User, @Param('id') id: string): Promise<HealthOverviewDto> {
    return this.pets.getHealth(user, id)
  }

  @Get(':id/health/history')
  @ApiOkResponse({
    type: PetHealthDto,
    isArray: true,
    description: 'Saved daily health data, oldest first. Days with no saved data are left out',
  })
  @ApiBadRequestResponse({ description: 'Invalid dates, or the range is reversed or too long' })
  @ApiNotFoundResponse({ description: 'Pet not found' })
  getHealthHistory(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Query() query: HealthHistoryQueryDto,
  ): Promise<PetHealthDto[]> {
    return this.pets.getHealthHistory(user, id, query)
  }
}
