import { createCache } from 'cache-manager'
import type { CurrentWeather } from 'openweather-api-node'
import type { OpenWeatherMapApiClient } from '../../src/api-clients/open-weather-map/open-weather-map-api-client.service.js'
import type { TractiveApiClient } from '../../src/api-clients/tractive/tractive-api-client.service.js'
import type { User } from '../../src/generated/prisma/client.js'
import type { PrismaService } from '../../src/prisma/prisma.service.js'
import { WeatherService } from '../../src/weather/weather.service.js'

const user = { id: 'user-1' } as User

const location = {
  time: '2026-12-07T09:00:00.000Z',
  latlong: [53.349805, -6.26031],
}

const current = {
  lat: 53.35,
  lon: -6.26,
  dt: new Date('2026-12-07T09:00:00Z'),
  dtRaw: 1796634000,
  timezone: undefined,
  timezoneOffset: 0,
  astronomical: {
    sunrise: new Date('2026-12-07T08:00:00Z'),
    sunriseRaw: 1796630400,
    sunset: new Date('2026-12-07T16:00:00Z'),
    sunsetRaw: 1796659200,
  },
  weather: {
    temp: { cur: 8.4, min: 7, max: 9 },
    feelsLike: { cur: 5.9 },
    pressure: 1012,
    humidity: 87,
    dewPoint: undefined,
    clouds: 75,
    uvi: undefined,
    visibility: 10000,
    wind: { speed: 4.6, deg: 230, gust: 9.3 },
    rain: 0.4,
    snow: 0,
    conditionId: 500,
    main: 'Rain',
    description: 'light rain',
    icon: { url: 'http://openweathermap.org/img/wn/10d@2x.png', raw: '10d' },
  },
} satisfies CurrentWeather

describe('WeatherService', () => {
  let tractive: { getLocation: ReturnType<typeof vi.fn> }
  let openWeatherMap: { getCurrentWeather: ReturnType<typeof vi.fn> }
  let createReading: ReturnType<typeof vi.fn>
  let service: WeatherService

  beforeEach(() => {
    vi.useFakeTimers()
    tractive = { getLocation: vi.fn().mockResolvedValue(location) }
    openWeatherMap = { getCurrentWeather: vi.fn().mockResolvedValue(current) }
    createReading = vi.fn().mockResolvedValue({})
    service = new WeatherService(
      tractive as unknown as TractiveApiClient,
      openWeatherMap as unknown as OpenWeatherMapApiClient,
      { weatherReading: { create: createReading } } as unknown as PrismaService,
      createCache(),
    )
  })

  afterEach(() => vi.useRealTimers())

  it('fetches the weather at the tracker’s last position', async () => {
    const weather = await service.getAtTracker(user, 'ABCDEFGH')

    expect(tractive.getLocation).toHaveBeenCalledWith(user, 'ABCDEFGH')
    expect(openWeatherMap.getCurrentWeather).toHaveBeenCalledWith(53.349805, -6.26031)
    expect(weather).toEqual({
      latlong: [53.349805, -6.26031],
      locationTime: '2026-12-07T09:00:00.000Z',
      time: '2026-12-07T09:00:00.000Z',
      condition: 'Rain',
      description: 'light rain',
      icon: '10d',
      temperatureC: 8.4,
      feelsLikeC: 5.9,
      humidityPercent: 87,
      windSpeedMps: 4.6,
      windGustMps: 9.3,
      windDirectionDeg: 230,
      cloudCoverPercent: 75,
      rainMmLastHour: 0.4,
      snowMmLastHour: 0,
      sunrise: '2026-12-07T08:00:00.000Z',
      sunset: '2026-12-07T16:00:00.000Z',
    })
  })

  it('stores each reading it fetches', async () => {
    await service.getAtTracker(user, 'ABCDEFGH')

    expect(createReading).toHaveBeenCalledWith({
      data: {
        trackerId: 'ABCDEFGH',
        latitude: 53.349805,
        longitude: -6.26031,
        locationTime: new Date('2026-12-07T09:00:00.000Z'),
        observedAt: new Date('2026-12-07T09:00:00.000Z'),
        condition: 'Rain',
        description: 'light rain',
        icon: '10d',
        temperatureC: 8.4,
        feelsLikeC: 5.9,
        humidityPercent: 87,
        windSpeedMps: 4.6,
        windGustMps: 9.3,
        windDirectionDeg: 230,
        cloudCoverPercent: 75,
        rainMmLastHour: 0.4,
        snowMmLastHour: 0,
        sunrise: new Date('2026-12-07T08:00:00.000Z'),
        sunset: new Date('2026-12-07T16:00:00.000Z'),
      },
    })
  })

  it('does not store cached readings again', async () => {
    await service.getAtTracker(user, 'ABCDEFGH')
    await service.getAtTracker(user, 'ABCDEFGH')
    expect(createReading).toHaveBeenCalledTimes(1)
  })

  it('still returns the weather when storing it fails', async () => {
    createReading.mockRejectedValue(new Error('connection refused'))
    await expect(service.getAtTracker(user, 'ABCDEFGH')).resolves.toMatchObject({
      condition: 'Rain',
    })
  })

  it('returns null when there is no wind gust reading', async () => {
    openWeatherMap.getCurrentWeather.mockResolvedValue({
      ...current,
      weather: { ...current.weather, wind: { speed: 1, deg: 0, gust: undefined } },
    })

    const weather = await service.getAtTracker(user, 'ABCDEFGH')

    expect(weather.windGustMps).toBeNull()
  })

  it('caches the weather for a tracker for 30 minutes', async () => {
    await service.getAtTracker(user, 'ABCDEFGH')
    vi.advanceTimersByTime(29 * 60_000)
    await service.getAtTracker(user, 'ABCDEFGH')
    expect(openWeatherMap.getCurrentWeather).toHaveBeenCalledTimes(1)
    expect(tractive.getLocation).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(2 * 60_000)
    await service.getAtTracker(user, 'ABCDEFGH')
    expect(openWeatherMap.getCurrentWeather).toHaveBeenCalledTimes(2)
  })

  it('caches each tracker and user separately', async () => {
    await service.getAtTracker(user, 'ABCDEFGH')
    await service.getAtTracker(user, 'tracker-2')
    await service.getAtTracker({ id: 'user-2' } as User, 'ABCDEFGH')
    expect(openWeatherMap.getCurrentWeather).toHaveBeenCalledTimes(3)
  })
})
