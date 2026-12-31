/**
 * Feature flag for weekly email digests.
 * Off by default; must be explicitly set to "true" to enable.
 */
export function isEmailDigestEnabled(): boolean {
  return process.env.ENABLE_EMAIL_DIGEST === 'true'
}
