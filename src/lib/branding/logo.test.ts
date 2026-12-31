import { describe, expect, it } from 'vitest'
import {
  getSafeLogoDataUrl,
  MAX_LOGO_BYTES,
  sanitizeBusinessName,
  sanitizeReportExpiryDays,
  validateBusinessLogo,
} from './logo'

describe('business logo validation', () => {
  it('accepts valid PNG, JPEG, and WebP magic bytes', () => {
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ])
    const jpeg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ])
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ])

    const pngRes = validateBusinessLogo(png, 'image/png')
    expect(pngRes.ok).toBe(true)
    if (pngRes.ok) {
      expect(pngRes.mimeType).toBe('image/png')
      expect(pngRes.dataUrl.startsWith('data:image/png;base64,')).toBe(true)
    }

    const jpgRes = validateBusinessLogo(jpeg, 'image/jpeg')
    expect(jpgRes.ok).toBe(true)
    if (jpgRes.ok) expect(jpgRes.mimeType).toBe('image/jpeg')

    const webpRes = validateBusinessLogo(webp, 'image/webp')
    expect(webpRes.ok).toBe(true)
    if (webpRes.ok) expect(webpRes.mimeType).toBe('image/webp')
  })

  it('rejects SVG, spoofed MIME types, GIF, empty, and oversized files', () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')
    expect(validateBusinessLogo(svg, 'image/svg+xml').ok).toBe(false)
    // Spoofed PNG Content-Type with SVG bytes must still be rejected
    expect(validateBusinessLogo(svg, 'image/png').ok).toBe(false)

    const gif = new TextEncoder().encode('GIF89a0123456789')
    expect(validateBusinessLogo(gif, 'image/gif').ok).toBe(false)

    expect(validateBusinessLogo(new Uint8Array([]), 'image/png').ok).toBe(false)

    const oversized = new Uint8Array(MAX_LOGO_BYTES + 1)
    oversized.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    expect(validateBusinessLogo(oversized, 'image/png').ok).toBe(false)
  })

  it('sanitizes business name and report expiry days', () => {
    expect(sanitizeBusinessName('  Northstar   Studio  ')).toBe('Northstar Studio')
    expect(sanitizeBusinessName('   ')).toBeNull()
    expect(sanitizeBusinessName('a'.repeat(150))?.length).toBe(100)

    expect(sanitizeReportExpiryDays(14)).toBe(14)
    expect(sanitizeReportExpiryDays(1)).toBe(1)
    expect(sanitizeReportExpiryDays(90)).toBe(90)
    expect(sanitizeReportExpiryDays(0)).toBeNull()
    expect(sanitizeReportExpiryDays(91)).toBeNull()
    expect(sanitizeReportExpiryDays(14.5)).toBeNull()
    expect(sanitizeReportExpiryDays('abc')).toBeNull()
  })

  it('rejects non-image data URLs when rendering a logo', () => {
    expect(getSafeLogoDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(
      'data:image/png;base64,iVBORw0KGgo='
    )
    expect(getSafeLogoDataUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe(
      'data:image/jpeg;base64,/9j/4AAQ'
    )
    expect(getSafeLogoDataUrl('data:image/webp;base64,UklGRg==')).toBe(
      'data:image/webp;base64,UklGRg=='
    )

    expect(
      getSafeLogoDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')
    ).toBeNull()
    expect(
      getSafeLogoDataUrl('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==')
    ).toBeNull()
    expect(getSafeLogoDataUrl('javascript:alert(1)')).toBeNull()
    expect(getSafeLogoDataUrl('https://evil.example/logo.png')).toBeNull()
    expect(getSafeLogoDataUrl('')).toBeNull()
    expect(getSafeLogoDataUrl(null)).toBeNull()
  })
})
