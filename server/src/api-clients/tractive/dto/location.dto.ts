import { ApiProperty } from '@nestjs/swagger'

export class LocationDto {
  @ApiProperty({
    description: 'ISO 8601 timestamp the position was taken',
    format: 'date-time',
  })
  time: string

  @ApiProperty({
    description: 'ISO 8601 timestamp Tractive received it',
    format: 'date-time',
  })
  timeRcvd: string

  @ApiProperty({ type: 'string', nullable: true, description: 'Shape unconfirmed', example: null })
  posStatus: string | null

  @ApiProperty({
    type: 'number',
    isArray: true,
    description: '[latitude, longitude]',
    example: [53.349805, -6.26031],
  })
  latlong: [number, number]

  @ApiProperty({ type: 'number', nullable: true, example: null })
  speed: number | null

  @ApiProperty({ description: 'Metres', example: 60 })
  altitude: number

  @ApiProperty({ example: '000000000000000000000002' })
  reportId: string

  @ApiProperty({ example: 'KNOWN_WIFI' })
  sensorUsed: string

  @ApiProperty({ type: 'string', nullable: true, description: 'Shape unconfirmed', example: null })
  nearbyUserId: string | null

  @ApiProperty({ description: 'Metres', example: 30 })
  posUncertainty: number

  @ApiProperty({ type: 'string', nullable: true, example: '000000000000000000000001' })
  powerSavingZoneId: string | null
}
