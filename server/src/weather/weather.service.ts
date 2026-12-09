import { CACHE_MANAGER } from '@nestjs/cache-manager'
import { Inject, Injectable, Logger } from '@nestjs/common'
import type { Cache } from 'cache-manager'
import dayjs from 'dayjs'
import type { CurrentWeather } from 'openweather-api-node'
import { OpenWeatherMapApiClient } from '../api-clients/open-weather-map/open-weather-map-api-client.service.js'
import type { LocationDto } from '../api-clients/tractive/dto/location.dto.js'
import { TractiveApiClient } from '../api-clients/tractive/tractive-api-client.service.js'
import type { User } from '../generated/prisma/client.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { WeatherDto } from './dto/weather.dto.js'

const CACHE_TTL = 30 * 60_000

@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name)

  constructor(
    private readonly tractive: TractiveApiClient,
    private readonly openWeatherMap: OpenWeatherMapApiClient,
    private readonly prisma: PrismaService,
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
    const weather = toWeatherDto(
      location,
      await this.openWeatherMap.getCurrentWeather(latitude, longitude),
    )
    await this.save(trackerId, weather)
    return weather
  }

  private async save(trackerId: string, weather: WeatherDto): Promise<void> {
    const { latlong, locationTime, time, sunrise, sunset, ...conditions } = weather
    try {
      await this.prisma.weatherReading.create({
        data: {
          trackerId,
          latitude: latlong[0],
          longitude: latlong[1],
          locationTime: dayjs(locationTime).toDate(),
          observedAt: dayjs(time).toDate(),
          sunrise: dayjs(sunrise).toDate(),
          sunset: dayjs(sunset).toDate(),
          ...conditions,
        },
      })
    } catch (err) {
      this.logger.error(`Could not save weather for tracker ${trackerId}: ${String(err)}`)
    }
  }
}

function toWeatherDto(location: LocationDto, current: CurrentWeather): WeatherDto {
  const { weather, astronomical } = current
  return {
    latlong: location.latlong,
    locationTime: location.time,
    time: dayjs(current.dt).toISOString(),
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
    sunrise: dayjs(astronomical.sunrise).toISOString(),
    sunset: dayjs(astronomical.sunset).toISOString(),
  }
}
