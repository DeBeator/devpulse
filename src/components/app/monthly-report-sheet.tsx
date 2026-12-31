import type { MonthlyClientReportSnapshot } from '@/lib/reports/monthly-client-report'
import { getSafeLogoDataUrl } from '@/lib/branding/logo'
import { ScoreNumeral } from './score-numeral'
import { SectionMarker } from './section-marker'
import { SeverityBadge } from './status-badge'
import { formatUtcDate } from '@/lib/utils'

function formatPeriodLabel(periodMonth: string): string {
  const [year, month] = periodMonth.split('-').map(Number)
  if (!year || !month) return periodMonth
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function MonthlyReportSheet({
  snapshot,
  isDraft = false,
}: {
  snapshot: MonthlyClientReportSnapshot
  isDraft?: boolean
}) {
  const safeLogoUrl = getSafeLogoDataUrl(snapshot.branding?.businessLogoDataUrl)

  return (
    <article className="border border-border bg-card text-card-foreground">
      {/* Header (paper grain on header) */}
      <div className="paper-grain px-5 py-5 border-b border-border flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1.5">
          {(safeLogoUrl || snapshot.branding?.businessName) && (
            <div className="flex items-center gap-2.5 pb-1">
              {safeLogoUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={safeLogoUrl}
                  alt={
                    snapshot.branding?.businessName
                      ? `${snapshot.branding.businessName} logo`
                      : 'Maintainer logo'
                  }
                  className="h-8 w-auto max-w-[140px] object-contain border border-border bg-background p-0.5"
                />
              )}
              {snapshot.branding?.businessName && (
                <span className="text-xs font-medium text-foreground">
                  {snapshot.branding.businessName}
                </span>
              )}
            </div>
          )}
          <div className="flex items-center gap-2 flex-wrap">
            <SectionMarker>
              {isDraft ? 'Draft preview' : 'Approved monthly snapshot'}
            </SectionMarker>
            <span className="text-xs font-mono text-muted-foreground">
              {formatPeriodLabel(snapshot.periodMonth)}
            </span>
          </div>
          <h3 className="font-serif text-2xl sm:text-3xl font-light tracking-[-0.02em]">
            {snapshot.clientName}
          </h3>
        </div>
        <div className="text-left sm:text-right font-mono text-[11px] text-muted-foreground space-y-0.5">
          <p>Snapshot {formatUtcDate(snapshot.generatedAt)}</p>
          {snapshot.expiresAt && <p>Valid until {formatUtcDate(snapshot.expiresAt)}</p>}
        </div>
      </div>

      {/* Maintainer note */}
      {snapshot.maintainerNote && (
        <div className="px-5 py-4 border-b border-border bg-secondary/30 space-y-1.5">
          <p className="text-[11px] font-mono text-muted-foreground">
            Maintainer note
          </p>
          <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
            {snapshot.maintainerNote}
          </p>
        </div>
      )}

      {/* Aggregate summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 border-b border-border divide-y lg:divide-y-0 lg:divide-x divide-border">
        <div className="p-4 sm:p-5 space-y-1">
          <p className="text-[11px] font-mono text-muted-foreground">
            Average score
          </p>
          <ScoreNumeral
            score={snapshot.summary.averageScore}
            size="md"
            showDenominator
          />
          <p className="text-xs font-mono text-muted-foreground">
            {snapshot.summary.averageChangeLabel}
            {snapshot.summary.comparableRepoCount > 0 &&
              snapshot.summary.comparableRepoCount < snapshot.summary.repositoryCount && (
                <span>
                  {' '}
                  ({snapshot.summary.comparableRepoCount} of{' '}
                  {snapshot.summary.repositoryCount} repos with prior data)
                </span>
              )}
          </p>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <p className="text-[11px] font-mono text-muted-foreground">
            Confirmed fixes
          </p>
          <p className="font-serif text-3xl font-light tabular-nums text-status-good">
            {snapshot.summary.confirmedFixCount}
          </p>
          <p className="text-xs text-muted-foreground">
            Verified by completed scan
          </p>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <p className="text-[11px] font-mono text-muted-foreground">
            Work completed
          </p>
          <p className="font-serif text-3xl font-light tabular-nums text-status-info">
            {snapshot.summary.workCompletedCount ?? 0}
          </p>
          <p className="text-xs text-muted-foreground">
            Merged PRs, issues, releases
          </p>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <p className="text-[11px] font-mono text-muted-foreground">
            Marked done
          </p>
          <p className="font-serif text-3xl font-light tabular-nums text-foreground">
            {snapshot.summary.markedDoneCount}
          </p>
          <p className="text-xs text-muted-foreground">
            Marked done by maintainer
          </p>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <p className="text-[11px] font-mono text-muted-foreground">
            Open items
          </p>
          <p className="font-serif text-3xl font-light tabular-nums text-status-warn">
            {snapshot.summary.openItemCount}
          </p>
          <p className="text-xs text-muted-foreground">
            Across {snapshot.summary.repositoryCount}{' '}
            {snapshot.summary.repositoryCount === 1 ? 'repo' : 'repos'}
          </p>
        </div>
      </div>

      {/* Per-repository sections */}
      {snapshot.repositories.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-muted-foreground">
          No active repositories are included in this report.
        </div>
      ) : (
        <div className="divide-y divide-border">
          {snapshot.repositories.map((repo) => {
            const workCompleted = repo.workCompleted ?? []
            const confirmedTotal =
              repo.counts?.resolvedFindings ?? repo.confirmedFixes.length
            const workTotal =
              repo.counts?.workCompleted ?? workCompleted.length
            const doneTotal =
              repo.counts?.markedDoneTasks ?? repo.markedDoneTasks.length
            const openTotal =
              repo.counts?.openItems ?? repo.openItems.length
            const moreReleases = repo.moreCounts?.releases ?? 0
            const moreDone = repo.moreCounts?.markedDoneTasks ?? 0
            const moreOpen = repo.moreCounts?.openTasks ?? 0

            return (
              <section key={repo.repositoryId} className="px-5 py-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-3 border-b border-border/70">
                  <div>
                    <h4 className="font-mono text-sm font-medium text-foreground break-all">
                      {repo.repositoryName}
                    </h4>
                    <p className="text-xs font-mono text-muted-foreground mt-0.5">
                      Score change: {repo.scoreChangeLabel} · Security:{' '}
                      {repo.securityScore === null
                        ? 'Not scanned'
                        : `${repo.securityScore}/100`}
                    </p>
                  </div>
                  <ScoreNumeral
                    score={repo.currentScore}
                    size="sm"
                    showDenominator
                  />
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
                  {/* 1. Confirmed fixes (scan) */}
                  <div className="space-y-2">
                    <p className="font-mono text-[11px] text-status-good">
                      Confirmed fixes ({confirmedTotal})
                    </p>
                    {repo.confirmedFixes.length === 0 ? (
                      <p className="text-muted-foreground">
                        No scan-confirmed fixes this month.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {repo.confirmedFixes.map((fix, i) => (
                          <li key={i} className="leading-relaxed">
                            <span className="text-foreground font-medium">
                              {fix.summary}
                            </span>
                            <span className="block text-[11px] text-muted-foreground">
                              {fix.detail}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* 2. Work completed (merged PRs, closed issues, releases) */}
                  <div className="space-y-2">
                    <p className="font-mono text-[11px] text-status-info">
                      Work completed ({workTotal})
                    </p>
                    {workCompleted.length === 0 ? (
                      <p className="text-muted-foreground">
                        No merged PRs, closed issues, or releases this month.
                      </p>
                    ) : (
                      <>
                        <ul className="space-y-1.5">
                          {workCompleted.map((item, i) => (
                            <li key={i} className="leading-relaxed">
                              <span className="text-foreground font-medium">
                                {item.summary}
                              </span>
                              <span className="block text-[11px] text-muted-foreground">
                                {item.detail}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {moreReleases > 0 && (
                          <p className="font-mono text-[11px] text-muted-foreground">
                            and {moreReleases} more release{moreReleases === 1 ? '' : 's'}
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  {/* 3. Marked done by maintainer */}
                  <div className="space-y-2">
                    <p className="font-mono text-[11px] text-foreground">
                      Marked done ({doneTotal})
                    </p>
                    {repo.markedDoneTasks.length === 0 ? (
                      <p className="text-muted-foreground">
                        No tasks marked done this month.
                      </p>
                    ) : (
                      <>
                        <ul className="space-y-1.5">
                          {repo.markedDoneTasks.map((task, i) => (
                            <li key={i} className="leading-relaxed">
                              <span className="text-foreground">{task.title}</span>
                              <span className="text-muted-foreground">
                                {' '}
                                · {task.category}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {moreDone > 0 && (
                          <p className="font-mono text-[11px] text-muted-foreground">
                            and {moreDone} more
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  {/* 4. Open items */}
                  <div className="space-y-2">
                    <p className="font-mono text-[11px] text-status-warn">
                      Open items ({openTotal})
                    </p>
                    {repo.openItems.length === 0 ? (
                      <p className="text-muted-foreground">
                        No open maintenance items.
                      </p>
                    ) : (
                      <>
                        <ul className="space-y-2">
                          {repo.openItems.map((item, i) => (
                            <li key={i} className="space-y-0.5 leading-relaxed">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <SeverityBadge severity={item.severity} />
                                {item.deferred && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono border border-border bg-muted text-muted-foreground">
                                    Deferred
                                  </span>
                                )}
                                <span className="text-muted-foreground font-mono text-[11px]">
                                  {item.category}
                                </span>
                              </div>
                              <p className="text-foreground">{item.summary}</p>
                            </li>
                          ))}
                        </ul>
                        {moreOpen > 0 && (
                          <p className="font-mono text-[11px] text-muted-foreground">
                            and {moreOpen} more
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </section>
            )
          })}
        </div>
      )}

      {/* Redaction note */}
      <div className="px-5 py-3 border-t border-border bg-secondary/40 text-[11px] font-mono text-muted-foreground">
        Client reports are frozen at approval, marked noindex, and exclude secret values, file paths of security findings, commit messages, and contributor email addresses.
      </div>
    </article>
  )
}
