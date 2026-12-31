import { createClient } from '@/lib/supabase/server'
import {
  buildJobProgress,
  type RawSyncJobRow,
} from '@/lib/jobs/progress'
import { NextRequest, NextResponse } from 'next/server'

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
      .select('id, sync_status, sync_error, last_synced_at')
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
          'id, repository_id, job_type, status, attempts, max_attempts, next_run_at, cursor, error, created_at, started_at, completed_at'
        )
        .eq('repository_id', id)
        .eq('job_type', 'sync')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('sync_jobs')
        .select(
          'id, repository_id, job_type, status, attempts, max_attempts, next_run_at, cursor, error, created_at, started_at, completed_at'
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

    const syncProgress = buildJobProgress(
      (syncJobRes.data as RawSyncJobRow | null) ?? null
    )
    const scanProgress = buildJobProgress(
      (scanJobRes.data as RawSyncJobRow | null) ?? null,
      {
        latestScanFilesScanned: latestScanRes.data?.files_scanned ?? null,
      }
    )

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
