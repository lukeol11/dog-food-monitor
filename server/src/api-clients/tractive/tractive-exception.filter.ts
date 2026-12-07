import {
  ArgumentsHost,
  BadGatewayException,
  BadRequestException,
  Catch,
  ConflictException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { BaseExceptionFilter } from '@nestjs/core'
import {
  TractiveApiError,
  TractiveCredentialsRejectedError,
  TractiveLoginBackoffError,
  TractiveLoginBlockedError,
  TractiveNotConnectedError,
  TractiveNotFoundError,
  TractiveValidationError,
} from './tractive-http.js'

type TractiveError =
  | TractiveApiError
  | TractiveNotConnectedError
  | TractiveNotFoundError
  | TractiveValidationError
  | TractiveCredentialsRejectedError

@Catch(
  TractiveApiError,
  TractiveNotConnectedError,
  TractiveNotFoundError,
  TractiveValidationError,
  TractiveCredentialsRejectedError,
)
export class TractiveExceptionFilter extends BaseExceptionFilter {
  override catch(err: TractiveError, host: ArgumentsHost): void {
    super.catch(toHttpException(err), host)
  }
}

export function toHttpException(err: TractiveError): HttpException {
  if (err instanceof TractiveNotConnectedError) {
    return new ConflictException('Connect a Tractive account first: PUT /users/tractive-account')
  }
  if (err instanceof TractiveNotFoundError) return new NotFoundException(err.message)
  if (err instanceof TractiveValidationError || err instanceof TractiveCredentialsRejectedError) {
    return new BadRequestException(err.message)
  }
  if (err instanceof TractiveLoginBlockedError || err instanceof TractiveLoginBackoffError) {
    return new ServiceUnavailableException(err.message, { cause: err })
  }
  return new BadGatewayException(err.message, { cause: err })
}
