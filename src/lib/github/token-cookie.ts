import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'crypto'
import type { NextRequest, NextResponse } from 'next/server'

export const GITHUB_USER_TOKEN_COOKIE = 'devpulse_gh_user_token'
export const GITHUB_USER_REFRESH_COOKIE = 'devpulse_gh_user_refresh'

// Default lifetimes for GitHub App user-to-server tokens
export const DEFAULT_ACCESS_TOKEN_TTL_SECONDS = 8 * 60 * 60 // 8 hours
export const DEFAULT_REFRESH_TOKEN_TTL_SECONDS = 180 * 24 * 60 * 60 // 180 days
export const ACCESS_TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000 // refresh 5m before expiry

type CookiePurpose = 'access' | 'refresh'

interface EncryptedTokenPayload {
  uid: string
  token: string
  exp: number // epoch ms
}

export interface DecryptedTokenRecord {
  uid: string
  token: string
  exp: number
}

export interface RefreshedGitHubTokens {
  accessToken: string
  accessExpiresIn: number
  refreshToken: string
  refreshExpiresIn: number
}

export type RefreshResult =
  | { ok: true; tokens: RefreshedGitHubTokens }
  | { ok: false; reason: string }

function getEncryptionKey(): Buffer | null {
  const secret = process.env.TOKEN_COOKIE_SECRET?.trim()
  if (!secret || secret.length < 16) return null
  return createHash('sha256').update(secret, 'utf8').digest()
}

function makeAad(purpose: CookiePurpose, userId: string): Buffer {
  return Buffer.from(`devpulse-gh-${purpose}:${userId}`, 'utf8')
}

/**
 * Encrypt a GitHub token bound to a specific Supabase user ID using AES-256-GCM.
 * Never logs or persists the plaintext token.
 */
