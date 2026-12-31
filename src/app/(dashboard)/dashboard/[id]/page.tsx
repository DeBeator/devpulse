import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { cookies } from 'next/headers'
import Link from 'next/link'
import {
  AlertCircle,
  AlertTriangle,
  BarChart2,
  Clock,
  GitBranch,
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
import RepoTabs from './repo-tabs'
import { parseRepoTab } from './repo-tab-utils'
import { PageHeader } from '@/components/app/page-header'
import { SectionMarker } from '@/components/app/section-marker'
import { ScoreNumeral } from '@/components/app/score-numeral'
import { EmptyState } from '@/components/app/empty-state'
import {
  AppStatePanel,
  getScoreMeta,
  SyncStatusBadge,
} from '@/components/app/status-badge'
import type { ClientReportData } from '@/lib/demo/sample-data'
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

  const { data: repository, error: repoError } = await supabase
    .from('repositories')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle()

  if (repoError) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <EmptyState
          tone="danger"
          icon={<AlertCircle className="h-5 w-5 text-status-danger" aria-hidden="true" />}
          title="Could not load repository"
          description="There was a problem loading this repository. Please try again or return to your overview."
          action={
            <div className="flex items-center gap-2 flex-wrap justify-center">
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
              >
                Back to Overview
              </Link>
              <Link
                href="/repositories"
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 transition-colors"
              >
                Manage repositories
              </Link>
            </div>
          }
        />
      </div>
    )
  }

  if (!repository) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <EmptyState
          icon={<GitBranch className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
          title="Repository not found or disconnected"
          description="This repository is no longer connected to your DevPulse account, or you do not have access to it. You can reconnect it from Repositories."
          action={
            <div className="flex items-center gap-2 flex-wrap justify-center">
              <Link
                href="/repositories"
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
              >
                Go to Repositories
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 transition-colors"
              >
                Back to Overview
              </Link>
            </div>
          }
        />
      </div>
    )
  }

  const returnPath =
    initialTab === 'fix-list'
      ? `/dashboard/${id}`
      : `/dashboard/${id}?tab=${initialTab}`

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
          <EmptyState
            tone="warn"
            icon={<AlertTriangle className="h-5 w-5 text-status-warn" aria-hidden="true" />}
            title="GitHub session expired"
            description={`Sign in again to confirm your GitHub access to ${repository.full_name}.`}
            action={
              <a
                href={`/auth/login?next=${encodeURIComponent(returnPath)}`}
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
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
          <EmptyState
            tone="danger"
            icon={<ShieldOff className="h-5 w-5 text-status-danger" aria-hidden="true" />}
            title="Repository access revoked"
            description={`Your GitHub account no longer has access to ${repository.full_name}. Repository data and any shared client reports have been cut off.`}
            action={
              <div className="flex items-center gap-2 flex-wrap justify-center">
                <DisconnectRepoButton
                  repositoryId={id}
                  repoFullName={repository.full_name}
                />
                <Link
                  href="/repositories"
                  className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 transition-colors"
                >
                  Manage repositories
                </Link>
              </div>
            }
          />
        </div>
      )
    }
  }

  const [healthRes, insightsRes, scansRes, findingsRes, tasksRes, reportsRes, profileRes] = await Promise.all([
    supabase
      .from('health_scores')
      .select('*')
      .eq('repository_id', id)
      .order('calculated_at', { ascending: false })
      .limit(5),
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
    supabase
      .from('profiles')
      .select('default_report_expiry_days, business_name, business_logo_data_url')
      .eq('id', user.id)
      .maybeSingle(),
  ])

  const healthScores = healthRes.data ?? []
  const healthScore = healthScores[0] ?? null
  const previousScore = healthScores[1]?.overall ?? null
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

  // Build exact redacted ClientReportData matching /report/[token]
  const fixedThisPeriod = initialTasks
    .filter((t) => t.status === 'done')
    .slice(0, 10)
    .map((t) => ({
      category: t.category.replace('_', ' '),
      title:
        t.category === 'security'
          ? 'Resolved security scan finding'
          : t.title,
    }))

  const previewOpenItems: ClientReportData['openItems'] = []
  if (securityFindings.length > 0) {
    const critCount = securityFindings.filter((f) => f.severity === 'critical').length
    previewOpenItems.push({
      severity: critCount > 0 ? 'critical' : 'high',
      category: 'Security',
      summary: `${securityFindings.length} open security finding${securityFindings.length === 1 ? '' : 's'} under review`,
    })
  }
  for (const task of initialTasks) {
    if (task.status !== 'open' || task.category === 'security') continue
    previewOpenItems.push({
      severity: task.severity as 'critical' | 'high' | 'medium' | 'low',
      category: task.category.replace('_', ' '),
      summary: task.title,
    })
  }

  const trend = [...healthScores].reverse().map((s) => ({
    date: new Date(s.calculated_at).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }),
    score: s.overall,
  }))

  const defaultExpiryDays = profileRes.data?.default_report_expiry_days ?? 14
  const reportBranding =
    profileRes.data?.business_name || profileRes.data?.business_logo_data_url
      ? {
          businessName: profileRes.data?.business_name ?? null,
          businessLogoDataUrl: profileRes.data?.business_logo_data_url ?? null,
        }
      : undefined

  const previewReport: ClientReportData = {
    repositoryName: repository.full_name,
    generatedAt:
      initialReports[0]?.created_at ??
      healthScore?.calculated_at ??
      repository.last_synced_at ??
      repository.created_at,
    expiresAt: initialReports[0]?.expires_at,
    branding: reportBranding,
    overallScore: healthScore?.overall ?? 0,
    previousScore,
    categories: [
      { label: 'Activity', weight: 20, score: healthScore?.activity ?? 0 },
      { label: 'Pull Requests', weight: 20, score: healthScore?.pull_requests ?? 0 },
      { label: 'Security', weight: 20, score: healthScore?.security ?? null },
      { label: 'Issues', weight: 15, score: healthScore?.issues ?? 0 },
      { label: 'Releases', weight: 10, score: healthScore?.releases ?? 0 },
      { label: 'Contributors', weight: 10, score: healthScore?.contributors ?? 0 },
      { label: 'Documentation', weight: 5, score: healthScore?.documentation ?? 0 },
    ],
    trend,
    fixedThisPeriod,
    openItems: previewOpenItems.slice(0, 12),
  }

  const hasSyncBanners =
    !repository.installation_id ||
    repository.sync_status === 'queued' ||
    repository.sync_status === 'syncing' ||
    repository.sync_status === 'error'

  return (
    <div className="space-y-6">
      {/* Repository Header (paper grain on header) */}
      <PageHeader
        marker="Repository"
        title={repository.full_name}
        badge={<SyncStatusBadge status={repository.sync_status} />}
        description={repository.description ?? undefined}
        meta={
          <>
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
          </>
        }
        actions={
          <>
            <div className="pr-3 mr-1 border-r border-border">
              <ScoreNumeral
                score={healthScore?.overall ?? null}
                size="md"
                showDenominator
              />
            </div>
            <SyncRepoButton
              repositoryId={id}
              disabled={!repository.installation_id}
            />
            <HealthScoreActions repositoryId={id} compact />
            <Link
              href={`/dashboard/${id}/analytics`}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 transition-colors"
            >
              <BarChart2 className="h-3.5 w-3.5" aria-hidden="true" />
              Analytics
            </Link>
          </>
        }
        banner={
          hasSyncBanners ? (
            <>
              {!repository.installation_id && (
                <AppStatePanel
                  tone="warn"
                  icon={<AlertTriangle className="h-4 w-4 text-status-warn" aria-hidden="true" />}
                  title="GitHub App installation required"
                  description="This repository is not linked to an active GitHub App installation. Reinstall the App to resume syncing and secret scans."
                  action={
                    <Link
                      href="/repositories"
                      className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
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
                  action={
                    <SyncRepoButton
                      repositoryId={id}
                      disabled={!repository.installation_id}
                    />
                  }
                />
              )}
            </>
          ) : undefined
        }
      />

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
            <section>
              <FixListPanel
                repositoryId={id}
                repoFullName={repository.full_name}
                initialTasks={initialTasks}
              />
            </section>
          ),

          score: (
            <section className="grid gap-8 lg:grid-cols-12 items-start">
              <div className="lg:col-span-5 border border-border bg-card p-5 space-y-4">
                <div className="flex items-baseline justify-between gap-2 border-b border-border pb-3">
                  <div className="space-y-1">
                    <SectionMarker>Breakdown</SectionMarker>
                    <h2 className="font-serif text-xl font-light">
                      Category scores
                    </h2>
                  </div>
                  <ScoreNumeral
                    score={healthScore?.overall ?? null}
                    size="sm"
                    showDenominator
                    showLabel={false}
                  />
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
                  <EmptyState
                    title="Not scored yet"
                    description="Calculate a score to grade this repository across all 7 categories."
                  />
                )}

                <div className="pt-2">
                  <HealthScoreActions repositoryId={id} />
                </div>
              </div>

              <div className="lg:col-span-7 border border-border bg-card p-5 space-y-4">
                <div className="border-b border-border pb-3 space-y-1">
                  <SectionMarker>Evidence</SectionMarker>
                  <h2 className="font-serif text-xl font-light">
                    Why this score?
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Every positive and negative factor contributing to the current score.
                  </p>
                </div>

                {healthScore?.factors &&
                Array.isArray(healthScore.factors) &&
                healthScore.factors.length > 0 ? (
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
                  <EmptyState
                    title="No score factors yet"
                    description="Run a score calculation to inspect contributing factors."
                  />
                )}
              </div>
            </section>
          ),

          security: (
            <section>
              <SecurityPanel
                repositoryId={id}
                initialFindings={securityFindings}
                initialScans={securityScans}
              />
            </section>
          ),

          insights: (
            <section>
              <InsightsPanel
                repositoryId={id}
                initialInsights={insightsData}
              />
            </section>
          ),

          report: (
            <section>
              <ClientReportPanel
                repositoryId={id}
                initialReports={initialReports}
                previewReport={previewReport}
                defaultExpiryDays={defaultExpiryDays}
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
                <SectionMarker>Metadata</SectionMarker>
                <h2 className="font-serif text-xl font-light">
                  Repository details
                </h2>
                <dl className="divide-y divide-border border-t border-b border-border text-sm">
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-xs font-mono text-muted-foreground">Repository</dt>
                    <dd className="font-mono text-xs text-foreground break-all">{repository.full_name}</dd>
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
                <SectionMarker>Danger zone</SectionMarker>
                <h2 className="font-serif text-xl font-light text-status-danger">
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
