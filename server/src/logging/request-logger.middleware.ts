import { Injectable, Logger, NestMiddleware } from '@nestjs/common'
import dayjs from 'dayjs'
import type { NextFunction, Request, Response } from 'express'

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP')

  use(req: Request, res: Response, next: NextFunction) {
    const startedAt = dayjs()
    const route = `${req.method} ${req.originalUrl.split('?')[0]}`
    const elapsed = () => `${dayjs().diff(startedAt)}ms`

    res.on('finish', () => {
      const message = `${route} ${res.statusCode} ${elapsed()}`
      if (res.statusCode >= 400) this.logger.error(message)
      else this.logger.log(message)
    })
    res.on('close', () => {
      if (!res.writableFinished) this.logger.error(`${route} aborted ${elapsed()}`)
    })
    next()
  }
}
