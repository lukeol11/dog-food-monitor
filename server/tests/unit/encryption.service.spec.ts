import { ConfigService } from '@nestjs/config'
import { randomBytes } from 'node:crypto'
import { EncryptionService } from '../../src/crypto/encryption.service.js'

const createService = (key = randomBytes(32).toString('base64')) =>
  new EncryptionService(new ConfigService({ ENCRYPTION_KEY: key }))

describe('EncryptionService', () => {
  it('decrypts what it encrypts', () => {
    const service = createService()
    expect(service.decrypt(service.encrypt('tractive-password'))).toBe('tractive-password')
  })

  it('never stores the plaintext and produces a different value each time', () => {
    const service = createService()
    const first = service.encrypt('tractive-password')
    const second = service.encrypt('tractive-password')

    expect(first).not.toContain('tractive-password')
    expect(first).not.toBe(second)
    expect(first.startsWith('v1.')).toBe(true)
  })

  it('rejects a tampered value', () => {
    const service = createService()
    const [version, iv, tag, ciphertext] = service.encrypt('tractive-password').split('.')
    const tampered = [version, iv, tag, `${ciphertext!.slice(0, -2)}AA`].join('.')

    expect(() => service.decrypt(tampered)).toThrow(/unable to authenticate/)
  })

  it('cannot decrypt with a different key', () => {
    const encrypted = createService().encrypt('tractive-password')
    expect(() => createService().decrypt(encrypted)).toThrow(/unable to authenticate/)
  })

  it('rejects unsupported values', () => {
    expect(() => createService().decrypt('plain-text')).toThrow('Unsupported encrypted value')
  })

  it.each([
    ['too short', randomBytes(16).toString('base64')],
    ['missing', undefined],
  ])('refuses a key that is %s', (_, key) => {
    const service = new EncryptionService(new ConfigService(key ? { ENCRYPTION_KEY: key } : {}))
    expect(() => service.encrypt('x')).toThrow(/ENCRYPTION_KEY/)
  })
})
