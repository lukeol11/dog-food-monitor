import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const VERSION = 'v1'
const KEY_BYTES = 32
const IV_BYTES = 12

@Injectable()
export class EncryptionService {
  private key?: Buffer

  constructor(private readonly config: ConfigService) {}

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_BYTES)
    const cipher = createCipheriv(ALGORITHM, this.getKey(), iv)
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
    return [VERSION, iv, cipher.getAuthTag(), ciphertext]
      .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
      .join('.')
  }

  decrypt(encrypted: string): string {
    const [version, iv, authTag, ciphertext] = encrypted.split('.')
    if (version !== VERSION || !iv || !authTag || ciphertext === undefined) {
      throw new Error('Unsupported encrypted value')
    }
    const decipher = createDecipheriv(ALGORITHM, this.getKey(), Buffer.from(iv, 'base64url'))
    decipher.setAuthTag(Buffer.from(authTag, 'base64url'))
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8')
  }

  private getKey(): Buffer {
    if (!this.key) {
      const key = Buffer.from(this.config.getOrThrow<string>('ENCRYPTION_KEY'), 'base64')
      if (key.length !== KEY_BYTES) {
        throw new Error(`ENCRYPTION_KEY must be ${KEY_BYTES} bytes, base64-encoded`)
      }
      this.key = key
    }
    return this.key
  }
}
