import { beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'fs'
import path from 'path'
import { NextRequest } from 'next/server'
import { isJobClaimable } from './queue'

const mockAfter = vi.fn((cb: () => void | Promise<void>) => {
  void cb
})

vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/server')>()
  return {
    ...actual,
    after: (cb: () => void | Promise<void>) => mockAfter(cb),
  }
})

const mockProcessJobBatch = vi.fn(async () => ({
  processed: 4,
  completed: 1,
  requeued: 3,
  failed: 0,
}))

vi.mock('@/lib/jobs/queue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/jobs/queue')>()
  return {
    ...actual,
    processJobBatch: (...args: unknown[]) => mockProcessJobBatch(...(args as [])),
  }
})

vi.mock('@/lib/github/app', () => ({
  isGitHubAppConfigured: () => true,
}))

const state = {
  userId: 'user-a',
  syncJob: {
    id: 'job-1',
    repository_id: 'repo-a',
    job_type: 'sync' as const,
    status: 'pending' as 'pending' | 'running' | 'completed' | 'failed',
    attempts: 0,
    max_attempts: 5,
    next_run_at: new Date(Date.now() - 10_000).toISOString(),
    locked_at: null as string | null,
    cursor: { step: 'commits' },
    error: null as string | null,
    created_at: new Date(Date.now() - 15_000).toISOString(),
    started_at: null as string | null,
    completed_at: null as string | null,
  },
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: { id: state.userId } },
        error: null,
      })),
    },
    from: vi.fn((table: string) => {
      const filters: Array<{ col: string; val: unknown }> = []
      const b = {
        select: () => b,
        eq: (col: string, val: unknown) => {
          filters.push({ col, val })
          return b
        },
        order: () => b,
        limit: () => b,
        maybeSingle: async () => {
          if (table === 'repositories') {
            const ownerOk = filters.some(
              (f) => f.col === 'user_id' && f.val === 'user-a'
            )
            return {
              data: ownerOk
                ? {
                    id: 'repo-a',
                    installation_id: 777,
                    sync_status: 'queued',
                    sync_error: null,
                    last_synced_at: null,
                  }
                : null,
              error: null,
            }
          }
          if (table === 'sync_jobs') {
            const isSync = filters.some(
              (f) => f.col === 'job_type' && f.val === 'sync'
            )
            return { data: isSync ? { ...state.syncJob } : null, error: null }
          }
          return { data: null, error: null }
        },
      }
      return b
    }),
  })),
}))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => ({})),
}))

import { GET as getJobStatus, maxDuration as jobsMaxDuration } from '@/app/api/repositories/[id]/jobs/route'
import { maxDuration as workerMaxDuration } from '@/app/api/jobs/worker/route'
import { maxDuration as cronSyncMaxDuration } from '@/app/api/cron/sync/route'
import { maxDuration as syncMaxDuration } from '@/app/api/repositories/[id]/sync/route'
import { maxDuration as scanMaxDuration } from '@/app/api/repositories/[id]/security/scan/route'
import { maxDuration as connectMaxDuration } from '@/app/api/repositories/connect/route'

