import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { TrendingUp, TrendingDown, Minus, Bot, BarChart2 } from 'lucide-react'
import HealthScoreActions from './health-score-actions'
import InsightsPanel from './insights-panel'
import SecurityPanel from './security-panel'
import AIAssistant from './ai-assistant'
import FixListPanel from './fix-list-panel'
import ClientReportPanel from './client-report-panel'
import DisconnectRepoButton from './disconnect-repo-button'
import AnimatedScore from '@/components/animated-score'
import { TASK_SEVERITY_ORDER, type TaskSeverity } from '@/lib/tasks/builder'
import { GITHUB_USER_TOKEN_COOKIE } from '@/lib/github/user-installations'
import { enforceUserRepoAccess } from '@/lib/github/repo-access'
import { formatUtcDateTime } from '@/lib/utils'





interface Props {
  params: Promise<{ id: string }>
}

function ScoreBar({ score, label }: { score: number | null; label: string }) {
  if (score === null) {
    return (
      <div className="space-y-1">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">{label}</span>
          <span className="text-xs text-muted-foreground">Not scanned</span>
        </div>
        <div className="h-2 bg-secondary rounded-full overflow-hidden" />
      </div>
    )
  }
  const color = score >= 80 ? 'bg-green-500' : score >= 60 ? 'bg-yellow-500' : 'bg-red-500'
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium">{score}</span>
      </div>
      <div className="h-2 bg-secondary rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${color}`}
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  )
}

function FactorIcon({ impact }: { impact: string }) {
  if (impact === 'positive') return <TrendingUp className="h-4 w-4 text-green-500 shrink-0" />
  if (impact === 'negative') return <TrendingDown className="h-4 w-4 text-red-500 shrink-0" />
  return <Minus className="h-4 w-4 text-yellow-500 shrink-0" />
}

export default async function RepositoryDetailPage({ params }: Props) {
  const { id } = await params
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
        <div className="max-w-lg mx-auto py-12 space-y-4">
          <h1 className="text-xl font-semibold">GitHub session expired</h1>
          <p className="text-sm text-muted-foreground">
            Sign in again to confirm your GitHub access to{' '}
            <span className="font-mono text-foreground">{repository.full_name}</span>.
          </p>
          <Button asChild>
            <a href={`/auth/login?next=${encodeURIComponent(`/dashboard/${id}`)}`}>
              Sign in again
            </a>
          </Button>
        </div>
      )
    }

    if (accessCheck.reason === 'revoked') {
      return (
        <div className="max-w-lg mx-auto py-12 space-y-4">
          <h1 className="text-xl font-semibold">Access revoked</h1>
          <p className="text-sm text-muted-foreground">
            Your GitHub account no longer has access to{' '}
            <span className="font-mono text-foreground">{repository.full_name}</span>.
            Repository data and any shared client reports have been cut off.
          </p>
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
  const insightsData = insightsRes.data
  const securityScans = scansRes.data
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

  const overallColor = healthScore
    ? healthScore.overall >= 80
      ? 'text-green-500'
      : healthScore.overall >= 60
        ? 'text-yellow-500'
        : 'text-red-500'
    : 'text-muted-foreground'

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-semibold">{repository.full_name}</h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border bg-secondary text-secondary-foreground">
              {repository.sync_status === 'syncing'
                ? 'Running'
                : repository.sync_status === 'queued'
                  ? 'Queued'
                  : repository.sync_status === 'error'
                    ? 'Failed'
                    : repository.sync_status === 'synced'
                      ? 'Synced'
                      : 'Pending'}
            </span>
          </div>
          {repository.description && (
            <p className="text-muted-foreground mt-1">{repository.description}</p>
          )}
          <p className="text-xs text-muted-foreground mt-1">
            {repository.last_synced_at
              ? `Last synced ${formatUtcDateTime(repository.last_synced_at)}`
              : 'Not synced yet'}
          </p>
          {repository.sync_status === 'error' && repository.sync_error && (
            <p className="text-xs text-destructive mt-1">
              Last sync failed: {repository.sync_error}
            </p>
          )}
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={`/dashboard/${id}/analytics`}>
            <BarChart2 className="h-4 w-4 mr-2" />
            Analytics
          </Link>
        </Button>
      </div>


      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-1">
          <CardHeader>
            <CardTitle className="text-sm">Health Score</CardTitle>
          </CardHeader>
          <CardContent>
            {healthScore ? (
              <div className="space-y-4">
                <div className="text-center">
                  <AnimatedScore
                    score={healthScore.overall}
                    className={`text-6xl font-bold ${overallColor}`}
                  />
                  <span className="text-muted-foreground text-xl"> / 100</span>
                </div>

                <div className="space-y-3">
                  <ScoreBar score={healthScore.activity} label="Activity" />
                  <ScoreBar score={healthScore.pull_requests} label="Pull Requests" />
                  <ScoreBar score={healthScore.issues} label="Issues" />
                  <ScoreBar score={healthScore.security} label="Security" />
                  <ScoreBar score={healthScore.releases} label="Releases" />
                  <ScoreBar score={healthScore.contributors} label="Contributors" />
                  <ScoreBar score={healthScore.documentation} label="Documentation" />
                </div>
              </div>
            ) : (
              <div className="text-center space-y-3">
                <p className="text-muted-foreground text-sm">No score calculated yet.</p>
              </div>
            )}
            <div className="mt-4">
              <HealthScoreActions repositoryId={id} />
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">Why this score?</CardTitle>
          </CardHeader>
          <CardContent>
            {healthScore?.factors && Array.isArray(healthScore.factors) ? (
              <div className="space-y-3">
                {(healthScore.factors as Array<{
                  label: string
                  impact: string
                  detail: string
                }>).map((factor, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <FactorIcon impact={factor.impact} />
                    <div>
                      <p className="text-sm font-medium">{factor.label}</p>
                      <p className="text-xs text-muted-foreground">{factor.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">
                Calculate a health score to see contributing factors.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Weekly fix list</CardTitle>
        </CardHeader>
        <CardContent>
          <FixListPanel repositoryId={id} initialTasks={initialTasks} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Client report link</CardTitle>
        </CardHeader>
        <CardContent>
          <ClientReportPanel repositoryId={id} initialReports={initialReports} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Insights</CardTitle>
        </CardHeader>
        <CardContent>
          <InsightsPanel
            repositoryId={id}
            initialInsights={insightsData ?? []}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Security</CardTitle>
        </CardHeader>
        <CardContent>
          <SecurityPanel
            repositoryId={id}
            initialFindings={securityFindings ?? []}
            initialScans={securityScans ?? []}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Bot className="h-4 w-4" />
            AI Assistant
          </CardTitle>
        </CardHeader>
        <CardContent>
          <AIAssistant repositoryId={id} />
        </CardContent>
      </Card>

      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="text-sm text-destructive">Disconnect repository</CardTitle>
        </CardHeader>
        <CardContent>
          <DisconnectRepoButton
            repositoryId={id}
            repoFullName={repository.full_name}
          />
        </CardContent>
      </Card>
    </div>

  )
}
