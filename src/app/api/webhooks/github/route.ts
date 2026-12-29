import { verifyWebhookSignature } from '@/lib/github/webhook'
import { createServiceClient } from '@/lib/supabase/service'
import { getInstallationOctokit, isGitHubAppConfigured } from '@/lib/github/app'
import {
  syncCommits,
  syncPullRequests,
  syncIssues,
  syncReleases,
} from '@/lib/github/sync'
import { NextRequest, NextResponse } from 'next/server'

interface GitHubWebhookBody {
  action?: string
  installation?: {
    id: number
    account?: { login?: string; type?: string }
  }
  repository?: {
    id: number
    full_name: string
    owner: { login: string }
  }
  repositories_removed?: Array<{ id: number; full_name: string }>
}

export async function POST(request: NextRequest) {
  try {
    const payload = await request.text()
    const signature = request.headers.get('x-hub-signature-256')
    const event = request.headers.get('x-github-event')
    const deliveryId = request.headers.get('x-github-delivery')

    const secret = process.env.GITHUB_WEBHOOK_SECRET
    if (!secret) {
      console.error('GITHUB_WEBHOOK_SECRET not configured')
      return NextResponse.json(
        { error: 'Webhook secret not configured' },
        { status: 500 }
      )
    }

    if (!verifyWebhookSignature(payload, signature, secret)) {
      console.warn('Invalid webhook signature')
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }

    if (event === 'ping') {
      return NextResponse.json({ ok: true })
    }

    const body = JSON.parse(payload) as GitHubWebhookBody
    const supabase = createServiceClient()

    // Handle GitHub App installation lifecycle events
    if (event === 'installation' && body.installation?.id) {
      const installationId = body.installation.id
      if (body.action === 'deleted') {
        await supabase
          .from('github_installations')
          .delete()
          .eq('installation_id', installationId)
        await supabase
          .from('repositories')
          .update({
            installation_id: null,
            sync_status: 'error',
            sync_error: 'GitHub App installation was removed. Reinstall to continue.',
          })
          .eq('installation_id', installationId)
      } else if (body.action === 'suspend') {
        await supabase
          .from('github_installations')
          .update({ suspended: true })
          .eq('installation_id', installationId)
      } else if (body.action === 'unsuspend') {
        await supabase
          .from('github_installations')
          .update({ suspended: false })
          .eq('installation_id', installationId)
      }
      return NextResponse.json({ ok: true })
    }

    // Handle repositories removed from an installation
    if (
      event === 'installation_repositories' &&
      body.installation?.id &&
      body.action === 'removed' &&
      Array.isArray(body.repositories_removed)
    ) {
      const removedIds = body.repositories_removed.map((r) => r.id)
      if (removedIds.length > 0) {
        await supabase
          .from('repositories')
          .update({
            installation_id: null,
            sync_status: 'error',
            sync_error:
              'Repository was removed from the GitHub App installation. Reinstall to continue.',
          })
          .eq('installation_id', body.installation.id)
          .in('github_id', removedIds)
      }
      return NextResponse.json({ ok: true })
    }

    if (!body.repository) {
      return NextResponse.json({ ok: true })
    }

    if (!isGitHubAppConfigured()) {
      return NextResponse.json({ ok: true, skipped: 'app_not_configured' })
    }

    // Find ALL connected users' rows for this repository (multi-user support)
    const { data: repositories } = await supabase
      .from('repositories')
      .select('id, user_id, full_name, installation_id')
      .eq('github_id', body.repository.id)

    if (!repositories || repositories.length === 0) {
      return NextResponse.json({ ok: true })
    }

    // Idempotency check
    if (deliveryId) {
      const { data: existing } = await supabase
        .from('webhook_events')
        .select('id')
        .eq('github_delivery_id', deliveryId)
        .maybeSingle()

      if (existing) {
        return NextResponse.json({ ok: true, duplicate: true })
      }
    }

    const { data: webhookEvent } = await supabase
      .from('webhook_events')
      .insert({
        repository_id: repositories[0].id,
        event_type: event,
        action: body.action ?? null,
        github_delivery_id: deliveryId,
        processed: false,
      })
      .select()
      .single()

    const installationId =
      body.installation?.id ?? repositories.find((r) => r.installation_id)?.installation_id

    if (!installationId) {
      if (webhookEvent) {
        await supabase
          .from('webhook_events')
          .update({ processed: false, error: 'No GitHub App installation_id available' })
          .eq('id', webhookEvent.id)
      }
      return NextResponse.json({ ok: true })
    }

    const [owner, repo] = body.repository.full_name.split('/')
    const octokit = await getInstallationOctokit(installationId)

    try {
      // Fetch once from GitHub, then fan out writes to ALL connected users' repository rows
      switch (event) {
        case 'push': {
          const since = new Date()
          since.setDate(since.getDate() - 1)
          const commits = await syncCommits(octokit, owner, repo, since.toISOString(), 2)
          if (commits.length > 0) {
            for (const target of repositories) {
              const { error } = await supabase.from('commits').upsert(
                commits.map((c) => ({ ...c, repository_id: target.id })),
                { onConflict: 'repository_id,sha' }
              )
              if (error) throw new Error(`Commits upsert failed: ${error.message}`)
            }
          }
          break
        }

        case 'pull_request':
        case 'pull_request_review': {
          const prs = await syncPullRequests(octokit, owner, repo, 2)
          if (prs.length > 0) {
            for (const target of repositories) {
              const { error } = await supabase.from('pull_requests').upsert(
                prs.map((pr) => ({ ...pr, repository_id: target.id })),
                { onConflict: 'repository_id,github_id' }
              )
              if (error) throw new Error(`PRs upsert failed: ${error.message}`)
            }
          }
          break
        }

        case 'issues': {
          const issues = await syncIssues(octokit, owner, repo, undefined, 2)
          if (issues.length > 0) {
            for (const target of repositories) {
              const { error } = await supabase.from('issues').upsert(
                issues.map((issue) => ({
                  ...issue,
                  repository_id: target.id,
                  labels: issue.labels,
                })),
                { onConflict: 'repository_id,github_id' }
              )
              if (error) throw new Error(`Issues upsert failed: ${error.message}`)
            }
          }
          break
        }

        case 'release': {
          const releases = await syncReleases(octokit, owner, repo, 2)
          if (releases.length > 0) {
            for (const target of repositories) {
              const { error } = await supabase.from('releases').upsert(
                releases.map((r) => ({ ...r, repository_id: target.id })),
                { onConflict: 'repository_id,github_id' }
              )
              if (error) throw new Error(`Releases upsert failed: ${error.message}`)
            }
          }
          break
        }

        default:
          break
      }

      const syncedAt = new Date().toISOString()
      for (const target of repositories) {
        await supabase
          .from('repositories')
          .update({ last_synced_at: syncedAt, sync_status: 'synced', sync_error: null })
          .eq('id', target.id)
      }

      if (webhookEvent) {
        await supabase
          .from('webhook_events')
          .update({ processed: true, processed_at: syncedAt })
          .eq('id', webhookEvent.id)
      }
    } catch (processError) {
      console.error('Webhook processing error:', processError)
      if (webhookEvent) {
        await supabase
          .from('webhook_events')
          .update({
            processed: false,
            error:
              processError instanceof Error
                ? processError.message
                : 'Processing failed',
          })
          .eq('id', webhookEvent.id)
      }
    }

    return NextResponse.json({ ok: true, updated_repositories: repositories.length })
  } catch (error) {
    console.error('Webhook handler error:', error)
    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 }
    )
  }
}
