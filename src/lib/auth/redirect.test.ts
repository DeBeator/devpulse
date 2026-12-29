import { describe, it, expect } from 'vitest'
import { sanitizeRedirectPath } from './redirect'

describe('sanitizeRedirectPath', () => {
  it('allows valid same-origin paths', () => {
    expect(sanitizeRedirectPath('/dashboard')).toBe('/dashboard')
    expect(sanitizeRedirectPath('/repositories?tab=connected')).toBe('/repositories?tab=connected')
    expect(sanitizeRedirectPath('/dashboard/123#security')).toBe('/dashboard/123#security')
  })

  it('rejects protocol-relative URLs, external URLs, and backslashes', () => {
    expect(sanitizeRedirectPath('//evil.com')).toBe('/dashboard')
    expect(sanitizeRedirectPath('///evil.com')).toBe('/dashboard')
    expect(sanitizeRedirectPath('https://evil.com/phish')).toBe('/dashboard')
    expect(sanitizeRedirectPath('/\\evil.com')).toBe('/dashboard')
    expect(sanitizeRedirectPath('\\\\evil.com')).toBe('/dashboard')
    expect(sanitizeRedirectPath('javascript:alert(1)')).toBe('/dashboard')
  })

  it('falls back on null, empty, or control characters', () => {
    expect(sanitizeRedirectPath(null)).toBe('/dashboard')
    expect(sanitizeRedirectPath(undefined)).toBe('/dashboard')
    expect(sanitizeRedirectPath('')).toBe('/dashboard')
    expect(sanitizeRedirectPath('/dashboard\r\nSet-Cookie: x=1')).toBe('/dashboard')
  })
})