describe('Sync speed optimizations & status-driven job restart', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.userId = 'user-a'
    state.syncJob = {
      id: 'job-1',
      repository_id: 'repo-a',
      job_type: 'sync',
      status: 'pending',
      attempts: 0,
      max_attempts: 5,
      next_run_at: new Date(Date.now() - 10_000).toISOString(),
      locked_at: null,
      cursor: { step: 'commits' },
      error: null,
      created_at: new Date(Date.now() - 15_000).toISOString(),
      started_at: null,
      completed_at: null,
    }
  })

  it('classifies claimable jobs accurately (pending due and stale locks only)', () => {
    const now = Date.parse('2026-12-31T12:00:00.000Z')

    // Pending and due
    expect(
      isJobClaimable(
        { status: 'pending', next_run_at: '2026-12-31T11:59:59.000Z', locked_at: null },
        now,
        120
      )
    ).toBe(true)

    // Pending in future (backoff) -> not due yet
    expect(
      isJobClaimable(
        { status: 'pending', next_run_at: '2026-12-31T12:05:00.000Z', locked_at: null },
        now,
        120
      )
    ).toBe(false)

    // Running with fresh lock (30s ago) -> not claimable
    expect(
      isJobClaimable(
        { status: 'running', next_run_at: '2026-12-31T11:59:00.000Z', locked_at: '2026-12-31T11:59:30.000Z' },
        now,
        120
      )
    ).toBe(false)

    // Running with stale lock (3m ago > 120s) -> claimable
    expect(
      isJobClaimable(
        { status: 'running', next_run_at: '2026-12-31T11:55:00.000Z', locked_at: '2026-12-31T11:57:00.000Z' },
        now,
        120
      )
    ).toBe(true)

    // Completed / failed -> never claimable
    expect(isJobClaimable({ status: 'completed' }, now, 120)).toBe(false)
    expect(isJobClaimable({ status: 'failed' }, now, 120)).toBe(false)
  })

  it('restarts processing via after() targeting ONLY that repo when pending & due, or when lock is stale', async () => {
    // 1. Pending & due -> kicks after() targeting repo-a
    const res1 = await getJobStatus(
      new NextRequest('http://localhost:3000/api/repositories/repo-a/jobs'),
      { params: Promise.resolve({ id: 'repo-a' }) }
    )
    expect(res1.status).toBe(200)
    expect(mockAfter).toHaveBeenCalledTimes(1)
    await mockAfter.mock.calls[0][0]()
    expect(mockProcessJobBatch).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining('after-poll-'),
      expect.objectContaining({
        repositoryId: 'repo-a',
        onlyRepository: true,
      })
    )

    // 2. Running with fresh lock -> does NOT kick
    vi.clearAllMocks()
    state.syncJob.status = 'running'
    state.syncJob.locked_at = new Date(Date.now() - 10_000).toISOString()
    const res2 = await getJobStatus(
      new NextRequest('http://localhost:3000/api/repositories/repo-a/jobs'),
      { params: Promise.resolve({ id: 'repo-a' }) }
    )
    expect(res2.status).toBe(200)
    expect(mockAfter).not.toHaveBeenCalled()

    // 3. Running with stale lock -> kicks
    vi.clearAllMocks()
    state.syncJob.status = 'running'
    state.syncJob.locked_at = new Date(Date.now() - 180_000).toISOString()
    const res3 = await getJobStatus(
      new NextRequest('http://localhost:3000/api/repositories/repo-a/jobs'),
      { params: Promise.resolve({ id: 'repo-a' }) }
    )
    expect(res3.status).toBe(200)
    expect(mockAfter).toHaveBeenCalledTimes(1)

    // 4. User B cannot trigger or view User A's job
    vi.clearAllMocks()
    state.userId = 'user-b'
    const res4 = await getJobStatus(
      new NextRequest('http://localhost:3000/api/repositories/repo-a/jobs'),
      { params: Promise.resolve({ id: 'repo-a' }) }
    )
    expect(res4.status).toBe(404)
    expect(mockAfter).not.toHaveBeenCalled()
  })

  it('sets maxDuration = 60 on every job-processing route and revokes public EXECUTE on migration 016', () => {
    expect(jobsMaxDuration).toBe(60)
    expect(workerMaxDuration).toBe(60)
    expect(cronSyncMaxDuration).toBe(60)
    expect(syncMaxDuration).toBe(60)
    expect(scanMaxDuration).toBe(60)
    expect(connectMaxDuration).toBe(60)

    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/016_claim_repo_sync_job.sql'),
      'utf-8'
    )
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.claim_next_sync_job.*FROM PUBLIC/i)
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.claim_next_sync_job.*FROM anon/i)
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.claim_next_sync_job.*FROM authenticated/i)
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.claim_next_sync_job.*TO service_role/i)
  })
})
