import { ApiProperty } from '@nestjs/swagger'

export class WeatherDto {
  @ApiProperty({
    type: 'number',
    isArray: true,
    description: '[latitude, longitude] of the tracker the weather is for',
    example: [53.349805, -6.26031],
  })
  latlong: [number, number]

  @ApiProperty({
    description: 'ISO 8601 timestamp the tracker reported that position',
    format: 'date-time',
  })
  locationTime: string

  @ApiProperty({ description: 'ISO 8601 timestamp of the observation', format: 'date-time' })
  time: string

  @ApiProperty({ example: 'Rain' })
  condition: string

  @ApiProperty({ example: 'light rain' })
  description: string

  @ApiProperty({
    description: 'OpenWeatherMap icon code: https://openweathermap.org/img/wn/{icon}@2x.png',
    example: '10d',
  })
  icon: string

  @ApiProperty({ example: 8.4 })
  temperatureC: number

  @ApiProperty({ example: 5.9 })
  feelsLikeC: number

  @ApiProperty({ example: 87 })
  humidityPercent: number

  @ApiProperty({ example: 4.6 })
  windSpeedMps: number

  @ApiProperty({ type: 'number', nullable: true, example: 9.3 })
  windGustMps: number | null

  @ApiProperty({ description: 'Degrees, meteorological', example: 230 })
  windDirectionDeg: number

  @ApiProperty({ example: 75 })
  cloudCoverPercent: number

  @ApiProperty({ example: 0.4 })
  rainMmLastHour: number

  @ApiProperty({ example: 0 })
  snowMmLastHour: number

  @ApiProperty({ format: 'date-time' })
  sunrise: string

  @ApiProperty({ format: 'date-time' })
  sunset: string
}
