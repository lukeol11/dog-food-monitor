import { ApiProperty } from '@nestjs/swagger'
import { IsEmail, IsNotEmpty, IsString } from 'class-validator'

export class TractiveAccountDto {
  @ApiProperty({ example: true })
  connected: boolean

  @ApiProperty({ type: 'string', nullable: true, example: 'owner@example.com' })
  email: string | null

  @ApiProperty({
    type: 'string',
    nullable: true,
    format: 'date-time',
    example: '2026-12-13T09:00:00.000Z',
  })
  sessionExpiresAt: string | null
}

export class ConnectTractiveAccountDto {
  @ApiProperty({ example: 'owner@example.com' })
  @IsEmail()
  email: string

  @ApiProperty({ example: 'your-tractive-password' })
  @IsString()
  @IsNotEmpty()
  password: string
}
