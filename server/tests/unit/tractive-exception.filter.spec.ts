import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { toHttpException } from '../../src/api-clients/tractive/tractive-exception.filter.js'
import {
  TractiveApiError,
  TractiveCredentialsRejectedError,
  TractiveLoginBackoffError,
  TractiveLoginBlockedError,
  TractiveNotConnectedError,
  TractiveNotFoundError,
  TractiveValidationError,
} from '../../src/api-clients/tractive/tractive-http.js'

describe('toHttpException', () => {
  it.each([
    ['no connected account', new TractiveNotConnectedError('x'), ConflictException],
    ['a missing resource', new TractiveNotFoundError('Pet x not found'), NotFoundException],
    ['invalid input', new TractiveValidationError('bad'), BadRequestException],
    ['rejected credentials', new TractiveCredentialsRejectedError('no'), BadRequestException],
    [
      'a blocked login, even with a 403 status',
      new TractiveLoginBlockedError(403, 4002, 'Tractive rejected the login'),
      ServiceUnavailableException,
    ],
    [
      'paused logins',
      new TractiveLoginBackoffError(0, undefined, 'paused', new Date()),
      ServiceUnavailableException,
    ],
    ['a rejected token', new TractiveApiError(403, 8002, 'token invalid'), BadGatewayException],
    [
      'an outage',
      new TractiveApiError(0, undefined, 'Could not reach Tractive'),
      BadGatewayException,
    ],
  ])('turns %s into %O', (_, error, expected) => {
    expect(toHttpException(error)).toBeInstanceOf(expected)
  })

  it('keeps the Tractive message', () => {
    expect(toHttpException(new TractiveNotFoundError('Pet x not found')).message).toBe(
      'Pet x not found',
    )
  })

  it('points the user at the account endpoint when nothing is connected', () => {
    expect(toHttpException(new TractiveNotConnectedError('x')).message).toBe(
      'Connect a Tractive account first: PUT /users/tractive-account',
    )
  })
})
