import { timingSafeEqual } from 'crypto'
import { Resend } from 'resend'
import { createServiceClient } from '@/lib/supabase/service'
import { isEmailDigestEnabled } from '@/lib/email/digest-flag'
import { classifyTaskForReport } from '@/lib/tasks/snooze'
import { getInstallationOctokit, isGitHubAppConfigured } from '@/lib/github/app'
import {
  isRateLimitOrServerError,
  revokeRepoAccess,
  verifyUserIdCollaboratorPermission,
} from '@/lib/github/repo-access'
import { NextResponse } from 'next/server'

function verifySecret(authHeader: string | null, secret: string | undefined): boolean {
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
  if (!verifySecret(request.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!isEmailDigestEnabled()) {
    return NextResponse.json({
      skipped: true,
      sent: 0,
      reason: 'ENABLE_EMAIL_DIGEST is not enabled',
    })
  }

  const resendKey = process.env.RESEND_API_KEY
  if (!resendKey) {
    return NextResponse.json({
      skipped: true,
      reason: 'RESEND_API_KEY not configured',
    })
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  const fromEmail =
    process.env.RESEND_FROM_EMAIL || 'DevPulse <onboarding@resend.dev>'
  const resend = new Resend(resendKey)
  const supabase = createServiceClient()
  const appConfigured = isGitHubAppConfigured()

  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, digest_unsubscribe_token')
    .eq('weekly_digest_enabled', true)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  let sent = 0
  for (const profile of profiles ?? []) {
    if (!profile.email) continue

    const [{ data: repos }, { data: ghAccount }] = await Promise.all([
      supabase
        .from('repositories')
        .select('id, full_name, installation_id, access_revoked')
        .eq('user_id', profile.id)
        .eq('access_revoked', false),
      supabase
        .from('github_accounts')
        .select('github_id')
        .eq('user_id', profile.id)
        .maybeSingle(),
    ])

    if (!repos || repos.length === 0) continue

    const githubId = ghAccount?.github_id ? Number(ghAccount.github_id) : null
    const activeRepos: typeof repos = []

    for (const repo of repos) {
      if (appConfigured && repo.installation_id && githubId) {
        const [owner, name] = repo.full_name.split('/')
        if (owner && name) {
          let octokit
          try {
            octokit = await getInstallationOctokit(repo.installation_id)
          } catch (tokenErr: unknown) {
            const e = tokenErr as {
              status?: number
              message?: string
              response?: { headers?: Record<string, string | number | undefined> }
            }
            if (
              !isRateLimitOrServerError(e?.status, e?.response?.headers, e?.message) &&
              (e?.status === 401 || e?.status === 403 || e?.status === 404)
            ) {
              await revokeRepoAccess(supabase, repo.id)
              continue
            }
            // Rate limit / 5xx: do not revoke and do not abort the rest of the run
            activeRepos.push(repo)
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
            continue
          }
        }
      }
      activeRepos.push(repo)
    }

    if (activeRepos.length === 0) continue

    const repoIds = activeRepos.map((r) => r.id)
    const [scoresRes, tasksRes] = await Promise.all([
      supabase
        .from('health_scores')
        .select('repository_id, overall, calculated_at')
        .in('repository_id', repoIds)
        .order('calculated_at', { ascending: false }),
      supabase
        .from('fix_tasks')
        .select('repository_id, severity, title, status, snoozed_until')
        .in('repository_id', repoIds)
        .in('status', ['open', 'snoozed']),
    ])

    const latestScore = new Map<string, number>()
    for (const row of scoresRes.data ?? []) {
      if (!latestScore.has(row.repository_id)) {
        latestScore.set(row.repository_id, row.overall)
      }
    }

    const lines = activeRepos.map((r) => {
      const score = latestScore.get(r.id)
      const repoTasks = (tasksRes.data ?? []).filter(
        (t) => t.repository_id === r.id
      )
      let openCount = 0
      let deferredCount = 0
      for (const t of repoTasks) {
        const { included, deferred } = classifyTaskForReport(
          t.status ?? 'open',
          t.snoozed_until
        )
        if (!included) continue
        openCount++
        if (deferred) deferredCount++
      }
      const deferredNote =
        deferredCount > 0 ? `, ${deferredCount} deferred` : ''
      return `- ${r.full_name}: ${score !== undefined ? `${score}/100` : 'No score'} (${openCount} open task${openCount === 1 ? '' : 's'}${deferredNote})`
    })

    const unsubUrl = `${appUrl}/api/digest/unsubscribe?token=${encodeURIComponent(
      profile.digest_unsubscribe_token ?? ''
    )}`

    await resend.emails.send({
      from: fromEmail,
      to: profile.email,
      subject: 'Your weekly DevPulse maintenance summary',
      text: [
        `Hi ${profile.full_name || 'there'},`,
        '',
        'Here is your weekly repository summary:',
        '',
        ...lines,
        '',
        `Open dashboard: ${appUrl}/dashboard`,
        '',
        `One-click unsubscribe: ${unsubUrl}`,
      ].join('\n'),
      headers: {
        'List-Unsubscribe': `<${unsubUrl}>`,
      },
    })
    sent++
  }

  return NextResponse.json({ ok: true, sent })
}
