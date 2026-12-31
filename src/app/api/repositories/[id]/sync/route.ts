import { randomUUID } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isGitHubAppConfigured } from '@/lib/github/app'
import { enqueueJob, processJobBatch } from '@/lib/jobs/queue'
import { after, NextRequest, NextResponse } from 'next/server'

export const maxDuration = 60

export async function POST(
  request: NextRequest,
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

    if (!isGitHubAppConfigured()) {
      return NextResponse.json(
        { error: 'GitHub App is not configured on the server.' },
        { status: 503 }
      )
    }

    const { data: repository, error: repoError } = await supabase
      .from('repositories')
      .select('id, full_name, installation_id')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    if (repoError || !repository) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    if (!repository.installation_id) {
      return NextResponse.json(
        {
          error:
            'This repository was connected with legacy OAuth. Reinstall the DevPulse GitHub App to continue.',
          needs_reinstall: true,
        },
        { status: 400 }
      )
    }

    const serviceClient = createServiceClient()
    const job = await enqueueJob(serviceClient, repository.id, 'sync')

    after(async () => {
      try {
        await processJobBatch(
          createServiceClient(),
          `after-sync-${randomUUID().slice(0, 8)}`,
          {
            repositoryId: repository.id,
            onlyRepository: true,
            maxSteps: 8,
            maxDurationMs: 45_000,
          }
        )
      } catch (err) {
        console.error('Background sync after() failed:', err)
      }
    })

    return NextResponse.json(
      { queued: true, job_id: job.id, already_queued: job.alreadyQueued },
      { status: 202 }
    )
  } catch (error) {
    console.error('Failed to enqueue sync:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to enqueue sync' },
      { status: 500 }
    )
  }
}
