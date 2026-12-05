import { Module } from '@nestjs/common'
import { TractiveApiClient } from './tractive-api.client.js'
import { TractiveController } from './tractive.controller.js'
import { TractiveService } from './tractive.service.js'

@Module({
  controllers: [TractiveController],
  providers: [TractiveApiClient, TractiveService],
  exports: [TractiveService],
})
export class TractiveModule {}
