import {
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Patch,
  Post,
  Query,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { AllowUnregistered } from '../auth/allow-unregistered.decorator.js'
import { CurrentIdentity, CurrentUser } from '../auth/current-user.decorator.js'
import type { User } from '../generated/prisma/client.js'
import { CreateUserDto, UpdateUserDto, UserDto, UserQueryDto } from './dto/user.dto.js'
import { UsersService, type FirebaseIdentity } from './users.service.js'

@ApiTags('users')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid Firebase ID token' })
@ApiForbiddenResponse({
  description: 'email does not match the signed-in account, or the account is not set up',
})
@ApiBadRequestResponse({ description: 'Missing or invalid email, or invalid body' })
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @AllowUnregistered()
  @ApiOkResponse({ type: UserDto })
  @ApiNotFoundResponse({ description: 'The signed-in account has not been set up yet' })
  get(@CurrentUser() user: User | undefined, @Query() _query: UserQueryDto): UserDto {
    if (!user) throw new NotFoundException('User not registered')
    return toUserDto(user)
  }

  @Post()
  @AllowUnregistered()
  @ApiCreatedResponse({ type: UserDto })
  @ApiConflictResponse({ description: 'The signed-in account is already set up' })
  async create(
    @CurrentIdentity() identity: FirebaseIdentity,
    @CurrentUser() user: User | undefined,
    @Query() _query: UserQueryDto,
    @Body() body: CreateUserDto,
  ): Promise<UserDto> {
    if (user) throw new ConflictException('User already registered')
    return toUserDto(await this.users.create(identity, body))
  }

  @Patch()
  @ApiOkResponse({ type: UserDto })
  async update(
    @CurrentUser() user: User,
    @Query() _query: UserQueryDto,
    @Body() body: UpdateUserDto,
  ): Promise<UserDto> {
    return toUserDto(await this.users.update(user.id, body))
  }
}

function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    firebaseUid: user.firebaseUid,
    email: user.email,
    name: user.name,
    timezone: user.timezone,
    createdAt: user.createdAt.toISOString(),
  }
}
