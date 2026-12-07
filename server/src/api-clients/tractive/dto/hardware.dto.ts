import { ApiProperty } from '@nestjs/swagger'

export class HardwareDto {
  @ApiProperty({
    description: 'ISO 8601 timestamp',
    format: 'date-time',
  })
  time: string

  @ApiProperty({ description: 'Percent', example: 100 })
  batteryLevel: number

  @ApiProperty({ type: 'string', nullable: true, description: 'Shape unconfirmed', example: null })
  clipMountedState: string | null

  @ApiProperty({ type: 'string', nullable: true, description: 'Shape unconfirmed', example: null })
  temperatureState: string | null

  @ApiProperty({ example: '000000000000000000000003' })
  reportId: string

  @ApiProperty({ type: 'string', nullable: true, example: '000000000000000000000001' })
  powerSavingZoneId: string | null

  @ApiProperty({ type: 'string', nullable: true, description: 'Shape unconfirmed', example: null })
  hwStatus: string | null
}
