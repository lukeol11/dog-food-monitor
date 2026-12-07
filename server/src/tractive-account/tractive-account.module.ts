import { Module } from '@nestjs/common'
import { ApiClientsModule } from '../api-clients/api-clients.module.js'
import { UsersModule } from '../users/users.module.js'
import { TractiveAccountController } from './tractive-account.controller.js'
import { TractiveAccountService } from './tractive-account.service.js'

@Module({
  imports: [ApiClientsModule, UsersModule],
  controllers: [TractiveAccountController],
  providers: [TractiveAccountService],
})
export class TractiveAccountModule {}
