import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { validateTaskSnooze } from '@/lib/tasks/snooze'
import { NextRequest, NextResponse } from 'next/server'

const VALID_STATUSES = new Set(['open', 'done', 'dismissed', 'snoozed'])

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

    const body = (await request.json().catch(() => null)) as {
      status?: string
      snoozed_until?: unknown
      snooze_reason?: unknown
    } | null

    if (!body?.status || !VALID_STATUSES.has(body.status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
    }

    let snoozedUntil: string | null = null
    let snoozeReason: string | null = null

    if (body.status === 'snoozed') {
      const validation = validateTaskSnooze(
        body.snoozed_until,
        body.snooze_reason
      )
      if (!validation.ok) {
        return NextResponse.json({ error: validation.error }, { status: 400 })
      }
      snoozedUntil = validation.snoozedUntil
      snoozeReason = validation.snoozeReason
    }

    const serviceClient = createServiceClient()
    const { data: repository } = await serviceClient
      .from('repositories')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!repository) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    const { data: updated, error } = await serviceClient
      .from('fix_tasks')
      .update({
        status: body.status,
        resolved_at: body.status === 'done' ? new Date().toISOString() : null,
        snoozed_until: body.status === 'snoozed' ? snoozedUntil : null,
        snooze_reason: body.status === 'snoozed' ? snoozeReason : null,
      })
      .eq('id', taskId)
      .eq('repository_id', id)
      .select()
      .maybeSingle()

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
