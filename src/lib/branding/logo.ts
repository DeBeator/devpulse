export const MAX_LOGO_BYTES = 200 * 1024 // 200 KB

export const ALLOWED_LOGO_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
])

export type ValidLogoResult =
  | { ok: true; mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; dataUrl: string; byteLength: number }
  | { ok: false; error: string }

/**
 * Detect raster image format strictly from magic bytes (never trusting file
 * extension or Content-Type alone). SVG/HTML/GIF/scripts are always rejected.
 */
export function detectSafeImageMime(
  bytes: Uint8Array
): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (bytes.length < 12) return null

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png'
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }

  return null
}

/**
 * Validate a business logo image buffer for size and safe raster format.
 */
export function validateBusinessLogo(
  bytes: Uint8Array,
  declaredMimeType?: string
): ValidLogoResult {
  if (bytes.length === 0) {
    return { ok: false, error: 'Image file is empty.' }
  }

  if (bytes.length > MAX_LOGO_BYTES) {
    return {
      ok: false,
      error: `Logo must be ${Math.round(MAX_LOGO_BYTES / 1024)}KB or smaller.`,
    }
  }

  if (
    declaredMimeType &&
    declaredMimeType.trim() !== '' &&
    !ALLOWED_LOGO_MIME_TYPES.has(declaredMimeType.toLowerCase())
  ) {
    return {
      ok: false,
      error: 'Only PNG, JPEG, and WebP images are supported (no SVG).',
    }
  }

  const detected = detectSafeImageMime(bytes)
  if (!detected) {
    return {
      ok: false,
      error: 'File content is not a valid PNG, JPEG, or WebP image.',
    }
  }

  const base64 = Buffer.from(bytes).toString('base64')
  return {
    ok: true,
    mimeType: detected,
    dataUrl: `data:${detected};base64,${base64}`,
    byteLength: bytes.length,
  }
}

export function sanitizeBusinessName(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const trimmed = input.trim().replace(/\s+/g, ' ').slice(0, 100)
  return trimmed.length > 0 ? trimmed : null
}

export function sanitizeReportExpiryDays(input: unknown): number | null {
  const num = typeof input === 'number' ? input : Number(input)
  if (!Number.isInteger(num) || num < 1 || num > 90) return null
  return num
}

export interface ReportBranding {
  businessName: string | null
  businessLogoDataUrl: string | null
}

const SAFE_LOGO_DATA_URL_RE =
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/
const MAX_LOGO_DATA_URL_LENGTH = Math.ceil((MAX_LOGO_BYTES * 4) / 3) + 64

/**
 * Strictly validates a stored logo URL before rendering in an <img> tag.
 * Rejects SVG, HTML, javascript:, external URLs, or oversized payloads.
 */
export function getSafeLogoDataUrl(
  url: string | null | undefined
): string | null {
  if (typeof url !== 'string') return null
  if (url.length === 0 || url.length > MAX_LOGO_DATA_URL_LENGTH) return null
  if (!SAFE_LOGO_DATA_URL_RE.test(url)) return null
  return url
}
