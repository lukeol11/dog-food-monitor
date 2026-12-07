import { ApiProperty } from '@nestjs/swagger'

export class PositionDto {
  @ApiProperty({
    description: 'ISO 8601 timestamp',
    format: 'date-time',
  })
  time: string

  @ApiProperty({
    type: 'number',
    isArray: true,
    description: '[latitude, longitude]',
    example: [53.349805, -6.26031],
  })
  latlong: [number, number]

  @ApiProperty({ description: 'Altitude in metres', example: 60 })
  alt: number

  @ApiProperty({ type: 'number', nullable: true, example: null })
  speed: number | null

  @ApiProperty({ type: 'number', nullable: true, description: 'Heading in degrees', example: null })
  course: number | null

  @ApiProperty({ description: 'Metres', example: 30 })
  posUncertainty: number

  @ApiProperty({ example: 'KNOWN_WIFI' })
  sensorUsed: string
}
