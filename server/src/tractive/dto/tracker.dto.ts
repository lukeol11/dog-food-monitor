import { ApiProperty } from '@nestjs/swagger'

export class TrackerDto {
  @ApiProperty({ example: 'ABCDEFGH' })
  hwId: string

  @ApiProperty({ example: 'TG6A' })
  modelNumber: string

  @ApiProperty({ example: 'HIGH' })
  geofenceSensitivity: string

  @ApiProperty({ example: 'BLACK-LINES' })
  hwEdition: string

  @ApiProperty({ example: '00:11:22:33:44:55' })
  bluetoothMac: string

  @ApiProperty({ example: false })
  readOnly: boolean

  @ApiProperty({ description: 'Live tracking timeout in seconds', example: 1800 })
  customLtTimeout: number

  @ApiProperty({ example: false })
  selfTestAvailable: boolean

  @ApiProperty({
    type: 'string',
    isArray: true,
    example: [
      'LT',
      'BUZZER',
      'LT_BLE',
      'LED_BLE',
      'BUZZER_BLE',
      'HW_REPORTS_BLE',
      'WIFI_SCAN_REPORTS_BLE',
      'LED',
      'ACTIVITY_TRACKING',
      'BLE',
      'WIFI_ZONE',
      'SLEEP_TRACKING',
      'BARK_DETECTION',
      'VITALITY_TRACKING',
      'POWER_MODES',
      'SCRATCH_DETECTION',
      'VEDBA_METRICS',
      'RAW_ACCELEROMETER_DATA',
    ],
  })
  capabilities: string[]

  @ApiProperty({ type: 'string', isArray: true, example: ['CIRCLE', 'RECTANGLE', 'POLYGON'] })
  supportedGeofenceTypes: string[]

  @ApiProperty({ example: '012.222-TRV6-007-000000' })
  fwVersion: string

  @ApiProperty({ example: 'BALANCED' })
  powerMode: string

  @ApiProperty({ example: 'OPERATIONAL' })
  state: string

  @ApiProperty({ example: 'POWER_SAVING' })
  stateReason: string

  @ApiProperty({ example: 'CHARGING' })
  chargingState: string

  @ApiProperty({ example: 'FULL' })
  batteryState: string

  @ApiProperty({ example: '000000000000000000000001' })
  powerSavingZoneId: string

  @ApiProperty({ example: '000000000000000000000001' })
  prioritizedZoneId: string

  @ApiProperty({ example: 'POWER_SAVING' })
  prioritizedZoneType: string

  @ApiProperty({
    description: 'ISO 8601 timestamp',
    format: 'date-time',
  })
  prioritizedZoneLastSeenAt: string

  @ApiProperty({
    description: 'ISO 8601 timestamp',
    format: 'date-time',
  })
  prioritizedZoneEnteredAt: string
}
