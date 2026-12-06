import { Injectable } from '@nestjs/common'
import { FetchHealthIndicator } from '@nestjs/terminus'

const FIREBASE_TOKEN_SIGNING_KEYS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'

@Injectable()
export class FirebaseHealthIndicator {
  constructor(private readonly fetchHealth: FetchHealthIndicator) {}

  checkAuth() {
    return this.fetchHealth
      .pingCheck('firebase-auth', FIREBASE_TOKEN_SIGNING_KEYS_URL, {
        method: 'HEAD',
        verify: (res) => res.status < 500,
      })
      .withTimeout('3s')
      .cacheFor('30s')
  }
}
