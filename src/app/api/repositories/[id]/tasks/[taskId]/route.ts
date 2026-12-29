import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

const VALID_STATUSES = new Set(['open', 'done', 'dismissed'])

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const { id, taskId } = await params
    const supabase = await createClient()

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = (await request.json()) as { status?: string }
    if (!body.status || !VALID_STATUSES.has(body.status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
    }

    const { data: repository } = await supabase
      .from('repositories')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!repository) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    const { data: updated, error } = await supabase
      .from('fix_tasks')
      .update({
        status: body.status,
        resolved_at: body.status === 'done' ? new Date().toISOString() : null,
      })
      .eq('id', taskId)
      .eq('repository_id', id)
      .select()
      .single()

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? 'Task not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({ task: updated })
  } catch (error) {
    console.error('Failed to update task:', error)
    return NextResponse.json({ error: 'Failed to update task' }, { status: 500 })
  }
}
