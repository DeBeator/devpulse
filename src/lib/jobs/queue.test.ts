import { describe, it, expect } from 'vitest'
import { computeBackoffSeconds, extractRateLimitReset } from './queue'

describe('job queue helpers', () => {
  it('computes exponential backoff capped at 1 hour', () => {
    expect(computeBackoffSeconds(1)).toBe(30)
    expect(computeBackoffSeconds(2)).toBe(60)
    expect(computeBackoffSeconds(3)).toBe(120)
    expect(computeBackoffSeconds(4)).toBe(240)
    expect(computeBackoffSeconds(10)).toBe(3600)
  })

  it('extracts GitHub rate limit reset timestamp on 403/429 with 0 remaining', () => {
    expect(
      extractRateLimitReset({
        status: 403,
        response: {
          headers: {
            'x-ratelimit-remaining': '0',
            'x-ratelimit-reset': '1799999999',
          },
        },
      })
    ).toBe(1799999999)

    expect(extractRateLimitReset({ status: 500 })).toBeNull()
  })
})
