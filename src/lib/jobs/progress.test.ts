import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { buildJobProgress, type RawSyncJobRow } from './progress'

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

const mockEnqueueJob = vi.fn(async () => ({ id: 'job-sync-1', alreadyQueued: false }))
const mockProcessJobBatch = vi.fn(async () => ({
  processed: 1,
  completed: 1,
  requeued: 0,
  failed: 0,
}))

vi.mock('@/lib/jobs/queue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/jobs/queue')>()
  return {
    ...actual,
    enqueueJob: (...args: unknown[]) => mockEnqueueJob(...(args as [])),
    processJobBatch: (...args: unknown[]) => mockProcessJobBatch(...(args as [])),
  }
})

vi.mock('@/lib/github/app', () => ({
  isGitHubAppConfigured: () => true,
}))

const store = {
  currentUserId: 'user-a',
  repositories: [
    {
      id: 'repo-a',
      user_id: 'user-a',
      full_name: 'acme/web',
      installation_id: 12345,
      sync_status: 'syncing',
      sync_error: null as string | null,
      last_synced_at: null as string | null,
    },
  ],
  sync_jobs: [
    {
      id: 'job-sync-1',
      repository_id: 'repo-a',
      job_type: 'sync' as const,
      status: 'running' as const,
      attempts: 1,
      max_attempts: 5,
      next_run_at: '2026-12-31T10:00:00.000Z',
      cursor: { step: 'issues' },
      error: null,
      created_at: '2026-12-31T10:00:00.000Z',
      started_at: '2026-12-31T10:00:01.000Z',
      completed_at: null,
    },
  ],
  security_scans: [] as Array<Record<string, unknown>>,
}

type TableName = 'repositories' | 'sync_jobs' | 'security_scans'

function makeQuery(table: TableName) {
  const filters: Array<{ col: string; val: unknown }> = []
  const apply = () =>
    (store[table] as Array<Record<string, unknown>>).filter((row) =>
      filters.every((f) => row[f.col] === f.val)
    )
  const b = {
    select: () => b,
    eq: (col: string, val: unknown) => {
      filters.push({ col, val })
      return b
    },
    order: () => b,
    limit: () => b,
    maybeSingle: async () => ({ data: apply()[0] ?? null, error: null }),
    single: async () => {
      const row = apply()[0]
      return row ? { data: row, error: null } : { data: null, error: { message: 'Not found' } }
    },
  }
  return b
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: { id: store.currentUserId } },
        error: null,
      })),
    },
    from: (table: TableName) => makeQuery(table),
  })),
}))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => ({
    from: (table: TableName) => makeQuery(table),
  })),
}))

import { GET as getJobStatus } from '@/app/api/repositories/[id]/jobs/route'
import { POST as triggerSync } from '@/app/api/repositories/[id]/sync/route'

