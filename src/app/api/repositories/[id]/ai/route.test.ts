import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { DEFAULT_GEMINI_MODEL } from '@/lib/ai/gemini-errors'

const mockSendMessage = vi.fn()
const mockGetGenerativeModel = vi.fn(() => ({
  startChat: vi.fn(() => ({
    sendMessage: mockSendMessage,
  })),
}))

vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: vi.fn().mockImplementation(() => ({
    getGenerativeModel: mockGetGenerativeModel,
  })),
}))

vi.mock('@/lib/github/require-repo-access', () => ({
  guardRepositoryAccess: vi.fn(async () => null),
}))

const mockUsageInsert = vi.fn().mockResolvedValue({ error: null })

function makeSupabaseMock(recentUsageCount = 0) {
  return {
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: { id: 'user-1' } },
        error: null,
      })),
    },
    from: vi.fn((table: string) => {
      if (table === 'ai_usage_logs') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              gte: vi.fn().mockResolvedValue({ count: recentUsageCount, error: null }),
            })),
          })),
          insert: mockUsageInsert,
        }
      }
      if (table === 'repositories') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: 'repo-1',
                    github_id: 101,
                    installation_id: 999,
                    access_verified_at: new Date().toISOString(),
                    access_revoked: false,
                    name: 'web',
                    full_name: 'acme/web',
                    description: 'Client site',
                    language: 'TypeScript',
                  },
                  error: null,
                }),
              })),
            })),
          })),
        }
      }
      if (table === 'health_scores') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              order: vi.fn(() => ({
                limit: vi.fn(() => ({
                  maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
                })),
              })),
            })),
          })),
        }
      }
      if (table === 'insights' || table === 'security_findings') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            })),
          })),
        }
      }
      return {
        select: vi.fn(() => ({
          eq: vi.fn().mockResolvedValue({ data: [], count: 0, error: null }),
        })),
      }
    }),
  }
}

let currentSupabase = makeSupabaseMock(0)

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => currentSupabase),
}))

import { POST } from './route'

describe('POST /api/repositories/[id]/ai', () => {
  const originalEnv = { ...process.env }
  const FAKE_SECRET_KEY = 'AIzaSySUPER_SECRET_KEY_DO_NOT_LEAK'

  beforeEach(() => {
    vi.clearAllMocks()
    process.env = { ...originalEnv, GEMINI_API_KEY: FAKE_SECRET_KEY }
    delete process.env.GEMINI_MODEL
    currentSupabase = makeSupabaseMock(0)
  })

  afterEach(() => {
    process.env = originalEnv
  })

  function makeReq(message = 'What needs fixing this week?') {
    return new NextRequest('http://localhost:3000/api/repositories/repo-1/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    })
  }

  it('defaults to gemini-3.5-flash-lite and logs usage only on success', async () => {
    mockSendMessage.mockResolvedValue({
      response: { text: () => 'Focus on stale PRs first.' },
    })

    const res = await POST(makeReq(), { params: Promise.resolve({ id: 'repo-1' }) })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.reply).toBe('Focus on stale PRs first.')
    expect(mockGetGenerativeModel).toHaveBeenCalledWith(
      expect.objectContaining({ model: DEFAULT_GEMINI_MODEL })
    )
    expect(mockUsageInsert).toHaveBeenCalledTimes(1)
  })

  it('returns a safe invalid-key error without exposing the key or raw provider text, and does not count toward rate limit', async () => {
    mockSendMessage.mockRejectedValue(
      Object.assign(
        new Error(
          `[400 Bad Request] API_KEY_INVALID for URL https://generativelanguage.googleapis.com?key=${FAKE_SECRET_KEY}`
        ),
        { status: 400 }
      )
    )

    const res = await POST(makeReq(), { params: Promise.resolve({ id: 'repo-1' }) })
    expect(res.status).toBe(503)
    const body = await res.json()
    expect(body.code).toBe('invalid_key')
    expect(body.error).toMatch(/API key/i)
    expect(JSON.stringify(body)).not.toContain(FAKE_SECRET_KEY)
    expect(JSON.stringify(body)).not.toContain('generativelanguage.googleapis.com')
    expect(mockUsageInsert).not.toHaveBeenCalled()
  })

  it('returns a safe quota-exceeded error without exposing raw provider text, and does not count toward rate limit', async () => {
    mockSendMessage.mockRejectedValue(
      Object.assign(
        new Error(
          'RESOURCE_EXHAUSTED: You exceeded your current quota, check billing project 99912345'
        ),
        { status: 429 }
      )
    )

    const res = await POST(makeReq(), { params: Promise.resolve({ id: 'repo-1' }) })
    expect(res.status).toBe(429)
    const body = await res.json()
    expect(body.code).toBe('quota_exceeded')
    expect(body.error).toMatch(/quota/i)
    expect(JSON.stringify(body)).not.toContain('99912345')
    expect(JSON.stringify(body)).not.toContain('RESOURCE_EXHAUSTED')
    expect(mockUsageInsert).not.toHaveBeenCalled()
  })

  it('returns a safe unavailable-model error without exposing raw provider text, and does not count toward rate limit', async () => {
    mockSendMessage.mockRejectedValue(
      Object.assign(
        new Error(
          'models/gemini-3.5-flash-lite is not found for API version v1beta, or is not supported for generateContent'
        ),
        { status: 404 }
      )
    )

    const res = await POST(makeReq(), { params: Promise.resolve({ id: 'repo-1' }) })
    expect(res.status).toBe(503)
    const body = await res.json()
    expect(body.code).toBe('model_unavailable')
    expect(body.error).toMatch(/model.*unavailable/i)
    expect(JSON.stringify(body)).not.toContain('v1beta')
    expect(JSON.stringify(body)).not.toContain('generateContent')
    expect(mockUsageInsert).not.toHaveBeenCalled()
  })
})
