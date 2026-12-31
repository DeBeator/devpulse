import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import {
  clearActivityCache,
  fetchGitHubUserActivity,
} from './activity'
import {
  GITHUB_USER_TOKEN_COOKIE,
  sealGitHubTokenCookie,
} from './token-cookie'

const mockState = {
  userId: 'user-a' as string | null,
  ghAccountError: null as { message: string } | null,
  selectedColumns: new Map<string, string>(),
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({
        data: {
          user: mockState.userId
            ? {
                id: mockState.userId,
                email: `${mockState.userId}@example.com`,
                created_at: '2026-01-15T00:00:00.000Z',
                user_metadata: { full_name: 'Ada Lovelace' },
              }
            : null,
        },
        error: null,
      })),
      getSession: vi.fn(async () => ({
        data: { session: { provider_token: null } },
        error: null,
      })),
    },
    from: vi.fn((table: string) => ({
      select: vi.fn((cols: string) => {
        mockState.selectedColumns.set(table, cols)
        return {
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => {
              if (table === 'github_accounts') {
                if (mockState.ghAccountError) {
                  return { data: null, error: mockState.ghAccountError }
                }
                return {
                  data: { github_id: 42, github_login: 'adalovelace' },
                  error: null,
                }
              }
              if (table === 'profiles') {
                return {
                  data: {
                    id: mockState.userId,
                    email: `${mockState.userId}@example.com`,
                    full_name: 'Ada Lovelace',
                    avatar_url: null,
                    created_at: '2026-01-15T00:00:00.000Z',
                    weekly_digest_enabled: false,
                    default_report_expiry_days: 14,
                    business_name: null,
                    business_logo_data_url: null,
                  },
                  error: null,
                }
              }
              return { data: null, error: null }
            }),
            order: vi.fn(async () => ({ data: [], error: null })),
          })),
        }
      }),
    })),
  })),
}))

import { GET as getProfileActivity } from '@/app/api/profile/activity/route'
import { GET as getAccountSettings } from '@/app/api/settings/account/route'

describe('GitHub profile activity & account query fixes', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    vi.restoreAllMocks()
    clearActivityCache()
    mockState.userId = 'user-a'
    mockState.ghAccountError = null
    mockState.selectedColumns.clear()
    process.env = {
      ...originalEnv,
      TOKEN_COOKIE_SECRET: 'test-profile-activity-secret-32-bytes',
    }
  })

  afterEach(() => {
    process.env = originalEnv
  })

  it('parses GraphQL contributionsCollection and handles 401 expiry', async () => {
    const okRes = await fetchGitHubUserActivity('ghu_token', {
      fetchImpl: vi.fn(async () =>
        new Response(
          JSON.stringify({
            data: {
              viewer: {
                login: 'adalovelace',
                contributionsCollection: {
                  totalCommitContributions: 120,
                  totalPullRequestContributions: 18,
                  totalPullRequestReviewContributions: 24,
                  totalIssueContributions: 9,
                  restrictedContributionsCount: 3,
                  contributionCalendar: {
                    totalContributions: 174,
                    weeks: [
                      {
                        contributionDays: [
                          {
                            date: '2026-12-30',
                            contributionCount: 4,
                            contributionLevel: 'SECOND_QUARTILE',
                          },
                        ],
                      },
                    ],
                  },
                },
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      ),
    })

    expect(okRes.ok).toBe(true)
    if (okRes.ok) {
      expect(okRes.activity).toMatchObject({
        login: 'adalovelace',
        totalContributions: 174,
        commits: 120,
        pullRequests: 18,
        reviews: 24,
        issues: 9,
      })
      expect(okRes.activity.weeks[0].days[0]).toEqual({
        date: '2026-12-30',
        count: 4,
        level: 'SECOND_QUARTILE',
      })
    }

    const expiredRes = await fetchGitHubUserActivity('ghu_expired', {
      fetchImpl: vi.fn(async () => new Response('Unauthorized', { status: 401 })),
    })
    expect(expiredRes.ok).toBe(false)
    if (!expiredRes.ok) {
      expect(expiredRes.expired).toBe(true)
      expect(expiredRes.status).toBe(401)
    }
  })

  it('keeps cached activity strictly private per user and requires sign-in when token is missing', async () => {
    const tokenA = sealGitHubTokenCookie('user-a', 'ghu_user_a', 'access', 3600)!
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: {
            viewer: {
              login: 'user-a-gh',
              contributionsCollection: {
                totalCommitContributions: 50,
                totalPullRequestContributions: 5,
                totalPullRequestReviewContributions: 10,
                totalIssueContributions: 2,
                restrictedContributionsCount: 0,
                contributionCalendar: {
                  totalContributions: 67,
                  weeks: [],
                },
              },
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    vi.stubGlobal('fetch', fetchMock)

    // First call populates User A's cache
    const resA1 = await getProfileActivity(
      new NextRequest('http://localhost:3000/api/profile/activity', {
        headers: { cookie: `${GITHUB_USER_TOKEN_COOKIE}=${tokenA}` },
      })
    )
    expect(resA1.status).toBe(200)
    const bodyA1 = await resA1.json()
    expect(bodyA1.cached).toBe(false)
    expect(bodyA1.activity.totalContributions).toBe(67)

    // Second call hits cache for User A without hitting GitHub again
    const resA2 = await getProfileActivity(
      new NextRequest('http://localhost:3000/api/profile/activity', {
        headers: { cookie: `${GITHUB_USER_TOKEN_COOKIE}=${tokenA}` },
      })
    )
    expect(resA2.status).toBe(200)
    expect((await resA2.json()).cached).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // User B with no token (even replaying User A's cookie) gets 401 reauth_required, NEVER User A's cached data
    mockState.userId = 'user-b'
    const resB = await getProfileActivity(
      new NextRequest('http://localhost:3000/api/profile/activity', {
        headers: { cookie: `${GITHUB_USER_TOKEN_COOKIE}=${tokenA}` },
      })
    )
    expect(resB.status).toBe(401)
    const bodyB = await resB.json()
    expect(bodyB.reauth_required).toBe(true)
  })

  it('selects github_login (not github_username) in /api/settings/account and returns 500 on query error', async () => {
    const res = await getAccountSettings()
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.profile.github_login).toBe('adalovelace')
    expect(data.profile.created_at).toBe('2026-01-15T00:00:00.000Z')
    expect(mockState.selectedColumns.get('github_accounts')).toContain('github_login')
    expect(mockState.selectedColumns.get('github_accounts')).not.toContain('github_username')

    // On DB error, return 500 instead of silently returning dashes
    mockState.ghAccountError = { message: 'column does not exist' }
    const errRes = await getAccountSettings()
    expect(errRes.status).toBe(500)
    const errData = await errRes.json()
    expect(errData.error).toMatch(/column does not exist/i)
  })
})
