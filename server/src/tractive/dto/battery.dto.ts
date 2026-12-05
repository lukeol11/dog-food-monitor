import { ApiProperty } from '@nestjs/swagger'

export class BatteryDto {
  @ApiProperty({ description: 'Percent', minimum: 0, maximum: 100, example: 100 })
  batteryLevel: number
}
