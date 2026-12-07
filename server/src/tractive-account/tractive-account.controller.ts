import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Put, Query } from '@nestjs/common'
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { CurrentUser } from '../auth/current-user.decorator.js'
import type { User } from '../generated/prisma/client.js'
import { UserQueryDto } from '../users/dto/user.dto.js'
import { ConnectTractiveAccountDto, TractiveAccountDto } from './dto/tractive-account.dto.js'
import { TractiveAccountService } from './tractive-account.service.js'

@ApiTags('users')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid Firebase ID token' })
@ApiForbiddenResponse({ description: 'email does not match the signed-in account' })
@ApiBadRequestResponse({ description: 'Missing or invalid email, or invalid body' })
@Controller('users/tractive-account')
export class TractiveAccountController {
  constructor(private readonly account: TractiveAccountService) {}

  @Get()
  @ApiOkResponse({ type: TractiveAccountDto })
  get(@CurrentUser() user: User, @Query() _query: UserQueryDto): Promise<TractiveAccountDto> {
    return this.account.get(user)
  }

  @Put()
  @ApiOkResponse({ type: TractiveAccountDto })
  @ApiBadGatewayResponse({ description: 'Tractive request failed' })
  connect(
    @CurrentUser() user: User,
    @Query() _query: UserQueryDto,
    @Body() body: ConnectTractiveAccountDto,
  ): Promise<TractiveAccountDto> {
    return this.account.connect(user, body)
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Tractive account disconnected' })
  disconnect(@CurrentUser() user: User, @Query() _query: UserQueryDto): Promise<void> {
    return this.account.disconnect(user)
  }
}
