import { timingSafeEqual } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { getInstallationOctokit, isGitHubAppConfigured } from '@/lib/github/app'
import {
  isRateLimitOrServerError,
  revokeRepoAccess,
  verifyUserIdCollaboratorPermission,
} from '@/lib/github/repo-access'
import { enqueueJob, processJobBatch } from '@/lib/jobs/queue'
import { NextResponse } from 'next/server'

export const maxDuration = 60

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
    .select('id, user_id, full_name, installation_id, access_revoked')
    .not('installation_id', 'is', null)
    .eq('access_revoked', false)

  if (repoErr) {
    return NextResponse.json({ error: repoErr.message }, { status: 500 })
  }

  const userIds = Array.from(new Set((repositories ?? []).map((r) => r.user_id)))
  const githubIdByUser = new Map<string, number>()
  if (userIds.length > 0) {
    const { data: accounts } = await supabase
      .from('github_accounts')
      .select('user_id, github_id')
      .in('user_id', userIds)
    for (const acc of accounts ?? []) {
      if (acc.github_id) githubIdByUser.set(acc.user_id, Number(acc.github_id))
    }
  }

  let enqueued = 0
  let revoked = 0
  let deferred = 0

  for (const repo of repositories ?? []) {
    try {
      const [owner, name] = repo.full_name.split('/')
      const githubId = githubIdByUser.get(repo.user_id)

      if (owner && name && repo.installation_id && githubId) {
        let octokit
        try {
          octokit = await getInstallationOctokit(repo.installation_id)
        } catch (tokenErr: unknown) {
          const e = tokenErr as {
            status?: number
            message?: string
            response?: { headers?: Record<string, string | number | undefined> }
          }
          if (isRateLimitOrServerError(e?.status, e?.response?.headers, e?.message)) {
            deferred++
            continue
          }
          if (e?.status === 401 || e?.status === 403 || e?.status === 404) {
            await revokeRepoAccess(supabase, repo.id)
            revoked++
            continue
          }
          deferred++
          continue
        }

        const outcome = await verifyUserIdCollaboratorPermission(
          octokit,
          owner,
          name,
          githubId
        )

        if (outcome === 'revoked') {
          await revokeRepoAccess(supabase, repo.id)
          revoked++
          continue
        }

        if (outcome === 'retry') {
          deferred++
          continue
        }

        await supabase
          .from('repositories')
          .update({ access_verified_at: new Date().toISOString() })
          .eq('id', repo.id)
      }

      const res = await enqueueJob(supabase, repo.id, 'sync')
      if (!res.alreadyQueued) enqueued++
    } catch (err) {
      console.error(`Failed to process cron sync for ${repo.full_name}:`, err)
    }
  }

  const batch = await processJobBatch(supabase, `cron-${Date.now()}`, {
    maxSteps: 8,
    maxDurationMs: 45_000,
  })

  return NextResponse.json({
    repositories: repositories?.length ?? 0,
    enqueued,
    revoked,
    deferred,
    batch,
  })
}
