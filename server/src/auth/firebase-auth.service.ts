import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { getApp, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth'

const APP_NAME = 'dog-food-monitor'

@Injectable()
export class FirebaseAuthService {
  constructor(private readonly config: ConfigService) {}

  verifyIdToken(idToken: string): Promise<DecodedIdToken> {
    const app = getApps().some((a) => a.name === APP_NAME)
      ? getApp(APP_NAME)
      : initializeApp(
          { projectId: this.config.getOrThrow<string>('FIREBASE_PROJECT_ID') },
          APP_NAME,
        )
    return getAuth(app).verifyIdToken(idToken)
  }
}
