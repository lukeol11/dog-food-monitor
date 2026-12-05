import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { TractiveModule } from './tractive/tractive.module.js'

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), TractiveModule],
})
export class AppModule {}