describe('Job progress mapping & live status endpoint', () => {
  const now = new Date('2026-12-31T10:00:00.000Z')

  beforeEach(() => {
    vi.clearAllMocks()
    store.currentUserId = 'user-a'
  })

  it('maps sync cursor steps accurately across all 5 display states without faking progress', () => {
    const base: RawSyncJobRow = {
      id: 'j1',
      repository_id: 'r1',
      job_type: 'sync',
      status: 'pending',
      attempts: 0,
      max_attempts: 5,
      next_run_at: '2026-12-31T10:00:00.000Z',
      cursor: { step: 'commits' },
      error: null,
      created_at: '2026-12-31T10:00:00.000Z',
    }

    // 1. Waiting
    expect(buildJobProgress(base, { now })).toMatchObject({
      state: 'waiting',
      stateLabel: 'Waiting',
      percent: 0,
      stepIndex: 0,
      totalSteps: 4,
      indeterminate: false,
    })

    // 2. Running step 2 (pull_requests)
    expect(
      buildJobProgress(
        { ...base, status: 'running', cursor: { step: 'pull_requests' } },
        { now }
      )
    ).toMatchObject({
      state: 'running',
      stateLabel: 'Running',
      stepIndex: 2,
      totalSteps: 4,
      stepLabel: 'Syncing pull requests',
      percent: 50,
    })

    // 3. Waiting to retry
    expect(
      buildJobProgress(
        {
          ...base,
          status: 'pending',
          attempts: 2,
          error: 'Deferred due to GitHub rate limit',
          next_run_at: '2026-12-31T10:05:00.000Z',
          cursor: { step: 'issues' },
        },
        { now }
      )
    ).toMatchObject({
      state: 'waiting_to_retry',
      stateLabel: 'Waiting to retry',
      stepIndex: 3,
      nextRunAt: '2026-12-31T10:05:00.000Z',
    })

    // 4. Done
    expect(
      buildJobProgress(
        { ...base, status: 'completed', completed_at: '2026-12-31T10:01:00.000Z' },
        { now }
      )
    ).toMatchObject({
      state: 'done',
      stateLabel: 'Done',
      percent: 100,
      stepIndex: 4,
    })

    // 5. Failed
    expect(
      buildJobProgress(
        { ...base, status: 'failed', error: 'GitHub 500', cursor: { step: 'issues' } },
        { now }
      )
    ).toMatchObject({
      state: 'failed',
      stateLabel: 'Failed',
      error: 'GitHub 500',
    })
  })

  it('uses an indeterminate bar for running scans and shows real file count only when done', () => {
    const runningScan: RawSyncJobRow = {
      id: 's1',
      repository_id: 'r1',
      job_type: 'scan',
      status: 'running',
      attempts: 1,
      max_attempts: 5,
      next_run_at: '2026-12-31T10:00:00.000Z',
      cursor: { step: 'scan' },
      error: null,
      created_at: '2026-12-31T10:00:00.000Z',
    }

    const active = buildJobProgress(runningScan, { now })
    expect(active).toMatchObject({
      state: 'running',
      indeterminate: true,
      percent: null,
    })

    const finished = buildJobProgress(
      { ...runningScan, status: 'completed', completed_at: '2026-12-31T10:01:00.000Z' },
      { now, latestScanFilesScanned: 42 }
    )
    expect(finished).toMatchObject({
      state: 'done',
      indeterminate: false,
      percent: 100,
      filesScanned: 42,
    })
    expect(finished?.stepLabel).toContain('42 files')
  })

  it('enforces repository ownership on GET /api/repositories/[id]/jobs', async () => {
    // Owner can read progress
    const okRes = await getJobStatus(
      new NextRequest('http://localhost:3000/api/repositories/repo-a/jobs'),
      { params: Promise.resolve({ id: 'repo-a' }) }
    )
    expect(okRes.status).toBe(200)
    const body = await okRes.json()
    expect(body.sync.state).toBe('running')
    expect(body.sync.stepIndex).toBe(3)
    expect(body.sync.stepLabel).toBe('Syncing issues')

    // User B is rejected with 404
    store.currentUserId = 'user-b'
    const deniedRes = await getJobStatus(
      new NextRequest('http://localhost:3000/api/repositories/repo-a/jobs'),
      { params: Promise.resolve({ id: 'repo-a' }) }
    )
    expect(deniedRes.status).toBe(404)
  })

  it('schedules immediate processing via Next after() when enqueueing a sync', async () => {
    const res = await triggerSync(
      new NextRequest('http://localhost:3000/api/repositories/repo-a/sync', {
        method: 'POST',
      }),
      { params: Promise.resolve({ id: 'repo-a' }) }
    )
    expect(res.status).toBe(202)
    expect(mockEnqueueJob).toHaveBeenCalledTimes(1)
    expect(mockAfter).toHaveBeenCalledTimes(1)

    // Execute the scheduled after() callback and verify it runs processJobBatch
    const scheduledFn = mockAfter.mock.calls[0][0]
    await scheduledFn()
    expect(mockProcessJobBatch).toHaveBeenCalledTimes(1)
  })
})
