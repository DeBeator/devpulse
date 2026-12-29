import { verifyWebhookSignature } from '@/lib/github/webhook'
import { createServiceClient } from '@/lib/supabase/service'
import { enqueueJob } from '@/lib/jobs/queue'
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

const SYNC_EVENTS = new Set([
  'push',
  'pull_request',
  'pull_request_review',
  'issues',
  'release',
])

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
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }

    if (event === 'ping') {
      return NextResponse.json({ ok: true })
    }

    const body = JSON.parse(payload) as GitHubWebhookBody
    const supabase = createServiceClient()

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

    if (!body.repository || !event || !SYNC_EVENTS.has(event)) {
      return NextResponse.json({ ok: true })
    }

    // Multi-user support: find ALL connected users' rows for this GitHub repository
    const { data: repositories } = await supabase
      .from('repositories')
      .select('id, installation_id')
      .eq('github_id', body.repository.id)

    if (!repositories || repositories.length === 0) {
      return NextResponse.json({ ok: true })
    }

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
      .select('id')
      .single()

    // Enqueue incremental sync jobs for ALL connected users' repositories
    let queuedCount = 0
    for (const target of repositories) {
      if (!target.installation_id && body.installation?.id) {
        await supabase
          .from('repositories')
          .update({ installation_id: body.installation.id })
          .eq('id', target.id)
      }
      await enqueueJob(supabase, target.id, 'sync')
      queuedCount++
    }

    if (webhookEvent) {
      await supabase
        .from('webhook_events')
        .update({ processed: true, processed_at: new Date().toISOString() })
        .eq('id', webhookEvent.id)
    }

    return NextResponse.json({ ok: true, queued_repositories: queuedCount })
  } catch (error) {
    console.error('Webhook handler error:', error)
    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 }
    )
  }
}
