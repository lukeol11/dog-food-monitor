import { ApiProperty } from '@nestjs/swagger'

export class PetDto {
  @ApiProperty({ example: '000000000000000000000004' })
  id: string

  @ApiProperty({ description: 'ID of the tracker the pet wears', example: 'ABCDEFGH' })
  trackerId: string

  @ApiProperty({ example: 'Rex' })
  name: string

  @ApiProperty({ example: 'DOG' })
  petType: string

  @ApiProperty({ example: 'F' })
  gender: string

  @ApiProperty({
    type: 'string',
    nullable: true,
    format: 'date-time',
  })
  birthday: string | null

  @ApiProperty({ type: 'number', nullable: true, example: 12000 })
  weightGrams: number | null

  @ApiProperty({ type: 'boolean', nullable: true, example: true })
  neutered: boolean | null

  @ApiProperty({ type: 'number', nullable: true, example: 60 })
  dailyActiveMinutesGoal: number | null
}
