import { Controller, Get, Param } from '@nestjs/common'
import {
  ApiBadGatewayResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { CurrentUser } from '../auth/current-user.decorator.js'
import type { User } from '../generated/prisma/client.js'
import { WeatherDto } from './dto/weather.dto.js'
import { WeatherService } from './weather.service.js'

@ApiTags('weather')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid Firebase ID token' })
@ApiConflictResponse({ description: 'No Tractive account connected' })
@ApiServiceUnavailableResponse({
  description: 'Tractive login rejected or paused, or weather not configured',
})
@ApiBadGatewayResponse({ description: 'Tractive or OpenWeatherMap request failed' })
@Controller('trackers')
export class WeatherController {
  constructor(private readonly weather: WeatherService) {}

  @Get(':id/weather')
  @ApiOkResponse({
    type: WeatherDto,
    description: 'Current weather at the tracker’s last position',
  })
  @ApiNotFoundResponse({ description: 'Tracker not found' })
  getAtTracker(@CurrentUser() user: User, @Param('id') id: string): Promise<WeatherDto> {
    return this.weather.getAtTracker(user, id)
  }
}
