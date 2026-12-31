import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight, Plus, Shield, ShieldCheck } from 'lucide-react'
import { PageHeader } from '@/components/app/page-header'
import { SectionMarker } from '@/components/app/section-marker'
import { EmptyState } from '@/components/app/empty-state'
import { SeverityBadge } from '@/components/app/status-badge'
import { formatUtcDate } from '@/lib/utils'

export default async function GlobalSecurityPage() {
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
          icon={<Shield className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
          title="No repositories connected"
          description="Connect a repository to run Vaultless secret scans and monitor open findings."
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

  const [{ data: findings }, { data: scans }] = await Promise.all([
    supabase
      .from('security_findings')
      .select('id, repository_id, file_path, line_number, secret_type, severity, status')
      .in('repository_id', repoIds)
      .eq('status', 'open'),
    supabase
      .from('security_scans')
      .select('repository_id, status, completed_at, findings_count, files_scanned, is_capped')
      .in('repository_id', repoIds)
      .order('created_at', { ascending: false }),
  ])

  const latestScans = new Map<string, NonNullable<typeof scans>[number]>()
  for (const scan of scans ?? []) {
    if (!latestScans.has(scan.repository_id)) {
      latestScans.set(scan.repository_id, scan)
    }
  }

  const severityOrder: Record<string, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  }
  const allFindings = [...(findings ?? [])].sort(
    (a, b) =>
      (severityOrder[a.severity] ?? 99) - (severityOrder[b.severity] ?? 99)
  )
  const critical = allFindings.filter((f) => f.severity === 'critical')
  const high = allFindings.filter((f) => f.severity === 'high')
  const medium = allFindings.filter((f) => f.severity === 'medium')
  const low = allFindings.filter((f) => f.severity === 'low')

  const repoMap = new Map(
    (repositories ?? []).map((r) => [r.id, r.full_name])
  )

  return (
    <div className="space-y-10 sm:space-y-12">
      <PageHeader
        marker="Vaultless scanning"
        title="Security"
        description="Open secret-scanning findings and scan coverage across all connected repositories."
      />

      {/* Severity summary strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 border-t border-b border-border divide-y md:divide-y-0 md:divide-x divide-border bg-card">
        {[
          { label: 'Critical', value: critical.length, cls: critical.length > 0 ? 'text-status-danger' : 'text-muted-foreground' },
          { label: 'High', value: high.length, cls: high.length > 0 ? 'text-status-warn' : 'text-muted-foreground' },
          { label: 'Medium', value: medium.length, cls: medium.length > 0 ? 'text-status-warn' : 'text-muted-foreground' },
          { label: 'Low', value: low.length, cls: low.length > 0 ? 'text-status-info' : 'text-muted-foreground' },
        ].map((s) => (
          <div key={s.label} className="p-4">
            <p className="text-[11px] font-mono text-muted-foreground">{s.label}</p>
            <p className={`font-serif text-3xl font-light tabular-nums mt-1 ${s.cls}`}>
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {/* Open findings */}
      <section aria-labelledby="findings-heading" className="space-y-3">
        <div className="space-y-1.5">
          <SectionMarker>Findings</SectionMarker>
          <h2 id="findings-heading" className="font-serif text-2xl font-light">
            Open findings ({allFindings.length})
          </h2>
        </div>

        {allFindings.length === 0 ? (
          <EmptyState
            tone="good"
            icon={<ShieldCheck className="h-5 w-5 text-status-good" aria-hidden="true" />}
            title="No open secret findings"
            description="Open any repository below to trigger a fresh Vaultless secret scan."
          />
        ) : (
          <ul className="border-t border-b border-border divide-y divide-border bg-card">
            {allFindings.map((finding, i) => (
              <li key={finding.id ?? i}>
                <Link
                  href={`/dashboard/${finding.repository_id}?tab=security`}
                  className="p-4 min-h-[44px] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-accent/40 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <SeverityBadge severity={finding.severity} />
                      <span className="text-sm font-medium text-foreground">
                        {finding.secret_type}
                      </span>
                      <span className="text-xs font-mono text-muted-foreground">
                        · {repoMap.get(finding.repository_id) ?? 'Unknown repo'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground font-mono break-all">
                      {finding.file_path}
                      {finding.line_number ? `:${finding.line_number}` : ''}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Repository scan status */}
      <section aria-labelledby="scan-status-heading" className="space-y-3">
        <div className="space-y-1.5">
          <SectionMarker>Coverage</SectionMarker>
          <h2 id="scan-status-heading" className="font-serif text-2xl font-light">
            Repository scan status
          </h2>
        </div>
        <ul className="border-t border-b border-border divide-y divide-border bg-card">
          {(repositories ?? []).map((repo) => {
            const scan = latestScans.get(repo.id)
            return (
              <li key={repo.id}>
                <Link
                  href={`/dashboard/${repo.id}?tab=security`}
                  className="px-4 py-3.5 min-h-[44px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-accent/40 transition-colors"
                >
                  <span className="font-mono text-sm font-medium text-foreground truncate">
                    {repo.full_name}
                  </span>
                  <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground shrink-0">
                    {scan ? (
                      <span>
                        {scan.is_capped ? 'Partial · ' : ''}
                        {scan.completed_at ? formatUtcDate(scan.completed_at) : scan.status}
                        {' · '}
                        {scan.findings_count ?? 0} findings
                      </span>
                    ) : (
                      <span>Not scanned</span>
                    )}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>

        <p className="text-xs text-muted-foreground pt-1">
          Secret scanning powered by{' '}
          <a
            href="https://github.com/1FarukDev/Vaultless"
            target="_blank"
            rel="noopener noreferrer"
            className="underline text-foreground hover:text-status-info"
          >
            Vaultless
          </a>{' '}
          by FarukDev. Source lines are never stored or displayed.
        </p>
      </section>
    </div>
  )
}
