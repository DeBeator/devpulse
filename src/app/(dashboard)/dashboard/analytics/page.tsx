import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight, GitBranch, Plus } from 'lucide-react'
import {
  AppStatePanel,
  getScoreMeta,
  SyncStatusBadge,
} from '@/components/app/status-badge'

export default async function GlobalAnalyticsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: repositories } = await supabase
    .from('repositories')
    .select('*')
    .eq('user_id', user.id)
    .eq('access_revoked', false)
    .order('created_at', { ascending: false })

  if (!repositories || repositories.length === 0) {
    return (
      <div className="py-12 max-w-xl mx-auto">
        <AppStatePanel
          icon={<GitBranch className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
          title="No repositories connected"
          description="Connect a repository to see 12-week commit, pull request, issue, and release analytics."
          action={
            <Link
              href="/repositories"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Connect repository
            </Link>
          }
        />
      </div>
    )
  }

  const repoIds = repositories.map((r) => r.id)

  const [commitsRes, prsRes, issuesRes, releasesRes, healthRes] =
    await Promise.all([
      supabase
        .from('commits')
        .select('id', { count: 'exact', head: true })
        .in('repository_id', repoIds),
      supabase
        .from('pull_requests')
        .select('state, merged')
        .in('repository_id', repoIds),
      supabase
        .from('issues')
        .select('state')
        .in('repository_id', repoIds),
      supabase
        .from('releases')
        .select('id', { count: 'exact', head: true })
        .in('repository_id', repoIds),
      supabase
        .from('health_scores')
        .select('repository_id, overall')
        .in('repository_id', repoIds)
        .order('calculated_at', { ascending: false }),
    ])

  const prs = prsRes.data ?? []
  const issues = issuesRes.data ?? []

  const latestScores = new Map<string, number>()
  for (const score of healthRes.data ?? []) {
    if (!latestScores.has(score.repository_id)) {
      latestScores.set(score.repository_id, score.overall)
    }
  }

  const avgHealth =
    latestScores.size > 0
      ? Math.round(
          Array.from(latestScores.values()).reduce((a, b) => a + b, 0) /
            latestScores.size
        )
      : null

  const stats = [
    { label: 'Total commits', value: commitsRes.count ?? 0 },
    { label: 'Open PRs', value: prs.filter((p) => p.state === 'open').length },
    { label: 'Merged PRs', value: prs.filter((p) => p.merged).length },
    { label: 'Open issues', value: issues.filter((i) => i.state === 'open').length },
    { label: 'Releases', value: releasesRes.count ?? 0 },
    { label: 'Avg health', value: avgHealth !== null ? `${avgHealth}/100` : '—' },
  ]

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-border">
        <h1 className="font-serif text-3xl sm:text-4xl font-light tracking-[-0.02em]">
          Analytics
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Aggregate activity across {repositories.length} connected{' '}
          {repositories.length === 1 ? 'repository' : 'repositories'}.
        </p>
      </div>

      {/* Thin-ruled metrics strip */}
      <section aria-label="Aggregate metrics">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-t border-b border-border divide-y sm:divide-y-0 sm:divide-x divide-border bg-card">
          {stats.map((stat) => (
            <div key={stat.label} className="p-4">
              <p className="text-[11px] font-mono text-muted-foreground">
                {stat.label}
              </p>
              <p className="font-serif text-3xl font-normal tabular-nums mt-1 text-foreground">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Per-repository breakdown */}
      <section aria-labelledby="breakdown-heading" className="space-y-3">
        <h2 id="breakdown-heading" className="font-serif text-2xl font-normal">
          Repository breakdown
        </h2>
        <ul className="border-t border-b border-border divide-y divide-border bg-card">
          {repositories.map((repo) => {
            const health = latestScores.get(repo.id)
            const scoreMeta = getScoreMeta(health)

            return (
              <li key={repo.id}>
                <Link
                  href={`/dashboard/${repo.id}/analytics`}
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-accent/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-medium text-foreground truncate">
                      {repo.full_name}
                    </p>
                    {repo.description && (
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {repo.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {health !== undefined ? (
                      <span className={`font-mono text-xs font-medium ${scoreMeta.textClass}`}>
                        {health}/100 · {scoreMeta.label}
                      </span>
                    ) : (
                      <span className="text-xs font-mono text-muted-foreground">
                        Not scored
                      </span>
                    )}
                    <SyncStatusBadge status={repo.sync_status} />
                    <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
