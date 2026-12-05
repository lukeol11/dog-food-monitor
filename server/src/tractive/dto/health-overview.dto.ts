import { ApiProperty } from '@nestjs/swagger'

export class ActivityDto {
  @ApiProperty({ example: 146 })
  minutesActive: number

  @ApiProperty({ example: 60 })
  minutesGoal: number

  @ApiProperty({
    type: 'number',
    isArray: true,
    description: 'Active minutes in each hour of the day (24 entries, starting at midnight)',
    example: [0, 0, 0, 0, 0, 0, 2, 10, 28, 15, 8, 5, 12, 9, 20, 18, 11, 8, 0, 0, 0, 0, 0, 0],
  })
  hourlyDistribution: number[]

  @ApiProperty({
    type: 'number',
    isArray: true,
    description: 'Very active minutes in each hour of the day (24 entries)',
    example: [0, 0, 0, 0, 0, 0, 0, 2, 9, 4, 1, 0, 3, 2, 6, 5, 2, 1, 0, 0, 0, 0, 0, 0],
  })
  hourlyDistributionVeryActive: number[]
}

export class SleepDto {
  @ApiProperty({ example: 120 })
  minutesDaySleep: number

  @ApiProperty({ example: 540 })
  minutesNightSleep: number

  @ApiProperty({ example: 180 })
  minutesCalm: number
}

export class HealthStatusDto {
  @ApiProperty({ description: 'e.g. NORMAL, INFREQUENT', example: 'NORMAL' })
  status: string

  @ApiProperty({ description: 'Days ago the status applies to (0 = today)', example: 0 })
  dayOffset: number
}

export class HealthAlertsDto {
  @ApiProperty({ example: 0 })
  unseenCount: number
}

export class AssociatedDataDto {
  @ApiProperty({ example: 'HEALTH_WEEKLY_REPORT' })
  type: string
}

export class SeparationPhaseStatusDto {
  @ApiProperty({ example: false })
  isPhaseOngoing: boolean

  @ApiProperty({ type: 'string', nullable: true, description: 'Shape unconfirmed', example: null })
  phaseStartedAt: string | null
}

export class StateSegmentDto {
  @ApiProperty({ description: 'Seconds since the start of the day', example: 0 })
  startOffsetSeconds: number

  @ApiProperty({ example: 3600 })
  durationSeconds: number

  @ApiProperty({ description: 'SLEEP, REST, ACTIVE or VERY_ACTIVE', example: 'SLEEP' })
  state: string
}

export class StateTimelineDto {
  @ApiProperty({ type: StateSegmentDto, isArray: true })
  segments: StateSegmentDto[]
}

export class HealthOverviewDto {
  @ApiProperty({ example: '000000000000000000000004' })
  petId: string

  @ApiProperty({ format: 'date-time' })
  activityDataSyncedAt: string

  @ApiProperty({ type: ActivityDto })
  activity: ActivityDto

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    description: 'Shape unconfirmed',
    example: null,
  })
  rest: Record<string, unknown> | null

  @ApiProperty({ type: SleepDto })
  sleep: SleepDto

  @ApiProperty({ type: HealthStatusDto })
  bark: HealthStatusDto

  @ApiProperty({ type: HealthStatusDto })
  restingHeartRate: HealthStatusDto

  @ApiProperty({ type: HealthStatusDto })
  restingRespiratoryRate: HealthStatusDto

  @ApiProperty({ type: HealthStatusDto, example: { status: 'INFREQUENT', dayOffset: 0 } })
  scratch: HealthStatusDto

  @ApiProperty({ type: HealthAlertsDto })
  healthAlerts: HealthAlertsDto

  @ApiProperty({ type: AssociatedDataDto, isArray: true })
  associatedData: AssociatedDataDto[]

  @ApiProperty({ type: SeparationPhaseStatusDto })
  separationPhaseStatus: SeparationPhaseStatusDto

  @ApiProperty({ type: StateTimelineDto })
  stateTimeline: StateTimelineDto
}
