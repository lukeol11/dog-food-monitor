import { Module } from '@nestjs/common'
import { ApiClientsModule } from '../api-clients/api-clients.module.js'
import { WeatherController } from './weather.controller.js'
import { WeatherService } from './weather.service.js'

@Module({
  imports: [ApiClientsModule],
  controllers: [WeatherController],
  providers: [WeatherService],
})
export class WeatherModule {}
