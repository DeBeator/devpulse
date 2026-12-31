import { describe, expect, it } from 'vitest'
import { isSnoozeExpired, validateTaskSnooze } from './snooze'

describe('task snooze validation', () => {
  const now = new Date('2026-12-31T12:00:00.000Z')

  it('accepts a valid future YYYY-MM-DD date and reason', () => {
    const res = validateTaskSnooze('2027-01-10', 'Waiting on client approval', now)
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.snoozedUntil).toBe('2027-01-10T23:59:59.000Z')
      expect(res.snoozeReason).toBe('Waiting on client approval')
    }
  })

  it('rejects missing reason, past date, invalid date, and >365 days', () => {
    expect(validateTaskSnooze('2027-01-10', '   ', now).ok).toBe(false)
    expect(validateTaskSnooze('2026-12-30', 'Past date', now).ok).toBe(false)
    expect(validateTaskSnooze('not-a-date', 'Bad date', now).ok).toBe(false)
    expect(validateTaskSnooze('2028-06-01', 'Too far ahead', now).ok).toBe(false)
    expect(validateTaskSnooze('2027-01-10', 'x'.repeat(301), now).ok).toBe(false)
  })

  it('detects expired snoozes accurately', () => {
    expect(isSnoozeExpired('open', '2026-12-01T00:00:00.000Z', now)).toBe(false)
    expect(isSnoozeExpired('snoozed', '2027-01-05T00:00:00.000Z', now)).toBe(false)
    expect(isSnoozeExpired('snoozed', '2026-12-31T11:59:59.000Z', now)).toBe(true)
    expect(isSnoozeExpired('snoozed', null, now)).toBe(true)
  })
})
