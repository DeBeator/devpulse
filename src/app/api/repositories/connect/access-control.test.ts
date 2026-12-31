import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Mock Supabase server & service clients, job queue, and GitHub App config
const mockGetUser = vi.fn()
const mockGetSession = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
      getSession: mockGetSession,
    },
  })),
}))

const mockFrom = vi.fn()
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => ({
    from: mockFrom,
  })),
}))

vi.mock('@/lib/github/app', () => ({
  isGitHubAppConfigured: () => true,
  getGitHubAppInstallUrl: () => 'https://github.com/apps/devpulse/installations/new',
}))

vi.mock('@/lib/jobs/queue', () => ({
  enqueueJob: vi.fn(async () => ({ id: 'job-1', alreadyQueued: false })),
}))

import { GET as listReposHandler } from '@/app/api/github/repositories/route'
import { POST as connectRepoHandler } from '@/app/api/repositories/connect/route'
import { GITHUB_USER_TOKEN_COOKIE } from '@/lib/github/user-installations'
import { sealGitHubTokenCookie } from '@/lib/github/token-cookie'

describe('Installation repo scoping (1 of 3 repos accessible to user)', () => {
  const INSTALLATION_ID = 55001
  const USER_ID = 'user-limited'
  let validCookie: string
  let staleCookie: string

  // Suppose the GitHub App installation has 3 repos (101, 102, 103),
  // but GitHub GET /user/installations/55001/repositories for THIS user returns ONLY repo 101.
  const USER_VISIBLE_REPO = {
    id: 101,
    name: 'client-a',
    full_name: 'org/client-a',
    description: 'Accessible repo',
    private: true,
    html_url: 'https://github.com/org/client-a',
    default_branch: 'main',
    language: 'TypeScript',
    stargazers_count: 1,
    forks_count: 0,
    open_issues_count: 2,
    updated_at: '2026-12-29T00:00:00Z',
  }

  beforeEach(() => {
    vi.restoreAllMocks()
    process.env.TOKEN_COOKIE_SECRET = 'test-secret-for-access-control-tests-32b'
    validCookie = sealGitHubTokenCookie(
      USER_ID,
      'ghu_valid_limited_user',
      'access',
      3600
    )!
    staleCookie = sealGitHubTokenCookie(
      USER_ID,
      'ghu_stale_expired_token',
      'access',
      3600
    )!
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID } },
      error: null,
    })
    mockGetSession.mockResolvedValue({
      data: { session: { provider_token: null } },
      error: null,
    })

    // Mock global fetch for GitHub user endpoints
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        const href = String(url)
        if (href.startsWith('https://api.github.com/user/installations?')) {
          return new Response(
            JSON.stringify({
              installations: [
                {
                  id: INSTALLATION_ID,
                  account: { login: 'org', type: 'Organization' },
                  suspended_at: null,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        }
        if (
          href.startsWith(
            `https://api.github.com/user/installations/${INSTALLATION_ID}/repositories`
          )
        ) {
          // User only has access to 1 of the 3 repos in the installation
          return new Response(
            JSON.stringify({ repositories: [USER_VISIBLE_REPO] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        }
        return new Response('Not found', { status: 404 })
      })
    )
  })

  it('lists ONLY the 1 repo the user has access to via GET /user/installations/{id}/repositories', async () => {
    const req = new NextRequest('http://localhost:3000/api/github/repositories', {
      headers: {
        cookie: `${GITHUB_USER_TOKEN_COOKIE}=${validCookie}`,
      },
    })

    const res = await listReposHandler(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.repositories).toHaveLength(1)
    expect(body.repositories[0].id).toBe(101)
    expect(body.repositories[0].full_name).toBe('org/client-a')
  })

  it('returns 403 when the user tries to connect repo 102 or 103 in the same installation', async () => {
    for (const forbiddenRepoId of [102, 103]) {
      const req = new NextRequest('http://localhost:3000/api/repositories/connect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: `${GITHUB_USER_TOKEN_COOKIE}=${validCookie}`,
        },
        body: JSON.stringify({
          repository_id: forbiddenRepoId,
          installation_id: INSTALLATION_ID,
        }),
      })

      const res = await connectRepoHandler(req)
      expect(res.status).toBe(403)
    }
  })

  it('returns 401 with reauth_required when the user GitHub token is expired (stale session token)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 }))
    )

    const req = new NextRequest('http://localhost:3000/api/github/repositories', {
      headers: {
        cookie: `${GITHUB_USER_TOKEN_COOKIE}=${staleCookie}`,
      },
    })

    const res = await listReposHandler(req)
    expect(res.status).toBe(401)
    const body = await res.json()
    expect(body.reauth_required).toBe(true)
    expect(body.error).toMatch(/Sign in again/i)
  })
})
