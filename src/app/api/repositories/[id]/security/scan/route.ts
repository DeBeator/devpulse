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

    const { data: repository } = await supabase
      .from('repositories')
      .select('id, installation_id')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    if (!repository) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    if (!repository.installation_id) {
      return NextResponse.json(
        {
          error:
            'This repository needs the DevPulse GitHub App installed before scanning.',
          needs_reinstall: true,
        },
        { status: 400 }
      )
    }

    const serviceClient = createServiceClient()
    const job = await enqueueJob(serviceClient, repository.id, 'scan')

    after(async () => {
      try {
        await processJobBatch(
          createServiceClient(),
          `after-scan-${randomUUID().slice(0, 8)}`,
          {
            repositoryId: repository.id,
            onlyRepository: true,
            maxSteps: 4,
            maxDurationMs: 45_000,
          }
        )
      } catch (err) {
        console.error('Background scan after() failed:', err)
      }
    })

    return NextResponse.json(
      {
        queued: true,
        job_id: job.id,
        already_queued: job.alreadyQueued,
      },
      { status: 202 }
    )
  } catch (error) {
    console.error('Failed to enqueue security scan:', error)
    return NextResponse.json(
      { error: 'Failed to enqueue security scan' },
      { status: 500 }
    )
  }
}
