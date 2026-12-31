import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AlertTriangle, ArrowRight, GitBranch, Plus } from 'lucide-react'
import CalculateHealthButton from './calculate-health-button'
import OverviewFixList from './overview-fix-list'
import { PageHeader } from '@/components/app/page-header'
import { SectionMarker } from '@/components/app/section-marker'
import { ScoreNumeral } from '@/components/app/score-numeral'
import { RepoRow } from '@/components/app/repo-row'
import { EmptyState } from '@/components/app/empty-state'
import {
  FirstRunChecklist,
  type ChecklistStep,
} from '@/components/app/first-run-checklist'
import { AppStatePanel, SyncStatusBadge } from '@/components/app/status-badge'
import {
  AnimatedNumber,
  AppSection,
  StaggerGroup,
  StaggerItem,
} from '@/components/app/motion'
import type { DrawerTask } from '@/components/app/evidence-drawer'
import { TASK_SEVERITY_ORDER, type TaskSeverity } from '@/lib/tasks/builder'
import { getEffectiveTaskStatus } from '@/lib/tasks/snooze'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [profileRes, installationsRes, reposRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('checklist_dismissed_at')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('github_installations')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id),
    supabase
      .from('repositories')
      .select('*')
      .eq('user_id', user.id)
      .eq('access_revoked', false)
      .order('created_at', { ascending: false }),
  ])

  const repositories = reposRes.data ?? []
  const repoIds = repositories.map((r) => r.id)
  const checklistDismissed = Boolean(profileRes.data?.checklist_dismissed_at)
  const hasAppInstalled =
    (installationsRes.count ?? 0) > 0 ||
    repositories.some((r) => Boolean(r.installation_id))

  const [healthRes, findingsRes, tasksRes, scansRes, repoReportsRes, monthlyReportsRes] =
    await Promise.all([
      repoIds.length > 0
        ? supabase
            .from('health_scores')
            .select('*')
            .in('repository_id', repoIds)
            .order('calculated_at', { ascending: false })
        : Promise.resolve({ data: [] }),
      repoIds.length > 0
        ? supabase
            .from('security_findings')
            .select('id, severity, repository_id')
            .in('repository_id', repoIds)
            .eq('status', 'open')
        : Promise.resolve({ data: [] }),
      repoIds.length > 0
        ? supabase
            .from('fix_tasks')
            .select('*')
            .in('repository_id', repoIds)
            .in('status', ['open', 'snoozed'])
        : Promise.resolve({ data: [] }),
      repoIds.length > 0
        ? supabase
            .from('security_scans')
            .select('id', { count: 'exact', head: true })
            .in('repository_id', repoIds)
            .in('status', ['completed', 'partial'])
        : Promise.resolve({ count: 0 }),
      repoIds.length > 0
        ? supabase
            .from('client_reports')
            .select('id', { count: 'exact', head: true })
            .in('repository_id', repoIds)
        : Promise.resolve({ count: 0 }),
      supabase
        .from('monthly_client_reports')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('status', 'approved'),
    ])

  const firstRepoId = repositories[0]?.id
  const hasSyncedRepo = repositories.some(
    (r) => r.sync_status === 'synced' || Boolean(r.last_synced_at)
  )
  const hasScan = (scansRes.count ?? 0) > 0
  const hasReport =
    (repoReportsRes.count ?? 0) > 0 || (monthlyReportsRes.count ?? 0) > 0

  const checklistSteps: ChecklistStep[] = [
    {
      id: 'install-app',
      label: 'Install the read-only GitHub App',
      detail: 'Grant read-only access to the client repositories you maintain.',
      completed: hasAppInstalled,
      href: '/repositories',
      actionLabel: 'Install App',
    },
    {
      id: 'connect-repo',
      label: 'Connect a repository',
      detail: 'Pick a repository from your installation to start monitoring.',
      completed: repositories.length > 0,
      href: '/repositories',
      actionLabel: 'Connect repo',
    },
    {
      id: 'sync-repo',
      label: 'Complete a repository sync',
      detail: 'Sync commits, pull request reviews, issues, releases, and README status.',
      completed: hasSyncedRepo,
      href: firstRepoId ? `/dashboard/${firstRepoId}` : '/repositories',
      actionLabel: 'Sync repo',
    },
    {
      id: 'scan-repo',
      label: 'Run a Vaultless secret scan',
      detail: 'Scan repository files in memory without storing source lines.',
      completed: hasScan,
      href: firstRepoId ? `/dashboard/${firstRepoId}?tab=security` : '/repositories',
      actionLabel: 'Run scan',
    },
    {
      id: 'create-report',
      label: 'Create a shareable client report',
      detail: 'Generate a redacted repo link or approve a monthly client report.',
      completed: hasReport,
      href: firstRepoId ? `/dashboard/${firstRepoId}?tab=report` : '/dashboard/clients',
      actionLabel: 'Create report',
    },
  ]

  if (repositories.length === 0) {
    return (
      <div className="space-y-8 max-w-3xl mx-auto">
        {!checklistDismissed && <FirstRunChecklist steps={checklistSteps} />}
        <EmptyState
          icon={<GitBranch className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
          title="No repositories connected yet"
          description="Install the read-only GitHub App and connect your first client repository to generate a health score, secret scan, and weekly fix list."
          action={
            <Link
              href="/repositories"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Connect repository
            </Link>
          }
        />
      </div>
    )
  }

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

  const openFindings = findingsRes.data ?? []

  const rankedTasks: DrawerTask[] = [...(tasksRes.data ?? [])]
    .filter(
      (task) => getEffectiveTaskStatus(task.status, task.snoozed_until) === 'open'
    )
    .sort(
      (a, b) =>
        (TASK_SEVERITY_ORDER[a.severity as TaskSeverity] ?? 99) -
        (TASK_SEVERITY_ORDER[b.severity as TaskSeverity] ?? 99)
    )
    .map((task) => ({
      id: task.id,
      task_key: task.task_key,
      severity: task.severity as TaskSeverity,
      category: task.category,
      title: task.title,
      reason: task.reason,
      score_impact: task.score_impact,
      target_url: task.target_url,
      target_label: task.target_label,
      status: 'open' as const,
      snoozed_until: null,
      snooze_reason: null,
      repository_id: task.repository_id,
      repository_name: repoMap.get(task.repository_id)?.full_name ?? 'Repository',
    }))

  const openTasksByRepo = new Map<string, number>()
  for (const task of rankedTasks) {
    if (!task.repository_id) continue
    openTasksByRepo.set(
      task.repository_id,
      (openTasksByRepo.get(task.repository_id) ?? 0) + 1
    )
  }

  const hasLegacyRepos = repositories.some((r) => !r.installation_id)
  const failedRepos = repositories.filter((r) => r.sync_status === 'error')
  const queuedOrSyncingCount = repositories.filter(
    (r) => r.sync_status === 'queued' || r.sync_status === 'syncing'
  ).length

  return (
    <div className="space-y-10 sm:space-y-12">
      <PageHeader
        marker="Weekly maintenance"
        title="Overview"
        description={`Ranked fixes and repository health across ${repositories.length} connected ${
          repositories.length === 1 ? 'repository' : 'repositories'
        }.`}
        actions={
          <Link
            href="/repositories"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add repository
          </Link>
        }
        banner={
          hasLegacyRepos || failedRepos.length > 0 || queuedOrSyncingCount > 0 ? (
            <>
              {hasLegacyRepos && (
                <AppStatePanel
                  tone="warn"
                  icon={<AlertTriangle className="h-4 w-4 text-status-warn" aria-hidden="true" />}
                  title="Reinstall the GitHub App to continue"
                  description="One or more repositories still use legacy OAuth tokens. Install the read-only GitHub App to resume syncing and scans."
                  action={
                    <Link
                      href="/repositories"
                      className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
                    >
                      Reinstall GitHub App
                    </Link>
                  }
                />
              )}

              {failedRepos.length > 0 && (
                <AppStatePanel
                  tone="danger"
                  icon={<AlertTriangle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
                  title={`${failedRepos.length} ${failedRepos.length === 1 ? 'repository failed' : 'repositories failed'} to sync`}
                  description={failedRepos
                    .map((r) => `${r.full_name}${r.sync_error ? `: ${r.sync_error}` : ''}`)
                    .join(' · ')}
                  action={
                    <Link
                      href={`/dashboard/${failedRepos[0].id}`}
                      className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 transition-colors"
                    >
                      Inspect
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                />
              )}

              {queuedOrSyncingCount > 0 && (
                <AppStatePanel
                  tone="info"
                  icon={<SyncStatusBadge status="syncing" />}
                  title={`${queuedOrSyncingCount} ${queuedOrSyncingCount === 1 ? 'repository is' : 'repositories are'} syncing in the background`}
                  description="Scores, fix lists, and secret scan results refresh once the background worker finishes."
                  action={
                    <Link
                      href="/repositories"
                      className="inline-flex items-center min-h-[44px] px-2 text-xs font-medium underline underline-offset-4 hover:text-status-info"
                    >
                      View sync status
                    </Link>
                  }
                />
              )}
            </>
          ) : undefined
        }
      />

      {/* First-run checklist (real data, dismissible) */}
      {!checklistDismissed && <FirstRunChecklist steps={checklistSteps} />}

      {/* Thin-ruled summary metrics strip */}
      <section aria-label="Workspace summary">
        <StaggerGroup className="grid grid-cols-2 md:grid-cols-4 border-t border-b border-border divide-y md:divide-y-0 md:divide-x divide-border bg-card">
          <StaggerItem className="p-4 sm:p-5 space-y-1.5">
            <p className="text-[11px] font-mono text-muted-foreground">Avg health</p>
            <ScoreNumeral score={avgHealth} size="md" />
          </StaggerItem>

          <StaggerItem className="p-4 sm:p-5 space-y-1.5">
            <p className="text-[11px] font-mono text-muted-foreground">Open fixes</p>
            <div className="flex items-baseline gap-2">
              <span
                className={`font-serif text-3xl font-light tabular-nums ${
                  rankedTasks.length > 0 ? 'text-status-warn' : 'text-status-good'
                }`}
              >
                <AnimatedNumber value={rankedTasks.length} />
              </span>
              <span className="text-xs text-muted-foreground">
                {rankedTasks.length === 0 ? 'All clear' : 'Ranked below'}
              </span>
            </div>
          </StaggerItem>

          <StaggerItem className="p-4 sm:p-5 space-y-1.5">
            <p className="text-[11px] font-mono text-muted-foreground">Open findings</p>
            <div className="flex items-baseline gap-2">
              <span
                className={`font-serif text-3xl font-light tabular-nums ${
                  openFindings.length > 0 ? 'text-status-danger' : 'text-status-good'
                }`}
              >
                <AnimatedNumber value={openFindings.length} />
              </span>
              <Link
                href="/dashboard/security"
                className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4"
              >
                Security
              </Link>
            </div>
          </StaggerItem>

          <StaggerItem className="p-4 sm:p-5 space-y-1.5">
            <p className="text-[11px] font-mono text-muted-foreground">Connected</p>
            <div className="flex items-baseline gap-2">
              <span className="font-serif text-3xl font-light tabular-nums text-foreground">
                <AnimatedNumber value={repositories.length} />
              </span>
              <Link
                href="/repositories"
                className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4"
              >
                Manage
              </Link>
            </div>
          </StaggerItem>
        </StaggerGroup>
      </section>

      {/* 1. Lead with ranked fixes across all repos */}
      <AppSection delay={0.08}>
        <section aria-labelledby="ranked-fixes-heading" className="space-y-3">
          <div className="flex items-baseline justify-between gap-4 flex-wrap">
            <div className="space-y-1.5">
              <SectionMarker>Priority queue</SectionMarker>
              <h2
                id="ranked-fixes-heading"
                className="font-serif text-2xl font-light tracking-[-0.015em]"
              >
                Fixes across all repositories
              </h2>
            </div>
            {rankedTasks.length > 0 && (
              <span className="text-xs font-mono text-muted-foreground">
                Select any task to inspect evidence
              </span>
            )}
          </div>

          <OverviewFixList initialTasks={rankedTasks} />
        </section>
      </AppSection>

      {/* 2. Compact repository list */}
      <AppSection delay={0.14}>
        <section aria-labelledby="repos-heading" className="space-y-3">
          <div className="flex items-baseline justify-between gap-4">
            <div className="space-y-1.5">
              <SectionMarker>Monitored repositories</SectionMarker>
              <h2
                id="repos-heading"
                className="font-serif text-2xl font-light tracking-[-0.015em]"
              >
                Repositories
              </h2>
            </div>
            <Link
              href="/repositories"
              className="inline-flex items-center min-h-[44px] text-xs font-medium text-muted-foreground hover:text-foreground underline underline-offset-4"
            >
              Manage connections
            </Link>
          </div>

          <div className="border-t border-b border-border divide-y divide-border bg-card">
            <div className="hidden md:grid md:grid-cols-12 gap-4 px-4 py-2.5 text-[11px] font-mono text-muted-foreground bg-secondary/40">
              <span className="col-span-4">Repository</span>
              <span className="col-span-2">Score</span>
              <span className="col-span-2">Open fixes</span>
              <span className="col-span-2">Sync status</span>
              <span className="col-span-2 text-right">Last sync</span>
            </div>

            {repositories.map((repo) => {
              const health = latestScores.get(repo.id)
              return (
                <RepoRow
                  key={repo.id}
                  id={repo.id}
                  fullName={repo.full_name}
                  description={repo.description}
                  score={health?.overall ?? null}
                  openFixCount={openTasksByRepo.get(repo.id) ?? 0}
                  openFindingCount={
                    openFindings.filter((f) => f.repository_id === repo.id).length
                  }
                  syncStatus={repo.sync_status}
                  lastSyncedAt={repo.last_synced_at}
                  scoreFallback={<CalculateHealthButton repositoryId={repo.id} />}
                />
              )
            })}
          </div>
        </section>
      </AppSection>
    </div>
  )
}
