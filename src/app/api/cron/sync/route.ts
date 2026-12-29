import { timingSafeEqual } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { getInstallationOctokit, isGitHubAppConfigured } from '@/lib/github/app'
import { revokeRepoAccess } from '@/lib/github/repo-access'
import { enqueueJob, processJobBatch } from '@/lib/jobs/queue'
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

  if (!verifyCronAuth(request.headers.get('authorization'), secret)) {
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
    .select('id, full_name, installation_id, access_revoked')
    .not('installation_id', 'is', null)
    .eq('access_revoked', false)

  if (repoErr) {
    return NextResponse.json({ error: repoErr.message }, { status: 500 })
  }

  let enqueued = 0
  let revoked = 0
  for (const repo of repositories ?? []) {
    try {
      // Periodically verify the installation still has access to this repo
      const [owner, name] = repo.full_name.split('/')
      if (owner && name && repo.installation_id) {
        try {
          const octokit = await getInstallationOctokit(repo.installation_id)
          await octokit.repos.get({ owner, repo: name })
        } catch (accessErr: unknown) {
          const status = (accessErr as { status?: number })?.status
          if (status === 401 || status === 403 || status === 404) {
            await revokeRepoAccess(supabase, repo.id)
            revoked++
            continue
          }
        }
      }

      const res = await enqueueJob(supabase, repo.id, 'sync')
      if (!res.alreadyQueued) enqueued++
    } catch (err) {
      console.error(`Failed to enqueue sync for ${repo.full_name}:`, err)
    }
  }

  const batch = await processJobBatch(supabase, `cron-${Date.now()}`, {
    maxSteps: 4,
    maxDurationMs: 20_000,
  })

  return NextResponse.json({
    repositories: repositories?.length ?? 0,
    enqueued,
    revoked,
    batch,
  })
}
