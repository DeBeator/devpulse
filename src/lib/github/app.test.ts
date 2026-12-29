import { describe, it, expect } from 'vitest'
import { generateKeyPairSync, createPrivateKey } from 'crypto'
import { normalizePrivateKey } from './app'

describe('normalizePrivateKey', () => {
  const { privateKey: realPem } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
  })

  it('parses quoted PEM with literal \\n escapes', () => {
    const quoted = `"${realPem.replace(/\n/g, '\\n')}"`
    const normalized = normalizePrivateKey(quoted)
    expect(() => createPrivateKey(normalized)).not.toThrow()
  })

  it('parses single-line PEM where newlines were converted to spaces', () => {
    const singleLine = realPem.replace(/\n/g, ' ')
    const normalized = normalizePrivateKey(singleLine)
    expect(() => createPrivateKey(normalized)).not.toThrow()
  })

  it('parses base64-encoded PEM', () => {
    const b64 = Buffer.from(realPem, 'utf-8').toString('base64')
    const normalized = normalizePrivateKey(b64)
    expect(() => createPrivateKey(normalized)).not.toThrow()
  })
})
