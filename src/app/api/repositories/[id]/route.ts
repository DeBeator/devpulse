import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { NextRequest, NextResponse } from 'next/server'

export async function DELETE(
  _request: NextRequest,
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

    const { data: repo } = await supabase
      .from('repositories')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!repo) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    // Deleting the repository cascades to commits, PRs, issues, releases, contributors,
    // health_scores, insights, security_scans, security_findings, sync_jobs,
    // webhook_events, fix_tasks, and client_reports.
    const serviceClient = createServiceClient()
    const { error: deleteErr } = await serviceClient
      .from('repositories')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)

    if (deleteErr) {
      return NextResponse.json(
        { error: `Failed to disconnect repository: ${deleteErr.message}` },
        { status: 500 }
      )
    }

    return NextResponse.json({ deleted: true, id })
  } catch (error) {
    console.error('Disconnect repository failed:', error)
    return NextResponse.json(
      { error: 'Failed to disconnect repository' },
      { status: 500 }
    )
  }
}
