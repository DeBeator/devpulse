import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createServiceClient } from '@/lib/supabase/service'
import { getInstallationOctokit, isGitHubAppConfigured } from '@/lib/github/app'
import {
  isRateLimitOrServerError,
  revokeRepoAccess,
  verifyUserIdCollaboratorPermission,
} from '@/lib/github/repo-access'
import {
  filterSnapshotForActiveRepos,
  type MonthlyClientReportSnapshot,
} from '@/lib/reports/monthly-client-report'
import { MonthlyReportSheet } from '@/components/app/monthly-report-sheet'
import { getSafeLogoDataUrl } from '@/lib/branding/logo'
import { EmptyState } from '@/components/app/empty-state'
import { DevPulseLogoMark } from '@/components/landing/hero-illustrations'
import { Clock } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Monthly Client Maintenance Report — DevPulse',
  robots: {
    index: false,
    follow: false,
  },
}

function isExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false
  return new Date(expiresAt).getTime() < Date.now()
}

export default async function PublicMonthlyClientReportPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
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

  const { data: report } = await supabase
    .from('monthly_client_reports')
    .select(
      'id, user_id, client_id, status, snapshot_json, expires_at, revoked_at, approved_at'
    )
    .eq('token', token)
    .maybeSingle()

  if (
    !report ||
    report.status !== 'approved' ||
    report.revoked_at ||
    !report.snapshot_json
  ) {
    notFound()
  }

  if (isExpired(report.expires_at)) {
    return (
      <main className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <EmptyState
            icon={<Clock className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
            title="This report link has expired"
            description="Ask your developer to approve and share a fresh DevPulse monthly client report link."
          />
        </div>
      </main>
    )
  }

  const rawSnapshot = report.snapshot_json as MonthlyClientReportSnapshot
  const snapshotRepoIds = rawSnapshot.repositories.map((r) => r.repositoryId)

  // Verify every repository in the frozen snapshot is still non-revoked & linked
  const activeRepoIds = new Set<string>()
  if (snapshotRepoIds.length > 0) {
    const [reposRes, ghAccountRes] = await Promise.all([
      supabase
        .from('repositories')
        .select('id, full_name, installation_id, access_revoked')
        .eq('user_id', report.user_id)
        .in('id', snapshotRepoIds)
        .eq('access_revoked', false)
        .not('installation_id', 'is', null),
      supabase
        .from('github_accounts')
        .select('github_id')
        .eq('user_id', report.user_id)
        .maybeSingle(),
    ])

    const githubId = ghAccountRes.data?.github_id
      ? Number(ghAccountRes.data.github_id)
      : null

    for (const repo of reposRes.data ?? []) {
      let allowed = true

      if (isGitHubAppConfigured() && githubId && repo.installation_id) {
        const [owner, repoName] = repo.full_name.split('/')
        if (owner && repoName) {
          let octokit = null
          try {
            octokit = await getInstallationOctokit(repo.installation_id)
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
              await revokeRepoAccess(supabase, repo.id)
              allowed = false
            }
          }

          if (octokit && allowed) {
            const outcome = await verifyUserIdCollaboratorPermission(
              octokit,
              owner,
              repoName,
              githubId
            )
            if (outcome === 'revoked') {
              await revokeRepoAccess(supabase, repo.id)
              allowed = false
            }
          }
        }
      }

      if (allowed) {
        activeRepoIds.add(repo.id)
      }
    }
  }

  let branding = rawSnapshot.branding
    ? {
        businessName: rawSnapshot.branding.businessName ?? null,
        businessLogoDataUrl: getSafeLogoDataUrl(
          rawSnapshot.branding.businessLogoDataUrl
        ),
      }
    : undefined
  if (!branding) {
    const { data: ownerProfile } = await supabase
      .from('profiles')
      .select('business_name, business_logo_data_url')
      .eq('id', report.user_id)
      .maybeSingle()
    const safeLogo = getSafeLogoDataUrl(ownerProfile?.business_logo_data_url)
    if (ownerProfile?.business_name || safeLogo) {
      branding = {
        businessName: ownerProfile?.business_name ?? null,
        businessLogoDataUrl: safeLogo,
      }
    }
  }

  const filteredSnapshot = filterSnapshotForActiveRepos(
    {
      ...rawSnapshot,
      branding,
      expiresAt: report.expires_at ?? rawSnapshot.expiresAt,
    },
    activeRepoIds
  )

  if (
    rawSnapshot.repositories.length > 0 &&
    filteredSnapshot.repositories.length === 0
  ) {
    notFound()
  }

  return (
    <main className="min-h-screen bg-background text-foreground py-10 sm:py-12 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
          <div className="inline-flex items-center gap-2 text-foreground">
            <DevPulseLogoMark className="h-4 w-4" />
            <span className="font-serif text-xl font-medium tracking-tight">
              DevPulse
            </span>
          </div>
          <span className="text-[11px] font-mono text-muted-foreground">
            Private client report (noindex)
          </span>
        </div>

        <MonthlyReportSheet snapshot={filteredSnapshot} />
      </div>
    </main>
  )
}
