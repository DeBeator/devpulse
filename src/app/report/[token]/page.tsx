import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createServiceClient } from '@/lib/supabase/service'
import { getInstallationOctokit, isGitHubAppConfigured } from '@/lib/github/app'
import {
  isRateLimitOrServerError,
  revokeRepoAccess,
  verifyUserIdCollaboratorPermission,
} from '@/lib/github/repo-access'
import ClientReportView from '@/components/client-report-view'
import type { ClientReportData } from '@/lib/demo/sample-data'

export const metadata: Metadata = {
  title: 'Repository Maintenance Report — DevPulse',
  robots: {
    index: false,
    follow: false,
  },
}

interface ReportPageProps {
  params: Promise<{ token: string }>
}

function isReportExpired(expiresAt: string): boolean {
  return new Date(expiresAt).getTime() < Date.now()
}

export default async function PublicClientReportPage({ params }: ReportPageProps) {
  const { token } = await params

  if (!token || token.length < 20) {
    notFound()
  }

  let supabase
  try {
    supabase = createServiceClient()
  } catch {
    notFound()
  }

  const { data: reportLink } = await supabase
    .from('client_reports')
    .select('id, repository_id, title, expires_at, revoked_at, created_at')
    .eq('token', token)
    .maybeSingle()

  if (!reportLink || reportLink.revoked_at) {
    notFound()
  }

  if (isReportExpired(reportLink.expires_at)) {
    return (
      <main className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="max-w-md border border-border p-6 space-y-2">
          <h1 className="text-lg font-semibold">This report link has expired</h1>
          <p className="text-sm text-muted-foreground">
            Ask your developer to generate a fresh DevPulse report link.
          </p>
        </div>
      </main>
    )
  }

  const [repoRes, scoresRes, tasksRes, findingsRes] = await Promise.all([
    supabase
      .from('repositories')
      .select('id, user_id, github_id, full_name, installation_id, access_revoked')
      .eq('id', reportLink.repository_id)
      .single(),
    supabase
      .from('health_scores')
      .select(
        'overall, activity, pull_requests, issues, security, releases, contributors, documentation, calculated_at'
      )
      .eq('repository_id', reportLink.repository_id)
      .order('calculated_at', { ascending: false })
      .limit(5),
    // Never select commit messages, contributor emails, or secret file paths
    supabase
      .from('fix_tasks')
      .select('severity, category, title, status')
      .eq('repository_id', reportLink.repository_id),
    supabase
      .from('security_findings')
      .select('severity')
      .eq('repository_id', reportLink.repository_id)
      .eq('status', 'open'),
  ])

  if (!repoRes.data || repoRes.data.access_revoked || !repoRes.data.installation_id) {
    notFound()
  }

  // Re-verify connecting user's own collaborator permission by resolving their
  // current username from their numeric github_id. Catch installation token errors
  // cleanly and never revoke on rate limits or 5xx.
  if (isGitHubAppConfigured()) {
    const { data: ghAccount } = await supabase
      .from('github_accounts')
      .select('github_id')
      .eq('user_id', repoRes.data.user_id)
      .maybeSingle()

    const [owner, repo] = repoRes.data.full_name.split('/')
    const githubId = ghAccount?.github_id ? Number(ghAccount.github_id) : null
    if (owner && repo && githubId) {
      let octokit = null
      try {
        octokit = await getInstallationOctokit(repoRes.data.installation_id)
      } catch (tokenErr: unknown) {
        const e = tokenErr as {
          status?: number
          message?: string
          response?: { headers?: Record<string, string | number | undefined> }
        }
        if (
          !isRateLimitOrServerError(e?.status, e?.response?.headers, e?.message) &&
          (e?.status === 401 || e?.status === 403 || e?.status === 404)
        ) {
          await revokeRepoAccess(supabase, repoRes.data.id)
          notFound()
        }
      }

      if (octokit) {
        const outcome = await verifyUserIdCollaboratorPermission(
          octokit,
          owner,
          repo,
          githubId
        )
        if (outcome === 'revoked') {
          await revokeRepoAccess(supabase, repoRes.data.id)
          notFound()
        }
      }
    }
  }

  const scores = scoresRes.data ?? []
  const latest = scores[0]
  const previous = scores[1]

  const tasks = tasksRes.data ?? []
  const openFindings = findingsRes.data ?? []

  // Strictly redact: strip security file paths / details, summarize security findings by severity count only
  const fixedThisPeriod = tasks
    .filter((t) => t.status === 'done')
    .slice(0, 10)
    .map((t) => ({
      category: t.category.replace('_', ' '),
      title:
        t.category === 'security'
          ? 'Resolved security scan finding'
          : t.title,
    }))

  const openItems: ClientReportData['openItems'] = []

  if (openFindings.length > 0) {
    const crit = openFindings.filter((f) => f.severity === 'critical').length
    openItems.push({
      severity: crit > 0 ? 'critical' : 'high',
      category: 'Security',
      summary: `${openFindings.length} open security finding${openFindings.length === 1 ? '' : 's'} under review`,
    })
  }

  for (const task of tasks) {
    if (task.status !== 'open' || task.category === 'security') continue
    openItems.push({
      severity: task.severity as 'critical' | 'high' | 'medium' | 'low',
      category: task.category.replace('_', ' '),
      summary: task.title,
    })
  }

  const trend = [...scores].reverse().map((s) => ({
    date: new Date(s.calculated_at).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    }),
    score: s.overall,
  }))

  const { data: ownerProfile } = await supabase
    .from('profiles')
    .select('business_name, business_logo_data_url')
    .eq('id', repoRes.data.user_id)
    .maybeSingle()

  const branding =
    ownerProfile?.business_name || ownerProfile?.business_logo_data_url
      ? {
          businessName: ownerProfile.business_name ?? null,
          businessLogoDataUrl: ownerProfile.business_logo_data_url ?? null,
        }
      : undefined

  const reportData: ClientReportData = {
    repositoryName: repoRes.data.full_name,
    generatedAt: reportLink.created_at,
    expiresAt: reportLink.expires_at,
    branding,
    overallScore: latest?.overall ?? 0,
    previousScore: previous?.overall ?? null,
    categories: [
      { label: 'Activity', weight: 20, score: latest?.activity ?? 0 },
      { label: 'Pull Requests', weight: 20, score: latest?.pull_requests ?? 0 },
      { label: 'Security', weight: 20, score: latest?.security ?? null },
      { label: 'Issues', weight: 15, score: latest?.issues ?? 0 },
      { label: 'Releases', weight: 10, score: latest?.releases ?? 0 },
      { label: 'Contributors', weight: 10, score: latest?.contributors ?? 0 },
      { label: 'Documentation', weight: 5, score: latest?.documentation ?? 0 },
    ],
    trend,
    fixedThisPeriod,
    openItems: openItems.slice(0, 12),
  }

  return (
    <main className="min-h-screen bg-background text-foreground py-12 px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-semibold">DevPulse</span>
          <span className="text-xs text-muted-foreground">
            Private client report (noindex)
          </span>
        </div>
        <ClientReportView report={reportData} />
      </div>
    </main>
  )
}
