import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import {
  AlertTriangle,
  BarChart2,
  Clock,
  Loader2,
  Minus,
  ShieldOff,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import HealthScoreActions from './health-score-actions'
import InsightsPanel from './insights-panel'
import SecurityPanel from './security-panel'
import AIAssistant from './ai-assistant'
import FixListPanel from './fix-list-panel'
import ClientReportPanel from './client-report-panel'
import DisconnectRepoButton from './disconnect-repo-button'
import SyncRepoButton from './sync-repo-button'
import RepoTabs, { parseRepoTab } from './repo-tabs'
import AnimatedScore from '@/components/animated-score'
import {
  AppStatePanel,
  getScoreMeta,
  SyncStatusBadge,
} from '@/components/app/status-badge'
import { TASK_SEVERITY_ORDER, type TaskSeverity } from '@/lib/tasks/builder'
import { GITHUB_USER_TOKEN_COOKIE } from '@/lib/github/user-installations'
import { enforceUserRepoAccess } from '@/lib/github/repo-access'
import { formatUtcDateTime } from '@/lib/utils'

interface Props {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}

function ScoreBar({ score, label }: { score: number | null; label: string }) {
  const meta = getScoreMeta(score)
  if (score === null) {
    return (
      <div className="py-2.5 space-y-1.5">
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <span className="text-foreground">{label}</span>
          <span className="text-xs font-mono text-muted-foreground">
            Not scanned
          </span>
        </div>
        <div className="h-1.5 bg-secondary overflow-hidden" />
      </div>
    )
  }

  return (
    <div className="py-2.5 space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-foreground">{label}</span>
        <div className="flex items-baseline gap-2">
          <span className="text-[11px] font-mono text-muted-foreground">
            {meta.label}
          </span>
          <span className={`font-mono text-xs font-medium tabular-nums ${meta.textClass}`}>
            {score}
          </span>
        </div>
      </div>
      <div className="h-1.5 bg-secondary overflow-hidden">
        <div
          className={`h-full transition-all ${meta.barClass}`}
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  )
}

function FactorIcon({ impact }: { impact: string }) {
  if (impact === 'positive') {
    return <TrendingUp className="h-4 w-4 text-status-good shrink-0 mt-0.5" aria-hidden="true" />
  }
  if (impact === 'negative') {
    return <TrendingDown className="h-4 w-4 text-status-danger shrink-0 mt-0.5" aria-hidden="true" />
  }
  return <Minus className="h-4 w-4 text-status-warn shrink-0 mt-0.5" aria-hidden="true" />
}

export default async function RepositoryDetailPage({ params, searchParams }: Props) {
  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams])
  const initialTab = parseRepoTab(resolvedSearch.tab)
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data: repository } = await supabase
    .from('repositories')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (!repository) notFound()

  // Re-check user access to this repository before showing its data
  const [sessionRes, cookieStore] = await Promise.all([
    supabase.auth.getSession(),
    cookies(),
  ])
  const userToken =
    sessionRes.data.session?.provider_token ??
    cookieStore.get(GITHUB_USER_TOKEN_COOKIE)?.value ??
    null

  const serviceClient = createServiceClient()
  const accessCheck = await enforceUserRepoAccess(
    serviceClient,
    repository,
    userToken
  )

  if (!accessCheck.allowed) {
    if (accessCheck.reason === 'token_expired') {
      return (
        <div className="max-w-xl mx-auto py-12">
          <AppStatePanel
            tone="warn"
            icon={<AlertTriangle className="h-5 w-5 text-status-warn" aria-hidden="true" />}
            title="GitHub session expired"
            description={`Sign in again to confirm your GitHub access to ${repository.full_name}.`}
            action={
              <a
                href={`/auth/login?next=${encodeURIComponent(`/dashboard/${id}`)}`}
                className="inline-flex items-center px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
              >
                Sign in again
              </a>
            }
          />
        </div>
      )
    }

    if (accessCheck.reason === 'revoked') {
      return (
        <div className="max-w-xl mx-auto py-12 space-y-4">
          <AppStatePanel
            tone="danger"
            icon={<ShieldOff className="h-5 w-5 text-status-danger" aria-hidden="true" />}
            title="Repository access revoked"
            description={`Your GitHub account no longer has access to ${repository.full_name}. Repository data and any shared client reports have been cut off.`}
          />
          <DisconnectRepoButton
            repositoryId={id}
            repoFullName={repository.full_name}
          />
        </div>
      )
    }
  }

  const [healthRes, insightsRes, scansRes, findingsRes, tasksRes, reportsRes] = await Promise.all([
    supabase
      .from('health_scores')
      .select('*')
      .eq('repository_id', id)
      .order('calculated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('insights')
      .select('*')
      .eq('repository_id', id)
      .eq('status', 'active')
      .order('created_at', { ascending: false }),
    supabase
      .from('security_scans')
      .select('id, status, files_scanned, findings_count, completed_at, is_capped, cap_reason')
      .eq('repository_id', id)
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('security_findings')
      .select('id, file_path, line_number, secret_type, severity, status')
      .eq('repository_id', id)
      .eq('status', 'open'),
    supabase
      .from('fix_tasks')
      .select('*')
      .eq('repository_id', id),
    supabase
      .from('client_reports')
      .select('id, token, title, expires_at, created_at')
      .eq('repository_id', id)
      .is('revoked_at', null)
      .order('created_at', { ascending: false }),
  ])

  const healthScore = healthRes.data
  const insightsData = insightsRes.data ?? []
  const securityScans = scansRes.data ?? []
  const initialReports = reportsRes.data ?? []
  const initialTasks = [...(tasksRes.data ?? [])].sort(
    (a, b) =>
      (TASK_SEVERITY_ORDER[a.severity as TaskSeverity] ?? 99) -
      (TASK_SEVERITY_ORDER[b.severity as TaskSeverity] ?? 99)
  )
  const severityOrder: Record<string, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  }
  const securityFindings = [...(findingsRes.data ?? [])].sort(
    (a, b) =>
      (severityOrder[a.severity] ?? 99) - (severityOrder[b.severity] ?? 99)
  )

  const openFixCount = initialTasks.filter((t) => t.status === 'open').length
  const scoreMeta = getScoreMeta(healthScore?.overall)

  return (
    <div className="space-y-6">
      {/* Repository Header */}
      <header className="pb-5 border-b border-border space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="font-serif text-3xl sm:text-4xl font-light tracking-[-0.02em] break-all">
                {repository.full_name}
              </h1>
              <SyncStatusBadge status={repository.sync_status} />
            </div>

            {repository.description && (
              <p className="text-sm text-muted-foreground max-w-2xl">
                {repository.description}
              </p>
            )}

            <div className="flex items-center gap-3 flex-wrap text-xs font-mono text-muted-foreground">
              <span>
                {repository.last_synced_at
                  ? `Last synced ${formatUtcDateTime(repository.last_synced_at)}`
                  : 'Not synced yet'}
              </span>
              {repository.language && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{repository.language}</span>
                </>
              )}
              {repository.default_branch && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{repository.default_branch}</span>
                </>
              )}
            </div>
          </div>

          {/* Score + Main Actions */}
          <div className="flex flex-wrap items-center gap-4 lg:justify-end shrink-0">
            <div className="flex items-baseline gap-2 pr-4 border-r border-border">
              {healthScore ? (
                <>
                  <AnimatedScore
                    score={healthScore.overall}
                    className={`font-serif text-4xl font-normal tabular-nums ${scoreMeta.textClass}`}
                  />
                  <div className="text-xs">
                    <span className="text-muted-foreground font-mono">/ 100</span>
                    <p className={`font-mono text-[11px] ${scoreMeta.textClass}`}>
                      {scoreMeta.label}
                    </p>
                  </div>
                </>
              ) : (
                <span className="text-xs font-mono text-muted-foreground">
                  Not scored yet
                </span>
              )}
            </div>

            <div className="flex items-start gap-2 flex-wrap">
              <SyncRepoButton
                repositoryId={id}
                disabled={!repository.installation_id}
              />
              <HealthScoreActions repositoryId={id} compact />
              <Link
                href={`/dashboard/${id}/analytics`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 transition-colors"
              >
                <BarChart2 className="h-3.5 w-3.5" aria-hidden="true" />
                Analytics
              </Link>
            </div>
          </div>
        </div>

        {/* Sync state banners */}
        {!repository.installation_id && (
          <AppStatePanel
            tone="warn"
            icon={<AlertTriangle className="h-4 w-4 text-status-warn" aria-hidden="true" />}
            title="GitHub App installation required"
            description="This repository is not linked to an active GitHub App installation. Reinstall the App to resume syncing and secret scans."
            action={
              <Link
                href="/repositories"
                className="inline-flex items-center px-3.5 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
              >
                Configure App
              </Link>
            }
          />
        )}

        {repository.sync_status === 'queued' && (
          <AppStatePanel
            tone="warn"
            icon={<Clock className="h-4 w-4 text-status-warn" aria-hidden="true" />}
            title="Sync job is queued"
            description="The background worker will pick up this repository shortly. You can keep working and refresh in a moment."
          />
        )}

        {repository.sync_status === 'syncing' && (
          <AppStatePanel
            tone="info"
            icon={<Loader2 className="h-4 w-4 text-status-info animate-spin" aria-hidden="true" />}
            title="Syncing repository data"
            description="Fetching commits, pull request reviews, issues, releases, and README status from GitHub."
          />
        )}

        {repository.sync_status === 'error' && (
          <AppStatePanel
            tone="danger"
            icon={<AlertTriangle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
            title="Last sync failed"
            description={
              repository.sync_error ??
              'An error occurred while syncing this repository. Try syncing again or check the GitHub App installation.'
            }
            action={<SyncRepoButton repositoryId={id} disabled={!repository.installation_id} />}
          />
        )}
      </header>

      {/* URL-synced Tabbed Workspace */}
      <RepoTabs
        initialTab={initialTab}
        counts={{
          openFixes: openFixCount,
          openFindings: securityFindings.length,
          activeInsights: insightsData.length,
          activeReports: initialReports.length,
        }}
        panels={{
          'fix-list': (
            <section className="space-y-4">
              <FixListPanel repositoryId={id} initialTasks={initialTasks} />
            </section>
          ),

          score: (
            <section className="grid gap-8 lg:grid-cols-12 items-start">
              <div className="lg:col-span-5 border border-border bg-card p-5 space-y-4">
                <div className="flex items-baseline justify-between border-b border-border pb-3">
                  <h2 className="font-serif text-xl font-normal">
                    Category breakdown
                  </h2>
                  {healthScore && (
                    <span className={`font-mono text-xs ${scoreMeta.textClass}`}>
                      {healthScore.overall}/100 · {scoreMeta.label}
                    </span>
                  )}
                </div>

                {healthScore ? (
                  <div className="divide-y divide-border/70">
                    <ScoreBar score={healthScore.activity} label="Activity" />
                    <ScoreBar score={healthScore.pull_requests} label="Pull Requests" />
                    <ScoreBar score={healthScore.issues} label="Issues" />
                    <ScoreBar score={healthScore.security} label="Security" />
                    <ScoreBar score={healthScore.releases} label="Releases" />
                    <ScoreBar score={healthScore.contributors} label="Contributors" />
                    <ScoreBar score={healthScore.documentation} label="Documentation" />
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground py-4">
                    No health score calculated yet. Run a calculation to grade this repository across all 7 categories.
                  </p>
                )}

                <div className="pt-2">
                  <HealthScoreActions repositoryId={id} />
                </div>
              </div>

              <div className="lg:col-span-7 border border-border bg-card p-5 space-y-4">
                <div className="border-b border-border pb-3">
                  <h2 className="font-serif text-xl font-normal">
                    Why this score?
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Every positive and negative factor contributing to the current score.
                  </p>
                </div>

                {healthScore?.factors && Array.isArray(healthScore.factors) && healthScore.factors.length > 0 ? (
                  <ul className="divide-y divide-border">
                    {(
                      healthScore.factors as Array<{
                        label: string
                        impact: string
                        detail: string
                      }>
                    ).map((factor, i) => (
                      <li key={i} className="py-3 flex items-start gap-3">
                        <FactorIcon impact={factor.impact} />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">
                            {factor.label}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                            {factor.detail}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground py-4">
                    Calculate a health score to see contributing factors.
                  </p>
                )}
              </div>
            </section>
          ),

          security: (
            <section className="border border-border bg-card p-5 sm:p-6">
              <SecurityPanel
                repositoryId={id}
                initialFindings={securityFindings}
                initialScans={securityScans}
              />
            </section>
          ),

          insights: (
            <section className="border border-border bg-card p-5 sm:p-6">
              <InsightsPanel
                repositoryId={id}
                initialInsights={insightsData}
              />
            </section>
          ),

          report: (
            <section className="border border-border bg-card p-5 sm:p-6">
              <ClientReportPanel
                repositoryId={id}
                initialReports={initialReports}
              />
            </section>
          ),

          assistant: (
            <section className="border border-border bg-card p-5 sm:p-6">
              <AIAssistant repositoryId={id} />
            </section>
          ),

          settings: (
            <section className="max-w-2xl space-y-6">
              <div className="border border-border bg-card p-5 space-y-3">
                <h2 className="font-serif text-xl font-normal">
                  Repository details
                </h2>
                <dl className="divide-y divide-border border-t border-b border-border text-sm">
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-xs font-mono text-muted-foreground">Repository</dt>
                    <dd className="font-mono text-xs text-foreground">{repository.full_name}</dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-xs font-mono text-muted-foreground">Default branch</dt>
                    <dd className="font-mono text-xs text-foreground">{repository.default_branch ?? '—'}</dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-xs font-mono text-muted-foreground">README detected</dt>
                    <dd className="font-mono text-xs text-foreground">
                      {repository.has_readme === null || repository.has_readme === undefined
                        ? 'Not checked'
                        : repository.has_readme
                          ? 'Yes'
                          : 'No'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-xs font-mono text-muted-foreground">GitHub App installation</dt>
                    <dd className="font-mono text-xs text-foreground">
                      {repository.installation_id ? `#${repository.installation_id}` : 'Not linked'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="border border-status-danger-border bg-card p-5 space-y-3">
                <h2 className="font-serif text-xl font-normal text-status-danger">
                  Disconnect repository
                </h2>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Removes this repository from DevPulse and deletes all synced commits, pull requests, issues, health scores, security findings, fix tasks, and shared client report links. Your GitHub repository itself is untouched.
                </p>
                <DisconnectRepoButton
                  repositoryId={id}
                  repoFullName={repository.full_name}
                />
              </div>
            </section>
          ),
        }}
      />
    </div>
  )
}
