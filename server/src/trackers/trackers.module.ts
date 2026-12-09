import { Module } from '@nestjs/common'
import { ApiClientsModule } from '../api-clients/api-clients.module.js'
import { UsersModule } from '../users/users.module.js'
import { TrackerPositionSyncService } from './tracker-position-sync.service.js'
import { TrackersController } from './trackers.controller.js'
import { TrackersService } from './trackers.service.js'

@Module({
  imports: [ApiClientsModule, UsersModule],
  controllers: [TrackersController],
  providers: [TrackersService, TrackerPositionSyncService],
})
export class TrackersModule {}
