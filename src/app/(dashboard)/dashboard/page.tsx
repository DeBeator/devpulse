import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Plus,
  ShieldAlert,
} from 'lucide-react'
import CalculateHealthButton from './calculate-health-button'
import {
  AppStatePanel,
  getScoreMeta,
  SeverityBadge,
  SyncStatusBadge,
} from '@/components/app/status-badge'
import { TASK_SEVERITY_ORDER, type TaskSeverity } from '@/lib/tasks/builder'
import { formatUtcDateTime } from '@/lib/utils'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: repositories } = await supabase
    .from('repositories')
    .select('*')
    .eq('user_id', user.id)
    .eq('access_revoked', false)
    .order('created_at', { ascending: false })

  const repoIds = repositories?.map((r) => r.id) ?? []

  if (!repositories || repositories.length === 0) {
    return (
      <div className="py-12 max-w-xl mx-auto">
        <AppStatePanel
          icon={<GitBranch className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
          title="No repositories connected yet"
          description="Install the read-only GitHub App and connect your first client repository to generate a health score, secret scan, and weekly fix list."
          action={
            <Link
              href="/repositories"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Connect repository
            </Link>
          }
        />
      </div>
    )
  }

  const [healthRes, insightsRes, findingsRes, tasksRes] = await Promise.all([
    supabase
      .from('health_scores')
      .select('*')
      .in('repository_id', repoIds)
      .order('calculated_at', { ascending: false }),
    supabase
      .from('insights')
      .select('id, severity, title, repository_id, category')
      .in('repository_id', repoIds)
      .eq('status', 'active'),
    supabase
      .from('security_findings')
      .select('id, severity, secret_type, file_path, line_number, repository_id')
      .in('repository_id', repoIds)
      .eq('status', 'open'),
    supabase
      .from('fix_tasks')
      .select('id, repository_id, severity, category, title, score_impact, status')
      .in('repository_id', repoIds)
      .eq('status', 'open'),
  ])

  const repoMap = new Map(repositories.map((r) => [r.id, r]))

  // Latest score per repo
  const latestScores = new Map<string, NonNullable<typeof healthRes.data>[number]>()
  for (const score of healthRes.data ?? []) {
    if (!latestScores.has(score.repository_id)) {
      latestScores.set(score.repository_id, score)
    }
  }

  const allScores = Array.from(latestScores.values())
  const avgHealth =
    allScores.length > 0
      ? Math.round(allScores.reduce((a, b) => a + b.overall, 0) / allScores.length)
      : null
  const avgScoreMeta = getScoreMeta(avgHealth)

  const openTasks = [...(tasksRes.data ?? [])].sort(
    (a, b) =>
      (TASK_SEVERITY_ORDER[a.severity as TaskSeverity] ?? 99) -
      (TASK_SEVERITY_ORDER[b.severity as TaskSeverity] ?? 99)
  )

  const openFindings = findingsRes.data ?? []
  const activeInsights = insightsRes.data ?? []

  // Open task counts per repo
  const openTasksByRepo = new Map<string, number>()
  for (const task of openTasks) {
    openTasksByRepo.set(task.repository_id, (openTasksByRepo.get(task.repository_id) ?? 0) + 1)
  }

  // Build prioritized "Needs attention" queue across all repos
  type AttentionItem = {
    id: string
    severity: string
    repoName: string
    title: string
    detail: string
    href: string
    kind: string
  }

  const attentionItems: AttentionItem[] = []

  // 1. Failed syncs first
  for (const repo of repositories) {
    if (repo.sync_status === 'error') {
      attentionItems.push({
        id: `sync-err-${repo.id}`,
        severity: 'critical',
        repoName: repo.full_name,
        title: 'Sync failed',
        detail: repo.sync_error ?? 'Open repository settings or retry sync.',
        href: `/dashboard/${repo.id}?tab=fix-list`,
        kind: 'Sync',
      })
    }
  }

  // 2. Open fix tasks (ordered by severity)
  for (const task of openTasks.slice(0, 8)) {
    const repo = repoMap.get(task.repository_id)
    if (!repo) continue
    attentionItems.push({
      id: `task-${task.id}`,
      severity: task.severity,
      repoName: repo.full_name,
      title: task.title,
      detail: task.score_impact ?? task.category.replace('_', ' '),
      href: `/dashboard/${repo.id}?tab=fix-list`,
      kind: 'Fix task',
    })
  }

  // 3. If no fix tasks exist yet, surface critical/high findings or critical/warning insights
  if (openTasks.length === 0) {
    for (const finding of openFindings.slice(0, 5)) {
      const repo = repoMap.get(finding.repository_id)
      if (!repo) continue
      attentionItems.push({
        id: `finding-${finding.id}`,
        severity: finding.severity,
        repoName: repo.full_name,
        title: `${finding.secret_type} detected`,
        detail: `${finding.file_path}${finding.line_number ? `:${finding.line_number}` : ''}`,
        href: `/dashboard/${repo.id}?tab=security`,
        kind: 'Security',
      })
    }
    for (const insight of activeInsights
      .filter((i) => i.severity === 'critical' || i.severity === 'warning')
      .slice(0, 5)) {
      const repo = repoMap.get(insight.repository_id)
      if (!repo) continue
      attentionItems.push({
        id: `insight-${insight.id}`,
        severity: insight.severity,
        repoName: repo.full_name,
        title: insight.title,
        detail: insight.category.replace('_', ' '),
        href: `/dashboard/${repo.id}?tab=insights`,
        kind: 'Insight',
      })
    }
  }

  const hasLegacyRepos = repositories.some((r) => !r.installation_id)
  const queuedOrSyncingCount = repositories.filter(
    (r) => r.sync_status === 'queued' || r.sync_status === 'syncing'
  ).length

  return (
    <div className="space-y-8">
      {/* Page heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-light tracking-[-0.02em]">
            Overview
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Weekly maintenance status across {repositories.length}{' '}
            {repositories.length === 1 ? 'connected repository' : 'connected repositories'}.
          </p>
        </div>
        <Link
          href="/repositories"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add repository
        </Link>
      </div>

      {/* Legacy OAuth reinstall banner */}
      {hasLegacyRepos && (
        <AppStatePanel
          tone="warn"
          icon={<AlertTriangle className="h-4 w-4 text-status-warn" aria-hidden="true" />}
          title="Reinstall the GitHub App to continue"
          description="One or more repositories still use legacy OAuth tokens. Install the read-only GitHub App to resume syncing and scans."
          action={
            <Link
              href="/repositories"
              className="inline-flex items-center px-3.5 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              Reinstall GitHub App
            </Link>
          }
        />
      )}

      {/* Active sync notice */}
      {queuedOrSyncingCount > 0 && (
        <AppStatePanel
          tone="info"
          icon={<SyncStatusBadge status="syncing" />}
          title={`${queuedOrSyncingCount} ${queuedOrSyncingCount === 1 ? 'repository is' : 'repositories are'} syncing in the background`}
          description="Scores, fix lists, and secret scan results refresh automatically once the background worker finishes."
          action={
            <Link
              href="/repositories"
              className="text-xs font-medium underline underline-offset-4 hover:text-status-info"
            >
              View sync queue
            </Link>
          }
        />
      )}

      {/* Thin-ruled summary metrics strip */}
      <section aria-label="Workspace summary">
        <div className="grid grid-cols-2 md:grid-cols-4 border-t border-b border-border divide-y md:divide-y-0 md:divide-x divide-border bg-card">
          <div className="p-4 sm:p-5">
            <p className="text-xs font-mono text-muted-foreground">Avg health</p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className={`font-serif text-3xl font-normal tabular-nums ${avgScoreMeta.textClass}`}>
                {avgHealth !== null ? avgHealth : '—'}
              </span>
              <span className="text-xs text-muted-foreground">
                {avgScoreMeta.label}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-mono text-muted-foreground">Open fixes</p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span
                className={`font-serif text-3xl font-normal tabular-nums ${
                  openTasks.length > 0 ? 'text-status-warn' : 'text-status-good'
                }`}
              >
                {openTasks.length}
              </span>
              <span className="text-xs text-muted-foreground">
                {openTasks.length === 0 ? 'All clear' : 'Across repos'}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-mono text-muted-foreground">Open findings</p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span
                className={`font-serif text-3xl font-normal tabular-nums ${
                  openFindings.length > 0 ? 'text-status-danger' : 'text-status-good'
                }`}
              >
                {openFindings.length}
              </span>
              <Link
                href="/dashboard/security"
                className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4"
              >
                Security
              </Link>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-mono text-muted-foreground">Connected</p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-serif text-3xl font-normal tabular-nums text-foreground">
                {repositories.length}
              </span>
              <Link
                href="/repositories"
                className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4"
              >
                Manage
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 1. Lead with what needs attention across all repos */}
      <section aria-labelledby="attention-heading" className="space-y-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2
            id="attention-heading"
            className="font-serif text-2xl font-normal tracking-tight"
          >
            Needs attention this week
          </h2>
          {attentionItems.length > 0 && (
            <span className="text-xs font-mono text-muted-foreground">
              Showing {attentionItems.length} priority {attentionItems.length === 1 ? 'item' : 'items'}
            </span>
          )}
        </div>

        {attentionItems.length === 0 ? (
          <AppStatePanel
            tone="good"
            icon={<CheckCircle2 className="h-4 w-4 text-status-good" aria-hidden="true" />}
            title="Nothing urgent right now"
            description="No failed syncs, open fix tasks, or critical alerts across your connected repositories. Open any repository below to recalculate scores or refresh its fix list."
          />
        ) : (
          <ul className="border-t border-b border-border divide-y divide-border bg-card">
            {attentionItems.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3.5 hover:bg-accent/40 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <SeverityBadge severity={item.severity} />
                      <span className="text-xs font-mono text-muted-foreground">
                        {item.repoName}
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        · {item.kind}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-foreground truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {item.detail}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-status-info shrink-0">
                    Open
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 2. Compact repository list (rows + thin rules) */}
      <section aria-labelledby="repos-heading" className="space-y-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2
            id="repos-heading"
            className="font-serif text-2xl font-normal tracking-tight"
          >
            Repositories
          </h2>
          <Link
            href="/repositories"
            className="text-xs font-medium text-muted-foreground hover:text-foreground underline underline-offset-4"
          >
            Manage connections
          </Link>
        </div>

        <div className="border-t border-b border-border divide-y divide-border bg-card">
          {/* Desktop column header */}
          <div className="hidden md:grid md:grid-cols-12 gap-4 px-4 py-2.5 text-[11px] font-mono text-muted-foreground bg-secondary/40">
            <span className="col-span-4">Repository</span>
            <span className="col-span-2">Score</span>
            <span className="col-span-2">Open fixes</span>
            <span className="col-span-2">Sync status</span>
            <span className="col-span-2 text-right">Last sync</span>
          </div>

          {repositories.map((repo) => {
            const health = latestScores.get(repo.id)
            const scoreMeta = getScoreMeta(health?.overall)
            const openCount = openTasksByRepo.get(repo.id) ?? 0
            const repoFindings = openFindings.filter(
              (f) => f.repository_id === repo.id
            ).length

            return (
              <div
                key={repo.id}
                className="px-4 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-start md:items-center hover:bg-accent/30 transition-colors"
              >
                {/* Repo name & description */}
                <div className="md:col-span-4 min-w-0">
                  <Link
                    href={`/dashboard/${repo.id}`}
                    className="font-mono text-sm font-medium text-foreground hover:text-status-info hover:underline block truncate"
                  >
                    {repo.full_name}
                  </Link>
                  {repo.description && (
                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                      {repo.description}
                    </p>
                  )}
                </div>

                {/* Score */}
                <div className="md:col-span-2 flex items-center gap-2">
                  {health ? (
                    <>
                      <span className={`font-serif text-2xl font-normal tabular-nums ${scoreMeta.textClass}`}>
                        {health.overall}
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {scoreMeta.label}
                      </span>
                    </>
                  ) : (
                    <CalculateHealthButton repositoryId={repo.id} />
                  )}
                </div>

                {/* Open fixes & findings */}
                <div className="md:col-span-2 flex items-center gap-3 text-xs">
                  <Link
                    href={`/dashboard/${repo.id}?tab=fix-list`}
                    className="font-mono text-foreground hover:underline"
                  >
                    {openCount} {openCount === 1 ? 'fix' : 'fixes'}
                  </Link>
                  {repoFindings > 0 && (
                    <Link
                      href={`/dashboard/${repo.id}?tab=security`}
                      className="inline-flex items-center gap-1 font-mono text-status-danger hover:underline"
                    >
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      {repoFindings}
                    </Link>
                  )}
                </div>

                {/* Sync status */}
                <div className="md:col-span-2">
                  <SyncStatusBadge status={repo.sync_status} />
                </div>

                {/* Last sync + link */}
                <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-3 text-xs text-muted-foreground">
                  <span className="font-mono">
                    {repo.last_synced_at
                      ? formatUtcDateTime(repo.last_synced_at)
                      : 'Not synced'}
                  </span>
                  <Link
                    href={`/dashboard/${repo.id}`}
                    aria-label={`Open ${repo.full_name}`}
                    className="text-foreground hover:text-status-info transition-colors shrink-0"
                  >
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
