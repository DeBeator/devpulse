export const MAX_SNOOZE_DAYS = 365
export const MAX_SNOOZE_REASON_LENGTH = 300

export type SnoozeValidationResult =
  | { ok: true; snoozedUntil: string; snoozeReason: string }
  | { ok: false; error: string }

/**
 * Validate a task snooze request: requires a non-empty reason and a future date
 * (YYYY-MM-DD or ISO timestamp) within MAX_SNOOZE_DAYS.
 */
export function validateTaskSnooze(
  snoozedUntilInput: unknown,
  snoozeReasonInput: unknown,
  now: Date = new Date()
): SnoozeValidationResult {
  if (typeof snoozeReasonInput !== 'string') {
    return { ok: false, error: 'A snooze reason is required.' }
  }
  const snoozeReason = snoozeReasonInput.trim().replace(/\s+/g, ' ')
  if (!snoozeReason) {
    return { ok: false, error: 'A snooze reason is required.' }
  }
  if (snoozeReason.length > MAX_SNOOZE_REASON_LENGTH) {
    return {
      ok: false,
      error: `Snooze reason must be ${MAX_SNOOZE_REASON_LENGTH} characters or fewer.`,
    }
  }

  if (typeof snoozedUntilInput !== 'string' || !snoozedUntilInput.trim()) {
    return { ok: false, error: 'A snooze-until date is required.' }
  }

  const rawDate = snoozedUntilInput.trim()
  // If YYYY-MM-DD is provided, normalize to end of that UTC day (23:59:59Z)
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? new Date(`${rawDate}T23:59:59.000Z`)
    : new Date(rawDate)

  if (Number.isNaN(parsed.getTime())) {
    return { ok: false, error: 'Invalid snooze date.' }
  }

  if (parsed.getTime() <= now.getTime()) {
    return { ok: false, error: 'Snooze date must be in the future.' }
  }

  const maxFutureMs = now.getTime() + MAX_SNOOZE_DAYS * 24 * 60 * 60 * 1000
  if (parsed.getTime() > maxFutureMs) {
    return {
      ok: false,
      error: `Tasks can be snoozed for at most ${MAX_SNOOZE_DAYS} days.`,
    }
  }

  return {
    ok: true,
    snoozedUntil: parsed.toISOString(),
    snoozeReason,
  }
}

/**
 * Returns true if a task's snooze is currently expired and should be reopened.
 */
export function isSnoozeExpired(
  status: string,
  snoozedUntil: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (status !== 'snoozed') return false
  if (!snoozedUntil) return true
  const parsed = new Date(snoozedUntil)
  if (Number.isNaN(parsed.getTime())) return true
  return parsed.getTime() <= now.getTime()
}
