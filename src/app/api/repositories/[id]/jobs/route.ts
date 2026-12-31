import { randomUUID } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isGitHubAppConfigured } from '@/lib/github/app'
import {
  buildJobProgress,
  type RawSyncJobRow,
} from '@/lib/jobs/progress'
import { isJobClaimable, processJobBatch } from '@/lib/jobs/queue'
import { after, NextRequest, NextResponse } from 'next/server'

export const maxDuration = 60

interface RawSyncJobWithLock extends RawSyncJobRow {
  locked_at?: string | null
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const supabase = await createClient()

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: repository } = await supabase
      .from('repositories')
      .select('id, installation_id, sync_status, sync_error, last_synced_at')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!repository) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    const [syncJobRes, scanJobRes, latestScanRes] = await Promise.all([
      supabase
        .from('sync_jobs')
        .select(
          'id, repository_id, job_type, status, attempts, max_attempts, next_run_at, locked_at, cursor, error, created_at, started_at, completed_at'
        )
        .eq('repository_id', id)
        .eq('job_type', 'sync')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('sync_jobs')
        .select(
          'id, repository_id, job_type, status, attempts, max_attempts, next_run_at, locked_at, cursor, error, created_at, started_at, completed_at'
        )
        .eq('repository_id', id)
        .eq('job_type', 'scan')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('security_scans')
        .select('files_scanned, findings_count, status, completed_at')
        .eq('repository_id', id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])

    const syncJob = (syncJobRes.data as RawSyncJobWithLock | null) ?? null
    const scanJob = (scanJobRes.data as RawSyncJobWithLock | null) ?? null

    // While the owner is viewing progress, restart processing immediately if
    // this repo's job is pending & due or has a stale lock (atomic RPC lock
    // prevents duplicate execution).
    const needsKick =
      Boolean(repository.installation_id) &&
      isGitHubAppConfigured() &&
      (isJobClaimable(syncJob) || isJobClaimable(scanJob))

    if (needsKick) {
      after(async () => {
        try {
          await processJobBatch(
            createServiceClient(),
            `after-poll-${randomUUID().slice(0, 8)}`,
            {
              repositoryId: id,
              onlyRepository: true,
              maxSteps: 8,
              maxDurationMs: 45_000,
            }
          )
        } catch (err) {
          console.error('Background poll kick after() failed:', err)
        }
      })
    }

    const syncProgress = buildJobProgress(syncJob)
    const scanProgress = buildJobProgress(scanJob, {
      latestScanFilesScanned: latestScanRes.data?.files_scanned ?? null,
    })

    return NextResponse.json({
      repository: {
        id: repository.id,
        sync_status: repository.sync_status,
        sync_error: repository.sync_error,
        last_synced_at: repository.last_synced_at,
      },
      sync: syncProgress,
      scan: scanProgress,
    })
  } catch (error) {
    console.error('Failed to fetch repository job status:', error)
    return NextResponse.json(
      { error: 'Failed to fetch job status' },
      { status: 500 }
    )
  }
}
