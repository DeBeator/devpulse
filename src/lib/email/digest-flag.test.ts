import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { isEmailDigestEnabled } from './digest-flag'

const mockUser = { id: 'user-1', email: 'dev@example.com' }
const mockUpdateEq = vi.fn().mockResolvedValue({ error: null })
const mockUpdate = vi.fn(() => ({ eq: mockUpdateEq }))
const mockMaybeSingle = vi.fn().mockResolvedValue({
  data: {
    weekly_digest_enabled: false,
    email: 'dev@example.com',
    digest_unsubscribe_token: 'tok-123',
  },
})

const mockServerFrom = vi.fn(() => ({
  select: vi.fn(() => ({
    eq: vi.fn(() => ({
      maybeSingle: mockMaybeSingle,
    })),
  })),
  update: mockUpdate,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: mockUser } })),
    },
    from: mockServerFrom,
  })),
}))

const mockResendSend = vi.fn().mockResolvedValue({ id: 'email-1' })
vi.mock('resend', () => ({
  Resend: vi.fn().mockImplementation(() => ({
    emails: { send: mockResendSend },
  })),
}))

const mockServiceFrom = vi.fn((table: string) => {
  if (table === 'profiles') {
    return {
      select: vi.fn(() => ({
        eq: vi.fn((col: string) => {
          if (col === 'id') {
            return { maybeSingle: mockMaybeSingle }
          }
          return Promise.resolve({
            data: [
              {
                id: 'user-1',
                email: 'dev@example.com',
                full_name: 'Dev User',
                digest_unsubscribe_token: 'tok-123',
              },
            ],
            error: null,
          })
        }),
      })),
      update: mockUpdate,
    }
  }
  if (table === 'repositories') {
    return {
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn().mockResolvedValue({
            data: [
              {
                id: 'repo-1',
                full_name: 'acme/web',
                installation_id: null,
                access_revoked: false,
              },
            ],
            error: null,
          }),
        })),
      })),
    }
  }
  if (table === 'github_accounts') {
    return {
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        })),
      })),
    }
  }
  if (table === 'health_scores') {
    return {
      select: vi.fn(() => ({
        in: vi.fn(() => ({
          order: vi.fn().mockResolvedValue({
            data: [{ repository_id: 'repo-1', overall: 88, calculated_at: '2026-12-30T00:00:00Z' }],
            error: null,
          }),
        })),
      })),
    }
  }
  if (table === 'fix_tasks') {
    return {
      select: vi.fn(() => ({
        in: vi.fn(() => ({
          in: vi.fn().mockResolvedValue({
            data: [
              {
                repository_id: 'repo-1',
                severity: 'medium',
                title: 'Review PR #4',
                status: 'open',
                snoozed_until: null,
              },
              {
                repository_id: 'repo-1',
                severity: 'low',
                title: 'Triage issue #9',
                status: 'snoozed',
                snoozed_until: '2099-01-01T00:00:00.000Z',
              },
            ],
            error: null,
          }),
        })),
      })),
    }
  }
  throw new Error(`Unexpected table: ${table}`)
})

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => ({
    from: mockServiceFrom,
  })),
}))

vi.mock('@/lib/github/app', () => ({
  isGitHubAppConfigured: vi.fn(() => false),
  getInstallationOctokit: vi.fn(),
}))

import { GET as getDigestSettings, PATCH as patchDigestSettings } from '@/app/api/settings/digest/route'
import { GET as runDigestCron } from '@/app/api/cron/digest/route'

describe('ENABLE_EMAIL_DIGEST feature flag', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    vi.clearAllMocks()
    process.env = { ...originalEnv }
    delete process.env.ENABLE_EMAIL_DIGEST
    process.env.CRON_SECRET = 'test-cron-secret'
    process.env.RESEND_API_KEY = 're_test_key'
  })

  afterEach(() => {
    process.env = originalEnv
  })

  it('is off unless ENABLE_EMAIL_DIGEST is strictly "true"', () => {
    expect(isEmailDigestEnabled()).toBe(false)

    process.env.ENABLE_EMAIL_DIGEST = 'false'
    expect(isEmailDigestEnabled()).toBe(false)

    process.env.ENABLE_EMAIL_DIGEST = '1'
    expect(isEmailDigestEnabled()).toBe(false)

    process.env.ENABLE_EMAIL_DIGEST = 'TRUE'
    expect(isEmailDigestEnabled()).toBe(false)

    process.env.ENABLE_EMAIL_DIGEST = 'true'
    expect(isEmailDigestEnabled()).toBe(true)
  })

  describe('when ENABLE_EMAIL_DIGEST is off', () => {
    it('GET /api/settings/digest reports feature_enabled: false', async () => {
      const res = await getDigestSettings()
      expect(res.status).toBe(200)
      const data = await res.json()
      expect(data.feature_enabled).toBe(false)
    })

    it('PATCH /api/settings/digest rejects opting in with 403 and does not update profile', async () => {
      const req = new NextRequest('http://localhost:3000/api/settings/digest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true }),
      })

      const res = await patchDigestSettings(req)
      expect(res.status).toBe(403)
      expect(mockUpdate).not.toHaveBeenCalled()
    })

    it('PATCH /api/settings/digest still allows opting out', async () => {
      const req = new NextRequest('http://localhost:3000/api/settings/digest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: false }),
      })

      const res = await patchDigestSettings(req)
      expect(res.status).toBe(200)
      expect(mockUpdate).toHaveBeenCalled()
    })

    it('GET /api/cron/digest skips sending and never calls Resend or Supabase', async () => {
      const req = new Request('http://localhost:3000/api/cron/digest', {
        headers: { authorization: 'Bearer test-cron-secret' },
      })

      const res = await runDigestCron(req)
      expect(res.status).toBe(200)
      const data = await res.json()
      expect(data.skipped).toBe(true)
      expect(data.sent).toBe(0)
      expect(mockServiceFrom).not.toHaveBeenCalled()
      expect(mockResendSend).not.toHaveBeenCalled()
    })
  })

  describe('when ENABLE_EMAIL_DIGEST is "true"', () => {
    beforeEach(() => {
      process.env.ENABLE_EMAIL_DIGEST = 'true'
    })

    it('GET /api/settings/digest reports feature_enabled: true', async () => {
      const res = await getDigestSettings()
      expect(res.status).toBe(200)
      const data = await res.json()
      expect(data.feature_enabled).toBe(true)
    })

    it('PATCH /api/settings/digest allows opting in and updates profile', async () => {
      const req = new NextRequest('http://localhost:3000/api/settings/digest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true }),
      })

      const res = await patchDigestSettings(req)
      expect(res.status).toBe(200)
      const data = await res.json()
      expect(data.weekly_digest_enabled).toBe(true)
      expect(mockUpdate).toHaveBeenCalled()
    })

    it('GET /api/cron/digest sends emails to opted-in users', async () => {
      const req = new Request('http://localhost:3000/api/cron/digest', {
        headers: { authorization: 'Bearer test-cron-secret' },
      })

      const res = await runDigestCron(req)
      expect(res.status).toBe(200)
      const data = await res.json()
      expect(data).toEqual({ ok: true, sent: 1 })
      expect(mockResendSend).toHaveBeenCalledTimes(1)
    })
  })
})
