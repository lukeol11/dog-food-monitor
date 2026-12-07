import { CACHE_MANAGER } from '@nestjs/cache-manager'
import { Inject, Injectable } from '@nestjs/common'
import type { Cache } from 'cache-manager'
import type { CurrentWeather } from 'openweather-api-node'
import { OpenWeatherMapApiClient } from '../api-clients/open-weather-map/open-weather-map-api-client.service.js'
import type { LocationDto } from '../api-clients/tractive/dto/location.dto.js'
import { TractiveApiClient } from '../api-clients/tractive/tractive-api-client.service.js'
import type { User } from '../generated/prisma/client.js'
import { WeatherDto } from './dto/weather.dto.js'

const CACHE_TTL = 30 * 60_000

@Injectable()
export class WeatherService {
  constructor(
    private readonly tractive: TractiveApiClient,
    private readonly openWeatherMap: OpenWeatherMapApiClient,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  getAtTracker(user: User, trackerId: string): Promise<WeatherDto> {
    return this.cache.wrap(
      `weather:${user.id}:${trackerId}`,
      () => this.load(user, trackerId),
      CACHE_TTL,
    )
  }

  private async load(user: User, trackerId: string): Promise<WeatherDto> {
    const location = await this.tractive.getLocation(user, trackerId)
    const [latitude, longitude] = location.latlong
    const weather = await this.openWeatherMap.getCurrentWeather(latitude, longitude)
    return toWeatherDto(location, weather)
  }
}

function toWeatherDto(location: LocationDto, current: CurrentWeather): WeatherDto {
  const { weather, astronomical } = current
  return {
    latlong: location.latlong,
    locationTime: location.time,
    time: current.dt.toISOString(),
    condition: weather.main,
    description: weather.description,
    icon: weather.icon.raw,
    temperatureC: weather.temp.cur,
    feelsLikeC: weather.feelsLike.cur,
    humidityPercent: weather.humidity,
    windSpeedMps: weather.wind.speed,
    windGustMps: weather.wind.gust ?? null,
    windDirectionDeg: weather.wind.deg,
    cloudCoverPercent: weather.clouds,
    rainMmLastHour: weather.rain ?? 0,
    snowMmLastHour: weather.snow ?? 0,
    sunrise: astronomical.sunrise.toISOString(),
    sunset: astronomical.sunset.toISOString(),
  }
}
