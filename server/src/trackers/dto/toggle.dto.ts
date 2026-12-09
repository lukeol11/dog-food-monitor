import { ApiProperty } from '@nestjs/swagger'
import { IsBoolean } from 'class-validator'

export class ToggleDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  on: boolean
}
