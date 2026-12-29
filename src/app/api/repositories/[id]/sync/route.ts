import { createClient } from '@/lib/supabase/server'
import { getInstallationOctokit, isGitHubAppConfigured } from '@/lib/github/app'
import { syncRepositoryData } from '@/lib/github/sync-service'
import { NextRequest, NextResponse } from 'next/server'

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
      .select('id, full_name, last_synced_at, installation_id')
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

    const octokit = await getInstallationOctokit(repository.installation_id)
    const synced = await syncRepositoryData(supabase, octokit, repository)

    return NextResponse.json({ success: true, synced })
  } catch (error) {
    console.error('Sync failed:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Sync failed' },
      { status: 500 }
    )
  }
}
