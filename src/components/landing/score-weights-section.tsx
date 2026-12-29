import { SCORE_WEIGHTS } from '@/lib/health/scoring'

const CATEGORY_ROWS: Array<{
  key: keyof typeof SCORE_WEIGHTS
  label: string
  detail: string
}> = [
  {
    key: 'activity',
    label: 'Activity',
    detail: 'Commit frequency over the last 30 days and days since the most recent commit.',
  },
  {
    key: 'pull_requests',
    label: 'Pull Requests',
    detail: 'Stale PRs open longer than 14 days, merge rate, average merge time, and review activity (including approvals without comments).',
  },
  {
    key: 'security',
    label: 'Security',
    detail: 'Open findings from the latest completed Vaultless scan. If a repo has not been scanned yet, it shows "Not scanned" and the remaining 6 categories are reweighted to 100%.',
  },
  {
    key: 'issues',
    label: 'Issues',
    detail: 'Issue resolution rate and open issues older than 30 days.',
  },
  {
    key: 'releases',
    label: 'Releases',
    detail: 'Days since the last non-prerelease tag and overall release consistency.',
  },
  {
    key: 'contributors',
    label: 'Contributors',
    detail: 'Active contributor count and whether one person accounts for over 90% of commits.',
  },
  {
    key: 'documentation',
    label: 'Documentation',
    detail: 'Verified via the GitHub API to check whether a README file exists in the repository.',
  },
]

export default function ScoreWeightsSection() {
  return (
    <section className="border-t border-border py-14">
      <div className="max-w-6xl mx-auto px-6">
        <div className="max-w-2xl mb-8">
          <h2 className="text-2xl font-semibold tracking-tight">
            What the score measures
          </h2>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
            Every score is deterministic and calculated from the weights below. No black-box grading.
          </p>
        </div>

        <div className="border-t border-b border-border divide-y divide-border">
          {CATEGORY_ROWS.map((row) => {
            const pct = Math.round(SCORE_WEIGHTS[row.key] * 100)
            return (
              <div
                key={row.key}
                className="py-3.5 grid sm:grid-cols-12 gap-2 sm:gap-6 items-baseline"
              >
                <div className="sm:col-span-3 flex items-baseline justify-between sm:justify-start sm:gap-4">
                  <span className="text-sm font-medium">{row.label}</span>
                  <span className="text-sm font-mono text-muted-foreground tabular-nums">
                    {pct}%
                  </span>
                </div>
                <p className="sm:col-span-9 text-sm text-muted-foreground leading-relaxed">
                  {row.detail}
                </p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
