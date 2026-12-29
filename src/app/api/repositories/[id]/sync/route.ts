import { createClient } from '@/lib/supabase/server'
import { createGitHubClient } from '@/lib/github/client'
import { getGitHubToken } from '@/lib/github/token'
import { syncRepositoryData } from '@/lib/github/sync-service'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const supabase = await createClient()

    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: repository, error: repoError } = await supabase
      .from('repositories')
      .select('id, full_name, last_synced_at')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    if (repoError || !repository) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    const accessToken = await getGitHubToken(user.id)
    if (!accessToken) {
      return NextResponse.json(
        { error: 'GitHub token not found. Please sign in again.' },
        { status: 401 }
      )
    }

    const octokit = createGitHubClient(accessToken)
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
