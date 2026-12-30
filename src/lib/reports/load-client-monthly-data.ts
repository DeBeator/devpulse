import type { SupabaseClient } from '@supabase/supabase-js'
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

  const { data: repos } = await supabase
    .from('repositories')
    .select('id, full_name')
    .eq('user_id', params.userId)
    .eq('client_id', params.clientId)
    .eq('access_revoked', false)
    .not('installation_id', 'is', null)
    .order('full_name', { ascending: true })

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
  const [scoresRes, tasksRes, openFindingsRes, resolvedFindingsRes, mergedPrsRes, closedIssuesRes, releasesRes] =
    await Promise.all([
      supabase
        .from('health_scores')
        .select('repository_id, overall, security, calculated_at')
        .in('repository_id', repoIds)
        .lt('calculated_at', endIso)
        .order('calculated_at', { ascending: false }),
      supabase
        .from('fix_tasks')
        .select('repository_id, severity, category, title, status, updated_at')
        .in('repository_id', repoIds),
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
        .eq('is_prerelease', false)
        .gte('published_at', startIso)
        .lt('published_at', endIso)
        .order('published_at', { ascending: false }),
    ])

  const sources: RepoMonthlySourceData[] = activeRepos.map((repo) => {
    const repoScores = (scoresRes.data ?? []).filter((s) => s.repository_id === repo.id)
    const inPeriodScores = repoScores.filter((s) => s.calculated_at >= startIso)
    const prePeriodScore = repoScores.find((s) => s.calculated_at < startIso)

    // Latest score up to end of period + earlier baseline (either pre-period or earliest in period)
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
      tasks: (tasksRes.data ?? [])
        .filter((t) => t.repository_id === repo.id)
        .map((t) => ({
          severity: t.severity as 'critical' | 'high' | 'medium' | 'low',
          category: t.category,
          title: t.title,
          status: t.status,
          updated_at: t.updated_at,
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
