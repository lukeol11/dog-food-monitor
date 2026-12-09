import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional } from 'class-validator'
import { IsBeforeDate, IsDateOnly } from '../../validation/custom-validators.js'

export class HealthHistoryQueryDto {
  @ApiPropertyOptional({
    description: 'First day, YYYY-MM-DD. Defaults to 6 days before "to"',
    example: '2026-12-03',
  })
  @IsOptional()
  @IsDateOnly()
  @IsBeforeDate('to', { orEqual: true })
  from?: string

  @ApiPropertyOptional({
    description: 'Last day, YYYY-MM-DD. Defaults to today in the user’s timezone',
    example: '2026-12-09',
  })
  @IsOptional()
  @IsDateOnly()
  to?: string
}
