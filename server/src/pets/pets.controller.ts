import {
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common'
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiProduces,
  ApiQuery,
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
  @ApiQuery({
    name: 'id',
    required: false,
    description: 'Return only this pet',
    example: '000000000000000000000004',
  })
  @ApiOkResponse({
    type: PetDto,
    isArray: true,
    description: 'Every pet on the account, or only the one with the given ID',
  })
  @ApiNotFoundResponse({ description: 'Pet not found' })
  async list(@CurrentUser() user: User, @Query('id') id?: string): Promise<PetDto[]> {
    return id ? [await this.pets.get(user, id)] : this.pets.list(user)
  }

  @Get(':id/image')
  @Header('Cache-Control', 'private, max-age=600')
  @ApiProduces('image/jpeg')
  @ApiOkResponse({
    description: 'The pet’s profile picture',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiNotFoundResponse({ description: 'Pet not found, or it has no picture' })
  async getImage(@CurrentUser() user: User, @Param('id') id: string): Promise<StreamableFile> {
    const { data, contentType } = await this.pets.getImage(user, id)
    return new StreamableFile(data, { type: contentType })
  }

  @Get(':id/health')
  @ApiOkResponse({ type: HealthOverviewDto })
  @ApiNotFoundResponse({ description: 'Pet not found' })
  getHealth(@CurrentUser() user: User, @Param('id') id: string): Promise<HealthOverviewDto> {
    return this.pets.getHealth(user, id)
  }

  @Post(':id/health/sync')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Today’s health data was fetched from Tractive and saved' })
  @ApiNotFoundResponse({ description: 'Pet not found' })
  syncHealth(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    return this.pets.syncHealth(user, id)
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
