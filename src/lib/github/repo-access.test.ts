import { describe, it, expect, vi } from 'vitest'
import { enforceUserRepoAccess } from './repo-access'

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
})
