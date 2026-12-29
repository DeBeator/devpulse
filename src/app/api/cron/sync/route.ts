import { timingSafeEqual } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { getInstallationOctokit, isGitHubAppConfigured } from '@/lib/github/app'
import { syncRepositoryData } from '@/lib/github/sync-service'
import { NextResponse } from 'next/server'

function verifyCronAuth(authHeader: string | null, secret: string | undefined): boolean {
  if (!secret || !authHeader) return false
  const expected = `Bearer ${secret}`
  const a = Buffer.from(authHeader, 'utf-8')
  const b = Buffer.from(expected, 'utf-8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'CRON_SECRET not configured' }, { status: 500 })
  }

  const authHeader = request.headers.get('authorization')
  if (!verifyCronAuth(authHeader, secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!isGitHubAppConfigured()) {
    return NextResponse.json(
      { error: 'GitHub App is not configured' },
      { status: 503 }
    )
  }

  const supabase = createServiceClient()

  const { data: repositories, error: repoErr } = await supabase
    .from('repositories')
    .select('id, full_name, user_id, last_synced_at, installation_id')

  if (repoErr) {
    return NextResponse.json({ error: repoErr.message }, { status: 500 })
  }

  if (!repositories || repositories.length === 0) {
    return NextResponse.json({ message: 'No repositories to sync' })
  }

  const results = []

  for (const repo of repositories) {
    if (!repo.installation_id) {
      results.push({
        repo: repo.full_name,
        status: 'skipped',
        reason: 'needs_reinstall',
      })
      continue
    }

    try {
      const octokit = await getInstallationOctokit(repo.installation_id)
      const counts = await syncRepositoryData(supabase, octokit, repo, {
        incremental: true,
      })

      results.push({ repo: repo.full_name, status: 'synced', commits: counts.commits })
    } catch (error) {
      console.error(`Sync failed for ${repo.full_name}:`, error)
      results.push({
        repo: repo.full_name,
        status: 'error',
        error: error instanceof Error ? error.message : 'Sync failed',
      })
    }
  }

  return NextResponse.json({ synced: results.length, results })
}