export function sealGitHubTokenCookie(
  userId: string,
  token: string,
  purpose: CookiePurpose,
  ttlSeconds: number,
  nowMs: number = Date.now()
): string | null {
  const key = getEncryptionKey()
  if (!key || !userId || !token.trim()) return null

  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(makeAad(purpose, userId))

  const payload: EncryptedTokenPayload = {
    uid: userId,
    token: token.trim(),
    exp: nowMs + Math.max(60, ttlSeconds) * 1000,
  }

  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8')
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const tag = cipher.getAuthTag()

  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`
}

/**
 * Decrypt and verify a GitHub token cookie for `expectedUserId`.
 * Returns `null` if missing, tampered, signed with a different key, or bound
 * to a different user ID.
 */
export function openGitHubTokenCookie(
  cookieValue: string | undefined | null,
  expectedUserId: string,
  purpose: CookiePurpose
): DecryptedTokenRecord | null {
  if (!cookieValue || !expectedUserId) return null
  const key = getEncryptionKey()
  if (!key) return null

  const parts = cookieValue.split('.')
  if (parts.length !== 4 || parts[0] !== 'v1') return null

  try {
    const iv = Buffer.from(parts[1], 'base64url')
    const tag = Buffer.from(parts[2], 'base64url')
    const ciphertext = Buffer.from(parts[3], 'base64url')
    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
      return null
    }

    const decipher = createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAAD(makeAad(purpose, expectedUserId))
    decipher.setAuthTag(tag)

    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ])
    const parsed = JSON.parse(
      decrypted.toString('utf8')
    ) as Partial<EncryptedTokenPayload>

    if (
      parsed.uid !== expectedUserId ||
      typeof parsed.token !== 'string' ||
      !parsed.token.trim() ||
      typeof parsed.exp !== 'number'
    ) {
      return null
    }

    return {
      uid: parsed.uid,
      token: parsed.token.trim(),
      exp: parsed.exp,
    }
  } catch {
    return null
  }
}

export function isTokenRecordExpiring(
  record: DecryptedTokenRecord | null,
  bufferMs: number = ACCESS_TOKEN_REFRESH_BUFFER_MS,
  nowMs: number = Date.now()
): boolean {
  if (!record) return true
  return record.exp <= nowMs + bufferMs
}

export function buildTokenCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeSeconds,
  }
}

export function setGitHubTokenCookies(
  response: NextResponse,
  userId: string,
  tokens: {
    accessToken?: string | null
    accessTtlSeconds?: number
    refreshToken?: string | null
    refreshTtlSeconds?: number
  }
): { accessCookie: string | null; refreshCookie: string | null } {
  const accessTtl = tokens.accessTtlSeconds ?? DEFAULT_ACCESS_TOKEN_TTL_SECONDS
  const refreshTtl =
    tokens.refreshTtlSeconds ?? DEFAULT_REFRESH_TOKEN_TTL_SECONDS

  let accessCookie: string | null = null
  let refreshCookie: string | null = null

  if (tokens.accessToken) {
    accessCookie = sealGitHubTokenCookie(
      userId,
      tokens.accessToken,
      'access',
      accessTtl
    )
    if (accessCookie) {
      response.cookies.set(
        GITHUB_USER_TOKEN_COOKIE,
        accessCookie,
        buildTokenCookieOptions(accessTtl)
      )
    }
  }

  if (tokens.refreshToken) {
    refreshCookie = sealGitHubTokenCookie(
      userId,
      tokens.refreshToken,
      'refresh',
      refreshTtl
    )
    if (refreshCookie) {
      response.cookies.set(
        GITHUB_USER_REFRESH_COOKIE,
        refreshCookie,
        buildTokenCookieOptions(refreshTtl)
      )
    }
  }

  return { accessCookie, refreshCookie }
}

export function clearGitHubTokenCookies(response: NextResponse): void {
  response.cookies.delete(GITHUB_USER_TOKEN_COOKIE)
  response.cookies.delete(GITHUB_USER_REFRESH_COOKIE)
}

/**
 * Exchange a GitHub App user-to-server refresh token for a fresh access/refresh
 * token pair using GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.
 */
export async function refreshGitHubUserToken(
  refreshToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<RefreshResult> {
  const clientId = process.env.GITHUB_CLIENT_ID?.trim()
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim()

  if (!clientId || !clientSecret) {
    return {
      ok: false,
      reason: 'GITHUB_CLIENT_ID or GITHUB_CLIENT_SECRET not configured',
    }
  }

  if (!refreshToken.trim()) {
    return { ok: false, reason: 'Missing refresh token' }
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'refresh_token',
    refresh_token: refreshToken.trim(),
  })

  try {
    const res = await fetchImpl('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'DevPulse/1.0',
      },
      body: body.toString(),
      cache: 'no-store',
    })

    if (!res.ok) {
      return { ok: false, reason: `GitHub token refresh HTTP ${res.status}` }
    }

    const data = (await res.json()) as {
      access_token?: string
      expires_in?: number
      refresh_token?: string
      refresh_token_expires_in?: number
      error?: string
      error_description?: string
    }

    if (data.error || !data.access_token) {
      return {
        ok: false,
        reason: data.error_description || data.error || 'Token refresh rejected',
      }
    }

    return {
      ok: true,
      tokens: {
        accessToken: data.access_token,
        accessExpiresIn:
          typeof data.expires_in === 'number' && data.expires_in > 0
            ? data.expires_in
            : DEFAULT_ACCESS_TOKEN_TTL_SECONDS,
        refreshToken: data.refresh_token || refreshToken.trim(),
        refreshExpiresIn:
          typeof data.refresh_token_expires_in === 'number' &&
          data.refresh_token_expires_in > 0
            ? data.refresh_token_expires_in
            : DEFAULT_REFRESH_TOKEN_TTL_SECONDS,
      },
    }
  } catch {
    return { ok: false, reason: 'Network error refreshing GitHub token' }
  }
}

/**
 * Read the user's current GitHub access token from the encrypted cookie
 * (always preferred over a potentially stale Supabase `provider_token`),
 * falling back to `sessionProviderToken` only when no valid cookie exists.
 */
export function readGitHubAccessTokenFromCookies(
  cookies: { get(name: string): { value: string } | undefined },
  userId: string,
  sessionProviderToken?: string | null,
  nowMs: number = Date.now()
): string | null {
  const accessRecord = openGitHubTokenCookie(
    cookies.get(GITHUB_USER_TOKEN_COOKIE)?.value,
    userId,
    'access'
  )

  if (accessRecord && accessRecord.exp > nowMs) {
    return accessRecord.token
  }

  if (sessionProviderToken && sessionProviderToken.trim()) {
    return sessionProviderToken.trim()
  }

  return null
}

/**
 * Attempt to refresh the user's GitHub token using the encrypted refresh cookie
 * on a NextRequest. Returns the fresh token pair if refreshed, or null on failure.
 */
export async function tryRefreshRequestGitHubToken(
  request: NextRequest,
  userId: string,
  fetchImpl: typeof fetch = fetch
): Promise<RefreshedGitHubTokens | null> {
  const refreshRecord = openGitHubTokenCookie(
    request.cookies.get(GITHUB_USER_REFRESH_COOKIE)?.value,
    userId,
    'refresh'
  )

  if (!refreshRecord || refreshRecord.exp <= Date.now()) {
    return null
  }

  const refreshed = await refreshGitHubUserToken(refreshRecord.token, fetchImpl)
  if (!refreshed.ok) {
    return null
  }

  return refreshed.tokens
}
