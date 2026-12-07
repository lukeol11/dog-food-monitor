import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { OpenWeatherAPI, type CurrentWeather } from 'openweather-api-node'

const COORDINATE_DECIMALS = 2

export class OpenWeatherMapNotConfiguredError extends Error {
  override name = 'OpenWeatherMapNotConfiguredError'
}

export class OpenWeatherMapApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'OpenWeatherMapApiError'
  }
}

@Injectable()
export class OpenWeatherMapApiClient {
  private readonly api = new OpenWeatherAPI()

  constructor(private readonly config: ConfigService) {}

  async getCurrentWeather(latitude: number, longitude: number): Promise<CurrentWeather> {
    const key = this.config.get<string>('OPEN_WEATHER_MAP_API_KEY')
    if (!key) throw new OpenWeatherMapNotConfiguredError('Weather is not configured on this server')

    try {
      return await this.api.getCurrent({
        key,
        units: 'metric',
        coordinates: { lat: round(latitude), lon: round(longitude) },
      })
    } catch (err) {
      throw toApiError(err as Error)
    }
  }
}

function round(coordinate: number): number {
  return Number(coordinate.toFixed(COORDINATE_DECIMALS))
}

function toApiError(err: Error): OpenWeatherMapApiError {
  const body = parseErrorBody(err.message)
  if (!body) return new OpenWeatherMapApiError(0, `Could not reach OpenWeatherMap: ${err.message}`)
  return new OpenWeatherMapApiError(
    Number(body.cod) || 0,
    `OpenWeatherMap request failed: ${body.message ?? body.cod}`,
  )
}

function parseErrorBody(message: string): { cod: number | string; message?: string } | undefined {
  try {
    const body = JSON.parse(message) as { cod?: number | string; message?: string }
    return body.cod === undefined ? undefined : { cod: body.cod, message: body.message }
  } catch {
    return undefined
  }
}
