import type { SupabaseClient } from '@supabase/supabase-js'
import { classifyTaskForReport } from '@/lib/tasks/snooze'
import {
  buildMonthlyClientReportSnapshot,
  getPeriodBounds,
  type MonthlyClientReportSnapshot,
  type RepoMonthlySourceData,
} from './monthly-client-report'

export async function loadClientMonthlySnapshot(
  supabase: SupabaseClient,
  params: {
    userId: string
    clientId: string
    clientName: string
    periodMonth: string
    maintainerNote: string
    generatedAt?: string
    expiresAt?: string
  }
): Promise<MonthlyClientReportSnapshot> {
  const { startIso, endIso } = getPeriodBounds(params.periodMonth)

  const { data: repos, error: reposError } = await supabase
    .from('repositories')
    .select('id, full_name')
    .eq('user_id', params.userId)
    .eq('client_id', params.clientId)
    .eq('access_revoked', false)
    .not('installation_id', 'is', null)
    .order('full_name', { ascending: true })

  if (reposError) {
    throw new Error(`Failed to load client repositories: ${reposError.message}`)
  }

  const activeRepos = repos ?? []
  const repoIds = activeRepos.map((r) => r.id)

  if (repoIds.length === 0) {
    return buildMonthlyClientReportSnapshot({
      clientName: params.clientName,
      periodMonth: params.periodMonth,
      maintainerNote: params.maintainerNote,
      generatedAt: params.generatedAt,
      expiresAt: params.expiresAt,
      repositories: [],
    })
  }

  // Strictly avoid selecting commit messages, contributor emails, or secret file paths
  const [
    scoresRes,
    openTasksRes,
    doneTasksRes,
    openFindingsRes,
    resolvedFindingsRes,
    mergedPrsRes,
    closedIssuesRes,
    releasesRes,
  ] = await Promise.all([
    supabase
      .from('health_scores')
      .select('repository_id, overall, security, calculated_at')
      .in('repository_id', repoIds)
      .lt('calculated_at', endIso)
      .order('calculated_at', { ascending: false }),
    supabase
      .from('fix_tasks')
      .select('repository_id, severity, category, title, status, snoozed_until')
      .in('repository_id', repoIds)
      .in('status', ['open', 'snoozed']),
    supabase
      .from('fix_tasks')
      .select('repository_id, severity, category, title, resolved_at')
      .in('repository_id', repoIds)
      .eq('status', 'done')
      .gte('resolved_at', startIso)
      .lt('resolved_at', endIso),
    supabase
      .from('security_findings')
      .select('repository_id, severity')
      .in('repository_id', repoIds)
      .eq('status', 'open'),
    supabase
      .from('security_findings')
      .select('repository_id, severity, resolved_at')
      .in('repository_id', repoIds)
      .eq('status', 'resolved')
      .gte('resolved_at', startIso)
      .lt('resolved_at', endIso),
    supabase
      .from('pull_requests')
      .select('repository_id')
      .in('repository_id', repoIds)
      .eq('merged', true)
      .gte('merged_at', startIso)
      .lt('merged_at', endIso),
    supabase
      .from('issues')
      .select('repository_id')
      .in('repository_id', repoIds)
      .eq('state', 'closed')
      .gte('closed_at', startIso)
      .lt('closed_at', endIso),
    supabase
      .from('releases')
      .select('repository_id, tag_name, published_at')
      .in('repository_id', repoIds)
      .eq('prerelease', false)
      .eq('draft', false)
      .gte('published_at', startIso)
      .lt('published_at', endIso)
      .order('published_at', { ascending: false }),
  ])

  const queryErrors: Array<[string, { message: string } | null]> = [
    ['health_scores', scoresRes.error],
    ['fix_tasks (open)', openTasksRes.error],
    ['fix_tasks (done)', doneTasksRes.error],
    ['security_findings (open)', openFindingsRes.error],
    ['security_findings (resolved)', resolvedFindingsRes.error],
    ['pull_requests', mergedPrsRes.error],
    ['issues', closedIssuesRes.error],
    ['releases', releasesRes.error],
  ]

  for (const [label, err] of queryErrors) {
    if (err) {
      throw new Error(`Failed to load ${label} for monthly report: ${err.message}`)
    }
  }

  const sources: RepoMonthlySourceData[] = activeRepos.map((repo) => {
    const repoScores = (scoresRes.data ?? []).filter((s) => s.repository_id === repo.id)
    const inPeriodScores = repoScores.filter((s) => s.calculated_at >= startIso)
    const prePeriodScore = repoScores.find((s) => s.calculated_at < startIso)

    const selectedScores: RepoMonthlySourceData['scores'] = []
    if (repoScores[0]) {
      selectedScores.push(repoScores[0])
    }
    if (prePeriodScore && prePeriodScore.calculated_at !== repoScores[0]?.calculated_at) {
      selectedScores.push(prePeriodScore)
    } else if (inPeriodScores.length > 1) {
      selectedScores.push(inPeriodScores[inPeriodScores.length - 1])
    }

    return {
      id: repo.id,
      full_name: repo.full_name,
      scores: selectedScores,
      openTasks: (openTasksRes.data ?? [])
        .filter((t) => t.repository_id === repo.id)
        .flatMap((t) => {
          const { included, deferred } = classifyTaskForReport(
            t.status ?? 'open',
            t.snoozed_until
          )
          if (!included) return []
          return [
            {
              severity: t.severity as 'critical' | 'high' | 'medium' | 'low',
              category: t.category,
              title: t.title,
              ...(deferred ? { deferred: true } : {}),
            },
          ]
        }),
      doneTasksInPeriod: (doneTasksRes.data ?? [])
        .filter((t) => t.repository_id === repo.id && Boolean(t.resolved_at))
        .map((t) => ({
          severity: t.severity as 'critical' | 'high' | 'medium' | 'low',
          category: t.category,
          title: t.title,
          resolved_at: t.resolved_at as string,
        })),
      openFindings: (openFindingsRes.data ?? [])
        .filter((f) => f.repository_id === repo.id)
        .map((f) => ({
          severity: f.severity as 'critical' | 'high' | 'medium' | 'low',
        })),
      resolvedFindings: (resolvedFindingsRes.data ?? [])
        .filter((f) => f.repository_id === repo.id)
        .map((f) => ({
          severity: f.severity as 'critical' | 'high' | 'medium' | 'low',
          resolved_at: f.resolved_at,
        })),
      mergedPrCount: (mergedPrsRes.data ?? []).filter((p) => p.repository_id === repo.id).length,
      closedIssueCount: (closedIssuesRes.data ?? []).filter((i) => i.repository_id === repo.id).length,
      releases: (releasesRes.data ?? [])
        .filter((r) => r.repository_id === repo.id)
        .map((r) => ({ tag_name: r.tag_name, published_at: r.published_at })),
    }
  })

  return buildMonthlyClientReportSnapshot({
    clientName: params.clientName,
    periodMonth: params.periodMonth,
    maintainerNote: params.maintainerNote,
    generatedAt: params.generatedAt,
    expiresAt: params.expiresAt,
    repositories: sources,
  })
}
