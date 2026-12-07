import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsEmail, IsNotEmpty, IsOptional, IsString, IsTimeZone, MaxLength } from 'class-validator'

export class UserDto {
  @ApiProperty({ format: 'uuid' })
  id: string

  @ApiProperty({ description: 'Firebase Authentication uid', example: 'kTq3x9aZ1bVYp2mN8rLd' })
  firebaseUid: string

  @ApiProperty({ example: 'owner@example.com' })
  email: string

  @ApiProperty({ type: 'string', nullable: true, example: 'Jane' })
  name: string | null

  @ApiProperty({ description: 'IANA time zone name', example: 'Europe/Dublin' })
  timezone: string

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt: string
}

export class CreateUserDto {
  @ApiProperty({ example: 'Jane' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string

  @ApiProperty({ description: 'IANA time zone name', example: 'Europe/Dublin' })
  @IsTimeZone()
  timezone: string
}

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Jane' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string

  @ApiPropertyOptional({ description: 'IANA time zone name', example: 'Europe/Dublin' })
  @IsOptional()
  @IsTimeZone()
  timezone?: string
}

export class UserQueryDto {
  @ApiProperty({
    description: 'Must match the email of the signed-in Firebase account',
    example: 'owner@example.com',
  })
  @IsEmail()
  email: string
}
