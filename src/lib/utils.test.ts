import { describe, it, expect } from 'vitest'
import { formatUtcDate, formatUtcDateTime } from './utils'

describe('UTC date formatting (hydration-safe)', () => {
  it('formats timestamps deterministically in UTC', () => {
    expect(formatUtcDateTime('2026-12-29T23:28:07.890Z')).toBe('2026-12-29 23:28 UTC')
    expect(formatUtcDate('2026-12-29T23:28:07.890Z')).toBe('Dec 29, 2026')
  })

  it('handles invalid dates gracefully without throwing', () => {
    expect(formatUtcDateTime('not-a-date')).toBe('Unknown date')
    expect(formatUtcDate('')).toBe('Unknown date')
  })
})
