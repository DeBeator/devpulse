import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { buildFixTasks, TASK_SEVERITY_ORDER, type TaskSeverity } from '@/lib/tasks/builder'
import { isSnoozeExpired } from '@/lib/tasks/snooze'
import { guardRepositoryAccess } from '@/lib/github/require-repo-access'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(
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

    const { data: repository } = await supabase
      .from('repositories')
      .select('id, github_id, installation_id, access_verified_at, access_revoked')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!repository) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    const denied = await guardRepositoryAccess(request, supabase, repository)
    if (denied) return denied

    const { data: tasks, error } = await supabase
      .from('fix_tasks')
      .select('*')
      .eq('repository_id', id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Auto-reopen tasks whose snooze window has elapsed
    const expiredIds = (tasks ?? [])
      .filter((t) => isSnoozeExpired(t.status, t.snoozed_until))
      .map((t) => t.id)

    let normalizedTasks = tasks ?? []
    if (expiredIds.length > 0) {
      const serviceClient = createServiceClient()
      await serviceClient
        .from('fix_tasks')
        .update({ status: 'open', snoozed_until: null, snooze_reason: null })
        .in('id', expiredIds)
        .eq('repository_id', id)

      const expiredSet = new Set(expiredIds)
      normalizedTasks = normalizedTasks.map((t) =>
        expiredSet.has(t.id)
          ? { ...t, status: 'open', snoozed_until: null, snooze_reason: null }
          : t
      )
    }

    const sorted = [...normalizedTasks].sort(
      (a, b) =>
        (TASK_SEVERITY_ORDER[a.severity as TaskSeverity] ?? 99) -
        (TASK_SEVERITY_ORDER[b.severity as TaskSeverity] ?? 99)
    )

    return NextResponse.json({ tasks: sorted })
  } catch (error) {
    console.error('Failed to fetch fix tasks:', error)
    return NextResponse.json({ error: 'Failed to fetch tasks' }, { status: 500 })
  }
}

export async function POST(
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

    const { data: repository } = await supabase
      .from('repositories')
      .select('id, full_name, default_branch, has_readme')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!repository) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    const [prsRes, issuesRes, findingsRes, insightsRes, existingRes] =
      await Promise.all([
        supabase
          .from('pull_requests')
          .select('number, title, state, opened_at, review_comments')
          .eq('repository_id', id)
          .eq('state', 'open'),
        supabase
          .from('issues')
          .select('number, title, state, opened_at')
          .eq('repository_id', id)
          .eq('state', 'open'),
        supabase
          .from('security_findings')
          .select('id, file_path, line_number, secret_type, severity')
          .eq('repository_id', id)
          .eq('status', 'open'),
        supabase
          .from('insights')
          .select('severity, category, title, description, recommendation')
          .eq('repository_id', id)
          .eq('status', 'active'),
        supabase
          .from('fix_tasks')
          .select('task_key, status, snoozed_until, snooze_reason')
          .eq('repository_id', id),
      ])

    const generated = buildFixTasks({
      repoFullName: repository.full_name,
      defaultBranch: repository.default_branch,
      hasReadme: Boolean(repository.has_readme),
      pullRequests: prsRes.data ?? [],
      issues: issuesRes.data ?? [],
      findings: findingsRes.data ?? [],
      insights: insightsRes.data ?? [],
    })

    const existingMap = new Map(
      (existingRes.data ?? []).map((t) => [t.task_key, t])
    )

    if (generated.length > 0) {
      const serviceClient = createServiceClient()
      const { error: upsertErr } = await serviceClient.from('fix_tasks').upsert(
        generated.map((t) => {
          const prev = existingMap.get(t.task_key)
          const expired =
            prev && isSnoozeExpired(prev.status, prev.snoozed_until)
          const nextStatus = expired ? 'open' : (prev?.status ?? 'open')
          return {
            repository_id: id,
            task_key: t.task_key,
            severity: t.severity,
            category: t.category,
            title: t.title,
            reason: t.reason,
            score_impact: t.score_impact,
            target_url: t.target_url,
            target_label: t.target_label,
            status: nextStatus,
            snoozed_until:
              nextStatus === 'snoozed' ? (prev?.snoozed_until ?? null) : null,
            snooze_reason:
              nextStatus === 'snoozed' ? (prev?.snooze_reason ?? null) : null,
          }
        }),
        { onConflict: 'repository_id,task_key' }
      )

      if (upsertErr) {
        return NextResponse.json(
          { error: `Failed to save fix tasks: ${upsertErr.message}` },
          { status: 500 }
        )
      }
    }

    const { data: allTasks } = await supabase
      .from('fix_tasks')
      .select('*')
      .eq('repository_id', id)

    const sorted = [...(allTasks ?? [])].sort(
      (a, b) =>
        (TASK_SEVERITY_ORDER[a.severity as TaskSeverity] ?? 99) -
        (TASK_SEVERITY_ORDER[b.severity as TaskSeverity] ?? 99)
    )

    return NextResponse.json({ tasks: sorted })
  } catch (error) {
    console.error('Failed to build fix tasks:', error)
    return NextResponse.json({ error: 'Failed to build tasks' }, { status: 500 })
  }
}
