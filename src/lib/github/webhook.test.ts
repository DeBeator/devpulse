import { describe, it, expect } from 'vitest'
import { createHmac } from 'crypto'
import { verifyWebhookSignature } from './webhook'

describe('verifyWebhookSignature', () => {
  const secret = 'test-webhook-secret-123'
  const payload = JSON.stringify({ action: 'opened', repository: { id: 1 } })

  function sign(body: string, key: string): string {
    return `sha256=${createHmac('sha256', key).update(body, 'utf-8').digest('hex')}`
  }

  it('accepts a valid HMAC-SHA256 signature', () => {
    const sig = sign(payload, secret)
    expect(verifyWebhookSignature(payload, sig, secret)).toBe(true)
  })

  it('rejects an invalid signature or wrong secret', () => {
    expect(verifyWebhookSignature(payload, sign(payload, 'wrong-secret'), secret)).toBe(false)
    expect(verifyWebhookSignature(payload + ' ', sign(payload, secret), secret)).toBe(false)
    expect(verifyWebhookSignature(payload, 'sha256=deadbeef', secret)).toBe(false)
    expect(verifyWebhookSignature(payload, null, secret)).toBe(false)
  })
})
