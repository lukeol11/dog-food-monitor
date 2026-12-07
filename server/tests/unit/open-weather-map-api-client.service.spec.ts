import type { MockInstance } from 'vitest'
import type { ConfigService } from '@nestjs/config'
import { OpenWeatherAPI } from 'openweather-api-node'
import {
  OpenWeatherMapApiClient,
  OpenWeatherMapApiError,
  OpenWeatherMapNotConfiguredError,
} from '../../src/api-clients/open-weather-map/open-weather-map-api-client.service.js'
import { toHttpException } from '../../src/api-clients/open-weather-map/open-weather-map-exception.filter.js'

const configWith = (apiKey: string | undefined) =>
  ({ get: () => apiKey }) as unknown as ConfigService

describe('OpenWeatherMapApiClient', () => {
  let getCurrent: MockInstance<OpenWeatherAPI['getCurrent']>

  beforeEach(() => {
    getCurrent = vi.spyOn(OpenWeatherAPI.prototype, 'getCurrent')
  })

  afterEach(() => vi.restoreAllMocks())

  it('requests metric weather at coordinates rounded to about 1 km', async () => {
    getCurrent.mockResolvedValue({} as never)

    await new OpenWeatherMapApiClient(configWith('key')).getCurrentWeather(53.349805, -6.26031)

    expect(getCurrent).toHaveBeenCalledWith({
      key: 'key',
      units: 'metric',
      coordinates: { lat: 53.35, lon: -6.26 },
    })
  })

  it('fails without an API key', async () => {
    await expect(
      new OpenWeatherMapApiClient(configWith('')).getCurrentWeather(0, 0),
    ).rejects.toBeInstanceOf(OpenWeatherMapNotConfiguredError)
    expect(getCurrent).not.toHaveBeenCalled()
  })

  it('reports OpenWeatherMap errors with their status', async () => {
    getCurrent.mockRejectedValue(
      new Error(JSON.stringify({ cod: 401, message: 'Invalid API key' })),
    )

    const err = await new OpenWeatherMapApiClient(configWith('bad'))
      .getCurrentWeather(0, 0)
      .catch((e: unknown) => e)

    expect(err).toBeInstanceOf(OpenWeatherMapApiError)
    expect(err).toMatchObject({
      status: 401,
      message: 'OpenWeatherMap request failed: Invalid API key',
    })
  })

  it('reads string status codes', async () => {
    getCurrent.mockRejectedValue(new Error(JSON.stringify({ cod: '429', message: 'Too many' })))
    await expect(
      new OpenWeatherMapApiClient(configWith('key')).getCurrentWeather(0, 0),
    ).rejects.toMatchObject({ status: 429 })
  })

  it('reports network failures', async () => {
    getCurrent.mockRejectedValue(new Error('getaddrinfo ENOTFOUND api.openweathermap.org'))
    await expect(
      new OpenWeatherMapApiClient(configWith('key')).getCurrentWeather(0, 0),
    ).rejects.toMatchObject({
      status: 0,
      message: 'Could not reach OpenWeatherMap: getaddrinfo ENOTFOUND api.openweathermap.org',
    })
  })
})

describe('OpenWeatherMap toHttpException', () => {
  it.each([
    [new OpenWeatherMapNotConfiguredError('not configured'), 503],
    [new OpenWeatherMapApiError(401, 'bad key'), 503],
    [new OpenWeatherMapApiError(429, 'too many'), 502],
    [new OpenWeatherMapApiError(0, 'unreachable'), 502],
  ])('maps %s to %i', (err, status) => {
    expect(toHttpException(err).getStatus()).toBe(status)
  })
})
