import type { ClientReportData } from '@/lib/demo/sample-data'

function statusTextColor(score: number | null): string {
  if (score === null) return 'text-muted-foreground'
  if (score >= 80) return 'text-[#1D7A4C] dark:text-[#4CC38A]'
  if (score >= 60) return 'text-[#A86400] dark:text-[#E5A54B]'
  return 'text-[#C2362B] dark:text-[#F07067]'
}

function severityBadge(severity: 'critical' | 'high' | 'medium' | 'low'): string {
  if (severity === 'critical') return 'text-[#C2362B] dark:text-[#F07067]'
  if (severity === 'high' || severity === 'medium') return 'text-[#A86400] dark:text-[#E5A54B]'
  return 'text-muted-foreground'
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

  return (
    <div className="border border-border bg-card text-card-foreground">
      {/* Header */}
      <div className="px-5 py-4 border-b border-border flex items-baseline justify-between gap-4 flex-wrap">
        <div>
          <p className="text-xs text-muted-foreground">
            {isSample ? 'Sample maintenance report' : 'Repository maintenance report'}
          </p>
          <h3 className="text-base font-semibold font-mono mt-0.5">
            {report.repositoryName}
          </h3>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">
            Generated {new Date(report.generatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </p>
          {report.expiresAt && (
            <p className="text-xs text-muted-foreground">
              Link valid until {new Date(report.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </p>
          )}
        </div>
      </div>

      {/* Score + Trend */}
      <div className="grid md:grid-cols-12 border-b border-border">
        <div className="md:col-span-4 px-5 py-5 md:border-r border-b md:border-b-0 border-border">
          <p className="text-xs text-muted-foreground">Overall health score</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className={`text-4xl font-semibold tabular-nums ${statusTextColor(report.overallScore)}`}>
              {report.overallScore}
            </span>
            <span className="text-sm text-muted-foreground">/ 100</span>
          </div>
          {delta !== null && (
            <p className="text-xs text-muted-foreground mt-1.5">
              {delta > 0
                ? `Up ${delta} points since last report`
                : delta < 0
                  ? `Down ${Math.abs(delta)} points since last report`
                  : 'Unchanged since last report'}
            </p>
          )}
        </div>

        <div className="md:col-span-8 px-5 py-5">
          <p className="text-xs text-muted-foreground mb-3">5-week score trend</p>
          <div className="grid grid-cols-5 gap-2 items-end h-16">
            {report.trend.map((pt) => (
              <div key={pt.date} className="flex flex-col items-start gap-1">
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {pt.score}
                </span>
                <div className="w-full bg-muted h-10 flex items-end">
                  <div
                    className="w-full bg-foreground/80"
                    style={{ height: `${Math.max(10, pt.score)}%` }}
                  />
                </div>
                <span className="text-[11px] text-muted-foreground">{pt.date}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Category breakdown */}
      <div className="px-5 py-4 border-b border-border">
        <p className="text-xs text-muted-foreground mb-3">Category breakdown</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-2.5">
          {report.categories.map((cat) => (
            <div
              key={cat.label}
              className="flex items-baseline justify-between border-b border-border/60 pb-1.5 text-sm"
            >
              <span className="text-muted-foreground">
                {cat.label}{' '}
                <span className="text-xs">({cat.weight}%)</span>
              </span>
              <span className={`font-medium tabular-nums ${statusTextColor(cat.score)}`}>
                {cat.score === null ? 'Not scanned' : cat.score}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Fixed & Open */}
      <div className="grid md:grid-cols-2">
        <div className="px-5 py-4 md:border-r border-b md:border-b-0 border-border">
          <p className="text-xs font-medium text-foreground mb-2.5">
            Completed since last check
          </p>
          {report.fixedThisPeriod.length === 0 ? (
            <p className="text-xs text-muted-foreground">No items closed yet.</p>
          ) : (
            <ul className="space-y-2">
              {report.fixedThisPeriod.map((item, idx) => (
                <li key={idx} className="text-xs leading-relaxed">
                  <span className="text-[#1D7A4C] dark:text-[#4CC38A] font-medium mr-1.5">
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
          <p className="text-xs font-medium text-foreground mb-2.5">
            Open items for this week
          </p>
          {report.openItems.length === 0 ? (
            <p className="text-xs text-muted-foreground">No open maintenance items.</p>
          ) : (
            <ul className="space-y-2">
              {report.openItems.map((item, idx) => (
                <li key={idx} className="text-xs leading-relaxed">
                  <span className={`font-medium mr-1.5 capitalize ${severityBadge(item.severity)}`}>
                    {item.severity}
                  </span>
                  <span className="text-foreground">{item.summary}</span>
                  <span className="text-muted-foreground"> · {item.category}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Redaction note */}
      <div className="px-5 py-3 border-t border-border bg-muted/30 text-[11px] text-muted-foreground">
        Client reports exclude secret values, file paths of security findings, commit messages, and contributor email addresses.
      </div>
    </div>
  )
}
