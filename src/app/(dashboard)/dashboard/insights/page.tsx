import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight, Lightbulb, Plus } from 'lucide-react'
import { PageHeader } from '@/components/app/page-header'
import { SectionMarker } from '@/components/app/section-marker'
import { EmptyState } from '@/components/app/empty-state'
import { SeverityBadge } from '@/components/app/status-badge'

export default async function GlobalInsightsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: repositories } = await supabase
    .from('repositories')
    .select('id, full_name')
    .eq('user_id', user.id)
    .eq('access_revoked', false)

  const repoIds = (repositories ?? []).map((r) => r.id)

  if (repoIds.length === 0) {
    return (
      <div className="py-10 max-w-xl mx-auto">
        <EmptyState
          icon={<Lightbulb className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
          title="No repositories connected"
          description="Connect a repository first to generate maintenance insights."
          action={
            <Link
              href="/repositories"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Connect repository
            </Link>
          }
        />
      </div>
    )
  }

  const { data: insights } = await supabase
    .from('insights')
    .select('*')
    .in('repository_id', repoIds)
    .eq('status', 'active')
    .order('created_at', { ascending: false })

  const repoMap = new Map(
    (repositories ?? []).map((r) => [r.id, r.full_name])
  )

  const allInsights = insights ?? []
  const critical = allInsights.filter((i) => i.severity === 'critical')
  const warnings = allInsights.filter((i) => i.severity === 'warning')
  const info = allInsights.filter((i) => i.severity === 'info')
  const good = allInsights.filter((i) => i.severity === 'good')
  const ordered = [...critical, ...warnings, ...info, ...good]

  return (
    <div className="space-y-10 sm:space-y-12">
      <PageHeader
        marker="Maintenance signals"
        title="Insights"
        description={
          allInsights.length > 0
            ? `${allInsights.length} active insight${allInsights.length !== 1 ? 's' : ''} across your connected repositories.`
            : 'No active insights yet.'
        }
      />

      {allInsights.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-b border-border divide-y sm:divide-y-0 sm:divide-x divide-border bg-card">
          <div className="p-4">
            <p className="text-[11px] font-mono text-muted-foreground">Critical</p>
            <p className={`font-serif text-3xl font-light tabular-nums mt-1 ${critical.length > 0 ? 'text-status-danger' : 'text-muted-foreground'}`}>
              {critical.length}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-mono text-muted-foreground">Warnings</p>
            <p className={`font-serif text-3xl font-light tabular-nums mt-1 ${warnings.length > 0 ? 'text-status-warn' : 'text-muted-foreground'}`}>
              {warnings.length}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-mono text-muted-foreground">Info</p>
            <p className="font-serif text-3xl font-light tabular-nums mt-1 text-status-info">
              {info.length}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-mono text-muted-foreground">Healthy</p>
            <p className="font-serif text-3xl font-light tabular-nums mt-1 text-status-good">
              {good.length}
            </p>
          </div>
        </div>
      )}

      {ordered.length === 0 ? (
        <EmptyState
          icon={<Lightbulb className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
          title="No active insights"
          description="Open any connected repository and click Generate Insights in its Insights tab."
          action={
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              Go to Overview
            </Link>
          }
        />
      ) : (
        <section className="space-y-3">
          <SectionMarker>All active insights</SectionMarker>
          <ul className="border-t border-b border-border divide-y divide-border bg-card">
            {ordered.map((insight, i) => (
              <li key={insight.id ?? i}>
                <Link
                  href={`/dashboard/${insight.repository_id}?tab=insights`}
                  className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 hover:bg-accent/40 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <SeverityBadge severity={insight.severity} />
                      <span className="text-xs font-mono text-muted-foreground">
                        {repoMap.get(insight.repository_id) ?? 'Unknown'}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-foreground">
                      {insight.title}
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {insight.description}
                    </p>
                    <p className="text-xs text-foreground/90 leading-relaxed">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Next step:{' '}
                      </span>
                      {insight.recommendation}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0 mt-1" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
