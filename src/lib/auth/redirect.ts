/**
 * Validate a post-auth redirect target so it can only point to a same-origin path.
 * Accepts paths starting with a single `/` and rejects `//`, backslashes,
 * protocol prefixes, or control characters.
 */
export function sanitizeRedirectPath(
  next: string | null | undefined,
  fallback = '/dashboard'
): string {
  if (!next || typeof next !== 'string') return fallback

  const trimmed = next.trim()
  if (!trimmed.startsWith('/')) return fallback
  if (trimmed.startsWith('//')) return fallback
  if (trimmed.includes('\\')) return fallback
  // Reject control characters (newlines, tabs, null bytes)
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return fallback

  try {
    const parsed = new URL(trimmed, 'https://devpulse.local')
    if (parsed.origin !== 'https://devpulse.local') return fallback
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return fallback
  }
}
