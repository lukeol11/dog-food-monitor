import type { Logger } from '@nestjs/common'

export interface RetryOptions {
  attempts: number
  initialDelayMs: number
  maxDelayMs: number
}

export async function connectWithRetry(
  connect: () => Promise<unknown>,
  { attempts, initialDelayMs, maxDelayMs }: RetryOptions,
  logger: Pick<Logger, 'log' | 'warn'>,
): Promise<void> {
  let delayMs = initialDelayMs
  for (let attempt = 1; ; attempt++) {
    try {
      await connect()
      logger.log(`Connected to the database on attempt ${attempt}`)
      return
    } catch (err) {
      if (attempt >= attempts) {
        throw new Error(`Could not connect to the database after ${attempts} attempts`, {
          cause: err,
        })
      }
      logger.warn(
        `Database connection attempt ${attempt}/${attempts} failed (${String(err)}), retrying in ${delayMs} ms`,
      )
      await new Promise((resolve) => setTimeout(resolve, delayMs))
      delayMs = Math.min(delayMs * 2, maxDelayMs)
    }
  }
}
