import { Module } from '@nestjs/common'
import { ApiClientsModule } from '../api-clients/api-clients.module.js'
import { TrackersController } from './trackers.controller.js'
import { TrackersService } from './trackers.service.js'

@Module({
  imports: [ApiClientsModule],
  controllers: [TrackersController],
  providers: [TrackersService],
})
export class TrackersModule {}
