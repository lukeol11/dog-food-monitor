import { ApiProperty } from '@nestjs/swagger'
import { StateSegmentDto } from '../../api-clients/tractive/dto/health-overview.dto.js'

export class PetHealthDto {
  @ApiProperty({ description: 'Day in the user’s timezone', example: '2026-12-09' })
  date: string

  @ApiProperty({ example: 'ABCDEFGH' })
  trackerId: string

  @ApiProperty({ format: 'date-time' })
  activityDataSyncedAt: string

  @ApiProperty({ example: 146 })
  activeMinutes: number

  @ApiProperty({ example: 60 })
  activeMinutesGoal: number

  @ApiProperty({ type: 'number', isArray: true, description: '24 entries, starting at midnight' })
  hourlyActiveMinutes: number[]

  @ApiProperty({ type: 'number', isArray: true, description: '24 entries, starting at midnight' })
  hourlyVeryActiveMinutes: number[]

  @ApiProperty({ example: 120 })
  daySleepMinutes: number

  @ApiProperty({ example: 540 })
  nightSleepMinutes: number

  @ApiProperty({ example: 180 })
  calmMinutes: number

  @ApiProperty({ example: 'NORMAL' })
  barkStatus: string

  @ApiProperty({ example: 'NORMAL' })
  restingHeartRateStatus: string

  @ApiProperty({ example: 'NORMAL' })
  restingRespiratoryRateStatus: string

  @ApiProperty({ example: 'INFREQUENT' })
  scratchStatus: string

  @ApiProperty({ type: StateSegmentDto, isArray: true })
  stateTimeline: StateSegmentDto[]

  @ApiProperty({ format: 'date-time', description: 'When this day was last saved' })
  updatedAt: string
}
