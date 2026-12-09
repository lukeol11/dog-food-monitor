import { Module } from '@nestjs/common'
import { ApiClientsModule } from '../api-clients/api-clients.module.js'
import { UsersModule } from '../users/users.module.js'
import { PetHealthSyncService } from './pet-health-sync.service.js'
import { PetsController } from './pets.controller.js'
import { PetsService } from './pets.service.js'

@Module({
  imports: [ApiClientsModule, UsersModule],
  controllers: [PetsController],
  providers: [PetsService, PetHealthSyncService],
})
export class PetsModule {}
