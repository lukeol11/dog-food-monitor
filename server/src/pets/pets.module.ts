import { Module } from '@nestjs/common'
import { ApiClientsModule } from '../api-clients/api-clients.module.js'
import { PetsController } from './pets.controller.js'
import { PetsService } from './pets.service.js'

@Module({
  imports: [ApiClientsModule],
  controllers: [PetsController],
  providers: [PetsService],
})
export class PetsModule {}
