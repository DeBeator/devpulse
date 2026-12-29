import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; reportId: string }> }
) {
  try {
    const { id, reportId } = await params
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

    const { error } = await supabase
      .from('client_reports')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', reportId)
      .eq('repository_id', id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ revoked: true })
  } catch (error) {
    console.error('Failed to revoke client report:', error)
    return NextResponse.json({ error: 'Failed to revoke report' }, { status: 500 })
  }
}
