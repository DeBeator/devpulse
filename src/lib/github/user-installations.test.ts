import { describe, it, expect, vi } from 'vitest'
import { verifyUserCanAccessInstallation } from './user-installations'

describe('verifyUserCanAccessInstallation', () => {
  it('rejects User B trying to claim User A installation_id', async () => {
    // GitHub GET /user/installations for User B returns only User B's installation (77777),
    // NOT User A's installation (99001).
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          installations: [
            {
              id: 77777,
              account: { login: 'bob', type: 'User' },
              suspended_at: null,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )

    const result = await verifyUserCanAccessInstallation(
      'ghu_user_b_token',
      99001,
      mockFetch as unknown as typeof fetch
    )

    expect(result).toBeNull()
    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.github.com/user/installations?per_page=100&page=1',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer ghu_user_b_token',
        }),
      })
    )
  })

  it('rejects invalid or expired GitHub user tokens', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 })
    )

    const result = await verifyUserCanAccessInstallation(
      'ghu_expired_token',
      99001,
      mockFetch as unknown as typeof fetch
    )

    expect(result).toBeNull()
  })

  it('accepts User A when installation_id is present in GET /user/installations', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          installations: [
            {
              id: 99001,
              account: { login: 'alice', type: 'User' },
              suspended_at: null,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )

    const result = await verifyUserCanAccessInstallation(
      'ghu_user_a_token',
      99001,
      mockFetch as unknown as typeof fetch
    )

    expect(result).toEqual({
      id: 99001,
      account_login: 'alice',
      account_type: 'User',
      suspended: false,
    })
  })
})
