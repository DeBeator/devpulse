import type { ClientReportData } from '@/lib/demo/sample-data'
import { getSafeLogoDataUrl } from '@/lib/branding/logo'
import { formatUtcDate } from '@/lib/utils'

function statusTextColor(score: number | null): string {
  if (score === null) return 'text-muted-foreground'
  if (score >= 80) return 'text-status-good'
  if (score >= 60) return 'text-status-warn'
  return 'text-status-danger'
}

function statusLabel(score: number | null): string {
  if (score === null) return 'Not scanned'
  if (score >= 80) return 'Healthy'
  if (score >= 60) return 'Needs attention'
  return 'At risk'
}

function severityText(severity: 'critical' | 'high' | 'medium' | 'low'): string {
  if (severity === 'critical') return 'text-status-danger'
  if (severity === 'high' || severity === 'medium') return 'text-status-warn'
  return 'text-status-info'
}

export default function ClientReportView({
  report,
  isSample = false,
}: {
  report: ClientReportData
  isSample?: boolean
}) {
  const delta =
    report.previousScore !== null ? report.overallScore - report.previousScore : null
  const safeLogoUrl = getSafeLogoDataUrl(report.branding?.businessLogoDataUrl)

  return (
    <div className="border border-border bg-card text-card-foreground">
      {/* Header */}
      <div className="paper-grain px-5 py-4 border-b border-border flex items-start justify-between gap-4 flex-wrap">
        <div className="space-y-1.5 min-w-0">
          {(safeLogoUrl || report.branding?.businessName) && (
            <div className="flex items-center gap-2.5 pb-1">
              {safeLogoUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={safeLogoUrl}
                  alt={
                    report.branding?.businessName
                      ? `${report.branding.businessName} logo`
                      : 'Maintainer logo'
                  }
                  className="h-7 w-auto max-w-[120px] object-contain border border-border bg-background p-0.5"
                />
              )}
              {report.branding?.businessName && (
                <span className="text-xs font-medium text-foreground">
                  {report.branding.businessName}
                </span>
              )}
            </div>
          )}
          <p className="text-[11px] font-mono text-muted-foreground">
            {isSample ? 'Sample maintenance report' : 'Repository maintenance report'}
          </p>
          <h3 className="text-base font-medium font-mono mt-0.5 break-all">
            {report.repositoryName}
          </h3>
        </div>
        <div className="text-left sm:text-right font-mono text-[11px] text-muted-foreground">
          <p>Generated {formatUtcDate(report.generatedAt)}</p>
          {report.expiresAt && <p>Valid until {formatUtcDate(report.expiresAt)}</p>}
        </div>
      </div>

      {/* Score + Trend */}
      <div className="grid md:grid-cols-12 border-b border-border">
        <div className="md:col-span-4 px-5 py-5 md:border-r border-b md:border-b-0 border-border">
          <p className="text-xs font-mono text-muted-foreground">Overall health score</p>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span
              className={`font-serif text-4xl font-light tabular-nums ${statusTextColor(report.overallScore)}`}
            >
              {report.overallScore}
            </span>
            <span className="text-xs font-mono text-muted-foreground">/ 100</span>
            <span className={`text-[11px] font-mono ${statusTextColor(report.overallScore)}`}>
              {statusLabel(report.overallScore)}
            </span>
          </div>
          {delta !== null && (
            <p className="text-xs text-muted-foreground mt-2">
              {delta > 0
                ? `Up ${delta} points since last report`
                : delta < 0
                  ? `Down ${Math.abs(delta)} points since last report`
                  : 'Unchanged since last report'}
            </p>
          )}
        </div>

        <div className="md:col-span-8 px-5 py-5">
          <p className="text-xs font-mono text-muted-foreground mb-3">5-week score trend</p>
          {report.trend.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4">
              Not enough score history yet.
            </p>
          ) : (
            <div className="grid grid-cols-5 gap-2 items-end h-16">
              {report.trend.map((pt, idx) => (
                <div key={`${pt.date}-${idx}`} className="flex flex-col items-start gap-1">
                  <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                    {pt.score}
                  </span>
                  <div className="w-full bg-secondary h-10 flex items-end">
                    <div
                      className="w-full bg-foreground/80"
                      style={{ height: `${Math.max(10, pt.score)}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground truncate w-full">
                    {pt.date}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Category breakdown */}
      <div className="px-5 py-4 border-b border-border">
        <p className="text-xs font-mono text-muted-foreground mb-3">Category breakdown</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-2.5">
          {report.categories.map((cat) => (
            <div
              key={cat.label}
              className="flex items-baseline justify-between border-b border-border/70 pb-1.5 text-sm"
            >
              <span className="text-muted-foreground">
                {cat.label}{' '}
                <span className="text-[11px] font-mono">({cat.weight}%)</span>
              </span>
              <span className={`font-mono text-xs font-medium tabular-nums ${statusTextColor(cat.score)}`}>
                {cat.score === null ? 'Not scanned' : cat.score}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Fixed & Open */}
      <div className="grid md:grid-cols-2">
        <div className="px-5 py-4 md:border-r border-b md:border-b-0 border-border">
          <p className="text-xs font-mono text-foreground mb-2.5">
            Completed since last check
          </p>
          {report.fixedThisPeriod.length === 0 ? (
            <p className="text-xs text-muted-foreground">No items closed yet.</p>
          ) : (
            <ul className="space-y-2">
              {report.fixedThisPeriod.map((item, idx) => (
                <li key={idx} className="text-xs leading-relaxed">
                  <span className="text-status-good font-mono font-medium mr-1.5">
                    Done
                  </span>
                  <span className="text-foreground">{item.title}</span>
                  <span className="text-muted-foreground"> · {item.category}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-mono text-foreground mb-2.5">
            Open items for this week
          </p>
          {report.openItems.length === 0 ? (
            <p className="text-xs text-muted-foreground">No open maintenance items.</p>
          ) : (
            <ul className="space-y-2">
              {report.openItems.map((item, idx) => (
                <li key={idx} className="text-xs leading-relaxed">
                  <span className={`font-mono font-medium mr-1.5 capitalize ${severityText(item.severity)}`}>
                    {item.severity}
                  </span>
                  {item.deferred && (
                    <span className="inline-flex items-center px-1.5 py-0.5 mr-1.5 text-[10px] font-mono border border-border bg-muted text-muted-foreground">
                      Deferred
                    </span>
                  )}
                  <span className="text-foreground">{item.summary}</span>
                  <span className="text-muted-foreground"> · {item.category}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Redaction note */}
      <div className="px-5 py-3 border-t border-border bg-secondary/40 text-[11px] font-mono text-muted-foreground">
        Client reports exclude secret values, file paths of security findings, commit messages, and contributor email addresses.
      </div>
    </div>
  )
}
