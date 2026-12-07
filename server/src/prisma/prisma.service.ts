import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client.js'
import { connectWithRetry } from './connect-with-retry.js'

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name)

  constructor(private readonly config: ConfigService) {
    super({
      adapter: new PrismaPg({ connectionString: config.getOrThrow<string>('DATABASE_URL') }),
    })
  }

  async onModuleInit() {
    await connectWithRetry(
      () => this.$queryRawUnsafe('SELECT 1'),
      {
        attempts: Number(this.config.get('DATABASE_CONNECT_ATTEMPTS', 10)),
        initialDelayMs: Number(this.config.get('DATABASE_CONNECT_DELAY_MS', 1000)),
        maxDelayMs: 10_000,
      },
      this.logger,
    )
  }

  async onModuleDestroy() {
    await this.$disconnect()
  }
}
