import { describe, it, expect, vi } from 'vitest'
import {
  enforceUserRepoAccess,
  verifyCollaboratorPermissionWithInstallation,
  verifyUserIdCollaboratorPermission,
} from './repo-access'

describe('enforceUserRepoAccess', () => {
  it('cuts off access and revokes active client reports when GitHub access is revoked', async () => {
    const repoUpdateEq = vi.fn().mockResolvedValue({ error: null })
    const reportUpdateIs = vi.fn().mockResolvedValue({ error: null })

    const fakeServiceClient = {
      from: vi.fn((table: string) => {
        if (table === 'repositories') {
          return {
            update: vi.fn(() => ({ eq: repoUpdateEq })),
          }
        }
        return {
          update: vi.fn(() => ({
            eq: vi.fn(() => ({ is: reportUpdateIs })),
          })),
        }
      }),
    }

    // GitHub no longer lists repo 102 for this user
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ repositories: [{ id: 101 }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    )

    const result = await enforceUserRepoAccess(
      fakeServiceClient as never,
      {
        id: 'repo-uuid-102',
        github_id: 102,
        installation_id: 55001,
        access_verified_at: null,
        access_revoked: false,
      },
      'ghu_user_token',
      { force: true, fetchImpl: mockFetch as unknown as typeof fetch }
    )

    expect(result).toEqual({ allowed: false, reason: 'revoked' })
    expect(repoUpdateEq).toHaveBeenCalledWith('id', 'repo-uuid-102')
    expect(reportUpdateIs).toHaveBeenCalledWith('revoked_at', null)
  })

  it('returns token_expired when GitHub returns 401 on a stale session token', async () => {
    const fakeServiceClient = { from: vi.fn() }
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 })
    )

    const result = await enforceUserRepoAccess(
      fakeServiceClient as never,
      {
        id: 'repo-uuid-101',
        github_id: 101,
        installation_id: 55001,
        access_verified_at: null,
        access_revoked: false,
      },
      'ghu_expired',
      { force: true, fetchImpl: mockFetch as unknown as typeof fetch }
    )

    expect(result).toEqual({ allowed: false, reason: 'token_expired' })
  })

  it('never revokes on a rate-limited (429 or 403 rate-limit) or 5xx response', async () => {
    const fromSpy = vi.fn()
    const fakeServiceClient = { from: fromSpy }

    const responses = [
      new Response(JSON.stringify({ message: 'Too many requests' }), { status: 429 }),
      new Response(JSON.stringify({ message: 'API rate limit exceeded' }), {
        status: 403,
        headers: { 'x-ratelimit-remaining': '0' },
      }),
      new Response(
        JSON.stringify({ message: 'You have exceeded a secondary rate limit' }),
        { status: 403 }
      ),
      new Response('Bad Gateway', { status: 502 }),
    ]

    for (const res of responses) {
      const mockFetch = vi.fn().mockResolvedValue(res)
      const outcome = await enforceUserRepoAccess(
        fakeServiceClient as never,
        {
          id: 'repo-uuid-101',
          github_id: 101,
          installation_id: 55001,
          access_verified_at: null,
          access_revoked: false,
        },
        'ghu_user_token',
        { force: true, fetchImpl: mockFetch as unknown as typeof fetch }
      )
      expect(outcome).toEqual({ allowed: true })
    }

    // Confirm revokeRepoAccess (supabase.from(...).update) was never called
    expect(fromSpy).not.toHaveBeenCalled()
  })
})

describe('verifyCollaboratorPermissionWithInstallation', () => {
  it('returns revoked when a removed user has permission "none" or 404', async () => {
    const octokitNone = {
      repos: {
        getCollaboratorPermissionLevel: vi.fn().mockResolvedValue({
          data: { permission: 'none' },
        }),
      },
    }
    expect(
      await verifyCollaboratorPermissionWithInstallation(
        octokitNone as never,
        'org',
        'client-repo',
        'removed-dev'
      )
    ).toBe('revoked')

    const octokit404 = {
      repos: {
        getCollaboratorPermissionLevel: vi.fn().mockRejectedValue({
          status: 404,
          message: 'Not Found',
        }),
      },
    }
    expect(
      await verifyCollaboratorPermissionWithInstallation(
        octokit404 as never,
        'org',
        'client-repo',
        'removed-dev'
      )
    ).toBe('revoked')
  })

  it('returns granted when collaborator still has read/write/admin permission', async () => {
    const octokit = {
      repos: {
        getCollaboratorPermissionLevel: vi.fn().mockResolvedValue({
          data: { permission: 'read' },
        }),
      },
    }
    expect(
      await verifyCollaboratorPermissionWithInstallation(
        octokit as never,
        'org',
        'client-repo',
        'active-dev'
      )
    ).toBe('granted')
  })

  it('returns retry (never revoked) on 429, 403 rate-limit headers/message, or 5xx', async () => {
    const transientErrors = [
      { status: 429, message: 'Too Many Requests' },
      {
        status: 403,
        message: 'Forbidden',
        response: { headers: { 'x-ratelimit-remaining': '0' } },
      },
      {
        status: 403,
        message: 'You have exceeded a secondary rate limit.',
        response: { headers: { 'retry-after': '60' } },
      },
      { status: 503, message: 'Service Unavailable' },
    ]

    for (const err of transientErrors) {
      const octokit = {
        repos: {
          getCollaboratorPermissionLevel: vi.fn().mockRejectedValue(err),
        },
      }
      expect(
        await verifyCollaboratorPermissionWithInstallation(
          octokit as never,
          'org',
          'client-repo',
          'active-dev'
        )
      ).toBe('retry')
    }
  })
})

describe('verifyUserIdCollaboratorPermission', () => {
  it('resolves current username from numeric github_id before checking collaborator permission', async () => {
    const requestMock = vi.fn().mockResolvedValue({
      data: { id: 10001, login: 'alice-renamed' },
    })
    const permMock = vi.fn().mockResolvedValue({
      data: { permission: 'write' },
    })

    const octokit = {
      request: requestMock,
      repos: { getCollaboratorPermissionLevel: permMock },
    }

    const outcome = await verifyUserIdCollaboratorPermission(
      octokit as never,
      'org',
      'client-repo',
      10001
    )

    expect(outcome).toBe('granted')
    expect(requestMock).toHaveBeenCalledWith('GET /user/{account_id}', {
      account_id: 10001,
    })
    expect(permMock).toHaveBeenCalledWith({
      owner: 'org',
      repo: 'client-repo',
      username: 'alice-renamed',
    })
  })

  it('returns retry (never revokes) when GET /user/{account_id} is rate-limited', async () => {
    const octokit = {
      request: vi.fn().mockRejectedValue({
        status: 403,
        message: 'API rate limit exceeded',
        response: { headers: { 'x-ratelimit-remaining': '0' } },
      }),
      repos: { getCollaboratorPermissionLevel: vi.fn() },
    }

    expect(
      await verifyUserIdCollaboratorPermission(
        octokit as never,
        'org',
        'client-repo',
        10001
      )
    ).toBe('retry')
  })
})
