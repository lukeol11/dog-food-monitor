import {
  ArgumentsHost,
  BadGatewayException,
  Catch,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { BaseExceptionFilter } from '@nestjs/core'
import {
  OpenWeatherMapApiError,
  OpenWeatherMapNotConfiguredError,
} from './open-weather-map-api-client.service.js'

type OpenWeatherMapError = OpenWeatherMapApiError | OpenWeatherMapNotConfiguredError

@Catch(OpenWeatherMapApiError, OpenWeatherMapNotConfiguredError)
export class OpenWeatherMapExceptionFilter extends BaseExceptionFilter {
  override catch(err: OpenWeatherMapError, host: ArgumentsHost): void {
    super.catch(toHttpException(err), host)
  }
}

export function toHttpException(err: OpenWeatherMapError): HttpException {
  if (err instanceof OpenWeatherMapNotConfiguredError) {
    return new ServiceUnavailableException(err.message)
  }
  if (err.status === 401) {
    return new ServiceUnavailableException('OpenWeatherMap rejected the API key', { cause: err })
  }
  return new BadGatewayException(err.message, { cause: err })
}
