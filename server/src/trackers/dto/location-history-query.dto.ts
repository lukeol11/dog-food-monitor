import { ApiProperty } from '@nestjs/swagger'
import { IsBeforeDate, IsIsoTimestamp } from '../../validation/custom-validators.js'

export class LocationHistoryQueryDto {
  @ApiProperty({
    description: 'ISO 8601 timestamp (UTC if no offset)',
    example: '2026-12-05T00:00:00Z',
  })
  @IsIsoTimestamp()
  @IsBeforeDate('to')
  from: string

  @ApiProperty({
    description: 'ISO 8601 timestamp (UTC if no offset)',
    example: '2026-12-05T12:00:00Z',
  })
  @IsIsoTimestamp()
  to: string
}
