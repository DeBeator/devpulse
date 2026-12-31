import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import {
  GITHUB_USER_REFRESH_COOKIE,
  GITHUB_USER_TOKEN_COOKIE,
  openGitHubTokenCookie,
  readGitHubAccessTokenFromCookies,
  refreshGitHubUserToken,
  sealGitHubTokenCookie,
} from './token-cookie'

const mockGetUser = vi.fn()
const mockGetSession = vi.fn()
const mockSignOut = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
      getSession: mockGetSession,
      signOut: mockSignOut,
    },
  })),
}))

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}))

vi.mock('@/lib/github/app', () => ({
  isGitHubAppConfigured: () => true,
  getGitHubAppInstallUrl: () => 'https://github.com/apps/devpulse/installations/new',
}))

import { GET as listReposHandler } from '@/app/api/github/repositories/route'
import { POST as signOutHandler } from '@/app/auth/signout/route'
import { proxy } from '@/proxy'

describe('Encrypted GitHub user token cookies & refresh flow', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    vi.restoreAllMocks()
    process.env = {
      ...originalEnv,
      TOKEN_COOKIE_SECRET: 'super-secret-32-byte-token-cookie-key',
      GITHUB_CLIENT_ID: 'Iv1.test_client_id',
      GITHUB_CLIENT_SECRET: 'test_client_secret',
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
    }
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'user-a' } },
      error: null,
    })
    mockGetSession.mockResolvedValue({
      data: { session: { provider_token: null } },
      error: null,
    })
    mockSignOut.mockResolvedValue({ error: null })
  })

  afterEach(() => {
    process.env = originalEnv
  })

  it('encrypts tokens bound to the user ID and rejects another user’s cookie', () => {
    const sealed = sealGitHubTokenCookie('user-a', 'ghu_secret_token_a', 'access', 3600)
    expect(sealed).toBeTruthy()
    expect(sealed).not.toContain('ghu_secret_token_a')

    // Owner can decrypt
    const openedA = openGitHubTokenCookie(sealed, 'user-a', 'access')
    expect(openedA?.token).toBe('ghu_secret_token_a')
    expect(openedA?.uid).toBe('user-a')

    // Another user cannot decrypt User A's cookie
    const openedB = openGitHubTokenCookie(sealed, 'user-b', 'access')
    expect(openedB).toBeNull()

    // Wrong cookie purpose (access vs refresh) is also rejected
    expect(openGitHubTokenCookie(sealed, 'user-a', 'refresh')).toBeNull()

    // Plaintext or tampered cookies are rejected
    expect(openGitHubTokenCookie('ghu_secret_token_a', 'user-a', 'access')).toBeNull()
    expect(openGitHubTokenCookie(`${sealed}x`, 'user-a', 'access')).toBeNull()
  })

  it('prefers a valid encrypted cookie over a stale Supabase provider_token', () => {
    const newerCookie = sealGitHubTokenCookie('user-a', 'ghu_refreshed_token', 'access', 3600)!
    const req = new NextRequest('http://localhost:3000/dashboard', {
      headers: { cookie: `${GITHUB_USER_TOKEN_COOKIE}=${newerCookie}` },
    })

    const resolved = readGitHubAccessTokenFromCookies(
      req.cookies,
      'user-a',
      'ghu_stale_supabase_provider_token'
    )
    expect(resolved).toBe('ghu_refreshed_token')

    // If User B replays User A's cookie, User B does NOT get User A's token
    const resolvedForB = readGitHubAccessTokenFromCookies(
      req.cookies,
      'user-b',
      null
    )
    expect(resolvedForB).toBeNull()
  })

  it('refreshes an expiring token in proxy.ts and sets new encrypted cookies', async () => {
    const expiredAccess = sealGitHubTokenCookie(
      'user-a',
      'ghu_old_access',
      'access',
      60,
      Date.now() - 120_000
    )!
    const validRefresh = sealGitHubTokenCookie(
      'user-a',
      'ghr_valid_refresh',
      'refresh',
      86400
    )!

    const fetchMock = vi.fn(async (url: string | URL) => {
      if (String(url) === 'https://github.com/login/oauth/access_token') {
        return new Response(
          JSON.stringify({
            access_token: 'ghu_fresh_access',
            expires_in: 28800,
            refresh_token: 'ghr_fresh_refresh',
            refresh_token_expires_in: 15552000,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      return new Response('Unexpected', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const req = new NextRequest('http://localhost:3000/dashboard/repo-1', {
      headers: {
        cookie: `${GITHUB_USER_TOKEN_COOKIE}=${expiredAccess}; ${GITHUB_USER_REFRESH_COOKIE}=${validRefresh}`,
      },
    })

    const res = await proxy(req)
    expect(res.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const setAccess = res.cookies.get(GITHUB_USER_TOKEN_COOKIE)?.value
    const setRefresh = res.cookies.get(GITHUB_USER_REFRESH_COOKIE)?.value
    expect(openGitHubTokenCookie(setAccess, 'user-a', 'access')?.token).toBe('ghu_fresh_access')
    expect(openGitHubTokenCookie(setRefresh, 'user-a', 'refresh')?.token).toBe('ghr_fresh_refresh')
  })

  it('does not clear cookies in proxy.ts when refresh fails', async () => {
    const expiredAccess = sealGitHubTokenCookie(
      'user-a',
      'ghu_old_access',
      'access',
      60,
      Date.now() - 120_000
    )!
    const deadRefresh = sealGitHubTokenCookie(
      'user-a',
      'ghr_revoked_refresh',
      'refresh',
      86400
    )!

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            error: 'bad_refresh_token',
            error_description: 'The refresh token passed is incorrect or expired.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
    )

    const req = new NextRequest('http://localhost:3000/dashboard/repo-1', {
      headers: {
        cookie: `${GITHUB_USER_TOKEN_COOKIE}=${expiredAccess}; ${GITHUB_USER_REFRESH_COOKIE}=${deadRefresh}`,
      },
    })

    const res = await proxy(req)
    expect(res.status).toBe(200)
    expect(res.cookies.get(GITHUB_USER_TOKEN_COOKIE)).toBeUndefined()
    expect(res.cookies.get(GITHUB_USER_REFRESH_COOKIE)).toBeUndefined()
  })

  it('handles two concurrent refreshes using one refresh token without wiping the winner’s new cookies', async () => {
    const expiredAccess = sealGitHubTokenCookie(
      'user-a',
      'ghu_expired_access',
      'access',
      60,
      Date.now() - 120_000
    )!
    const singleUseRefresh = sealGitHubTokenCookie(
      'user-a',
      'ghr_single_use',
      'refresh',
      86400
    )!

    let refreshCallCount = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        if (String(url) === 'https://github.com/login/oauth/access_token') {
          refreshCallCount++
          if (refreshCallCount === 1) {
            return new Response(
              JSON.stringify({
                access_token: 'ghu_winner_access',
                expires_in: 28800,
                refresh_token: 'ghr_winner_refresh',
                refresh_token_expires_in: 15552000,
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            )
          }
          // Second concurrent request sees the rotated single-use token rejected
          return new Response(
            JSON.stringify({
              error: 'bad_refresh_token',
              error_description: 'The refresh token passed is incorrect or expired.',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        }
        return new Response('Unexpected', { status: 404 })
      })
    )

    const cookieHeader = `${GITHUB_USER_TOKEN_COOKIE}=${expiredAccess}; ${GITHUB_USER_REFRESH_COOKIE}=${singleUseRefresh}`
    const [res1, res2] = await Promise.all([
      proxy(
        new NextRequest('http://localhost:3000/dashboard/repo-1', {
          headers: { cookie: cookieHeader },
        })
      ),
      proxy(
        new NextRequest('http://localhost:3000/dashboard/repo-1?tab=security', {
          headers: { cookie: cookieHeader },
        })
      ),
    ])

    expect(refreshCallCount).toBe(2)

    // Winner sets the fresh encrypted access and refresh cookies
    const winnerAccess = res1.cookies.get(GITHUB_USER_TOKEN_COOKIE)?.value
    const winnerRefresh = res1.cookies.get(GITHUB_USER_REFRESH_COOKIE)?.value
    expect(openGitHubTokenCookie(winnerAccess, 'user-a', 'access')?.token).toBe(
      'ghu_winner_access'
    )
    expect(openGitHubTokenCookie(winnerRefresh, 'user-a', 'refresh')?.token).toBe(
      'ghr_winner_refresh'
    )

    // Loser must NOT emit cookie deletions that would overwrite the winner's cookies
    expect(res2.cookies.get(GITHUB_USER_TOKEN_COOKIE)).toBeUndefined()
    expect(res2.cookies.get(GITHUB_USER_REFRESH_COOKIE)).toBeUndefined()

    // Subsequent request with the winner's surviving cookies reads the fresh token
    const nextReq = new NextRequest('http://localhost:3000/dashboard/repo-1', {
      headers: {
        cookie: `${GITHUB_USER_TOKEN_COOKIE}=${winnerAccess}; ${GITHUB_USER_REFRESH_COOKIE}=${winnerRefresh}`,
      },
    })
    expect(
      readGitHubAccessTokenFromCookies(nextReq.cookies, 'user-a', null)
    ).toBe('ghu_winner_access')
  })

  it('refreshes on demand in /api/github/repositories when access token returns 401, and asks for sign-in only if refresh fails', async () => {
    const staleAccess = sealGitHubTokenCookie('user-a', 'ghu_revoked_early', 'access', 3600)!
    const validRefresh = sealGitHubTokenCookie('user-a', 'ghr_valid_refresh', 'refresh', 86400)!

    // 1. Successful refresh path
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        const href = String(url)
        if (href === 'https://github.com/login/oauth/access_token') {
          return new Response(
            JSON.stringify({
              access_token: 'ghu_new_access',
              expires_in: 28800,
              refresh_token: 'ghr_new_refresh',
              refresh_token_expires_in: 15552000,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        }
        const authHeader = (init?.headers as Record<string, string>)?.Authorization
        if (authHeader === 'Bearer ghu_revoked_early') {
          return new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 })
        }
        if (href.startsWith('https://api.github.com/user/installations?')) {
          return new Response(JSON.stringify({ installations: [] }), { status: 200 })
        }
        return new Response('Not found', { status: 404 })
      })
    )

    const okReq = new NextRequest('http://localhost:3000/api/github/repositories', {
      headers: {
        cookie: `${GITHUB_USER_TOKEN_COOKIE}=${staleAccess}; ${GITHUB_USER_REFRESH_COOKIE}=${validRefresh}`,
      },
    })
    const okRes = await listReposHandler(okReq)
    expect(okRes.status).toBe(200)
    expect(
      openGitHubTokenCookie(
        okRes.cookies.get(GITHUB_USER_TOKEN_COOKIE)?.value,
        'user-a',
        'access'
      )?.token
    ).toBe('ghu_new_access')

    // 2. Failed refresh path -> 401 reauth_required
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        if (String(url) === 'https://github.com/login/oauth/access_token') {
          return new Response(
            JSON.stringify({ error: 'bad_refresh_token' }),
            { status: 200 }
          )
        }
        return new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 })
      })
    )

    const failReq = new NextRequest('http://localhost:3000/api/github/repositories', {
      headers: {
        cookie: `${GITHUB_USER_TOKEN_COOKIE}=${staleAccess}; ${GITHUB_USER_REFRESH_COOKIE}=${validRefresh}`,
      },
    })
    const failRes = await listReposHandler(failReq)
    expect(failRes.status).toBe(401)
    const failBody = await failRes.json()
    expect(failBody.reauth_required).toBe(true)
  })

  it('clears both GitHub token cookies on sign-out and handles missing OAuth credentials safely', async () => {
    delete process.env.GITHUB_CLIENT_SECRET
    const noSecret = await refreshGitHubUserToken('ghr_any')
    expect(noSecret.ok).toBe(false)

    const signOutReq = new NextRequest('http://localhost:3000/auth/signout', {
      method: 'POST',
    })
    const res = await signOutHandler(signOutReq)
    expect(res.status).toBe(303)
    expect(res.cookies.get(GITHUB_USER_TOKEN_COOKIE)?.value).toBe('')
    expect(res.cookies.get(GITHUB_USER_REFRESH_COOKIE)?.value).toBe('')
  })
})
