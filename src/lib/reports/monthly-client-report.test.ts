import { describe, it, expect } from 'vitest'
import {
  buildMonthlyClientReportSnapshot,
  filterSnapshotForActiveRepos,
  formatScoreChangeLabel,
  isValidPeriodMonth,
} from './monthly-client-report'

describe('monthly client report builder', () => {
  it('validates YYYY-MM period strings', () => {
    expect(isValidPeriodMonth('2026-12')).toBe(true)
    expect(isValidPeriodMonth('2026-01')).toBe(true)
    expect(isValidPeriodMonth('2026-13')).toBe(false)
    expect(isValidPeriodMonth('2026-1')).toBe(false)
    expect(isValidPeriodMonth('not-a-date')).toBe(false)
  })

  it('shows "No earlier data" instead of inventing a score change when only one score exists', () => {
    expect(formatScoreChangeLabel(82, null)).toBe('No earlier data')
    expect(formatScoreChangeLabel(null, 70)).toBe('No earlier data')
    expect(formatScoreChangeLabel(82, 76)).toBe('Up 6 points')
    expect(formatScoreChangeLabel(70, 74)).toBe('Down 4 points')
    expect(formatScoreChangeLabel(80, 80)).toBe('Unchanged (0 points)')

    const snapshot = buildMonthlyClientReportSnapshot({
      clientName: 'Northstar Commerce',
      periodMonth: '2026-12',
      maintainerNote: 'Focused on checkout stability.',
      generatedAt: '2026-12-30T12:00:00Z',
      repositories: [
        {
          id: 'repo-1',
          full_name: 'northstar/storefront',
          scores: [
            { overall: 84, security: 100, calculated_at: '2026-12-28T00:00:00Z' },
          ],
          openTasks: [],
          doneTasksInPeriod: [],
          openFindings: [],
          resolvedFindings: [],
          mergedPrCount: 0,
          closedIssueCount: 0,
          releases: [],
        },
      ],
    })

    expect(snapshot.repositories[0].previousScore).toBeNull()
    expect(snapshot.repositories[0].scoreDelta).toBeNull()
    expect(snapshot.repositories[0].scoreChangeLabel).toBe('No earlier data')
    expect(snapshot.summary.averageChangeLabel).toBe('No earlier data')
  })

  it('compares average score change ONLY across repos that have both current and previous scores', () => {
    const snapshot = buildMonthlyClientReportSnapshot({
      clientName: 'Agency Client',
      periodMonth: '2026-12',
      maintainerNote: '',
      generatedAt: '2026-12-30T12:00:00Z',
      repositories: [
        {
          // Has both scores: 80 -> 90 (+10)
          id: 'repo-with-history',
          full_name: 'client/core',
          scores: [
            { overall: 90, security: 100, calculated_at: '2026-12-28T00:00:00Z' },
            { overall: 80, security: 100, calculated_at: '2026-11-28T00:00:00Z' },
          ],
          openTasks: [],
          doneTasksInPeriod: [],
          openFindings: [],
          resolvedFindings: [],
          mergedPrCount: 0,
          closedIssueCount: 0,
          releases: [],
        },
        {
          // Newly connected repo with only 1 score (40) — must NOT skew the delta!
          id: 'repo-new',
          full_name: 'client/new-service',
          scores: [
            { overall: 40, security: null, calculated_at: '2026-12-28T00:00:00Z' },
          ],
          openTasks: [],
          doneTasksInPeriod: [],
          openFindings: [],
          resolvedFindings: [],
          mergedPrCount: 0,
          closedIssueCount: 0,
          releases: [],
        },
      ],
    })

    // Overall current average across both repos is (90 + 40) / 2 = 65
    expect(snapshot.summary.averageScore).toBe(65)
    // Comparable average compares ONLY repo-with-history (90 vs 80 = Up 10 points),
    // NOT 65 vs 80 (which would falsely say Down 15 points!)
    expect(snapshot.summary.comparableRepoCount).toBe(1)
    expect(snapshot.summary.previousAverageScore).toBe(80)
    expect(snapshot.summary.averageChangeLabel).toBe('Up 10 points')
  })

  it('separates scan-confirmed fixes, work completed (PRs/issues/releases), and maintainer-marked done tasks', () => {
    const snapshot = buildMonthlyClientReportSnapshot({
      clientName: 'Northstar Commerce',
      periodMonth: '2026-12',
      maintainerNote: 'Rotated API keys and shipped v2.1.0.',
      generatedAt: '2026-12-30T12:00:00Z',
      repositories: [
        {
          id: 'repo-1',
          full_name: 'northstar/storefront',
          scores: [
            { overall: 88, security: 100, calculated_at: '2026-12-29T00:00:00Z' },
            { overall: 74, security: 75, calculated_at: '2026-11-30T00:00:00Z' },
          ],
          openTasks: [
            {
              severity: 'high',
              category: 'pull_requests',
              title: 'Review stale PR #142',
            },
          ],
          doneTasksInPeriod: [
            {
              severity: 'critical',
              category: 'security',
              title: 'Rotate key in src/lib/shipping.ts:28',
              resolved_at: '2026-12-16T00:00:00Z',
            },
            {
              severity: 'medium',
              category: 'documentation',
              title: 'Update deployment README',
              resolved_at: '2026-12-18T00:00:00Z',
            },
          ],
          openFindings: [{ severity: 'high' }],
          resolvedFindings: [{ severity: 'critical', resolved_at: '2026-12-15T00:00:00Z' }],
          mergedPrCount: 4,
          closedIssueCount: 3,
          releases: [{ tag_name: 'v2.1.0', published_at: '2026-12-20T00:00:00Z' }],
        },
      ],
    })

    const repo = snapshot.repositories[0]
    expect(repo.scoreChangeLabel).toBe('Up 14 points')

    // Confirmed fixes come from completed scan only
    expect(repo.confirmedFixes.map((f) => f.kind)).toEqual(['security_scan'])

    // Merged PRs, closed issues, and releases are "Work completed", not fixes
    expect(repo.workCompleted.map((w) => w.kind)).toEqual([
      'pull_request',
      'issue',
      'release',
    ])

    // Maintainer-marked done tasks are separate and security paths redacted
    expect(repo.markedDoneTasks).toEqual([
      { category: 'security', title: 'Marked security task done' },
      { category: 'documentation', title: 'Update deployment README' },
    ])

    // Snapshot JSON never leaks file paths from security tasks/findings
    const serialized = JSON.stringify(snapshot)
    expect(serialized).not.toContain('src/lib/shipping.ts')
  })

  it('cuts revoked repositories out of frozen snapshots and recomputes summary', () => {
    const snapshot = buildMonthlyClientReportSnapshot({
      clientName: 'Harbor Studio',
      periodMonth: '2026-12',
      maintainerNote: 'Monthly update.',
      generatedAt: '2026-12-30T12:00:00Z',
      repositories: [
        {
          id: 'repo-active',
          full_name: 'harbor/web',
          scores: [{ overall: 90, security: 100, calculated_at: '2026-12-28T00:00:00Z' }],
          openTasks: [],
          doneTasksInPeriod: [],
          openFindings: [],
          resolvedFindings: [],
          mergedPrCount: 2,
          closedIssueCount: 0,
          releases: [],
        },
        {
          id: 'repo-revoked',
          full_name: 'harbor/secret-api',
          scores: [{ overall: 40, security: 50, calculated_at: '2026-12-28T00:00:00Z' }],
          openTasks: [{ severity: 'high', category: 'issues', title: 'Open bug' }],
          doneTasksInPeriod: [],
          openFindings: [{ severity: 'critical' }],
          resolvedFindings: [],
          mergedPrCount: 0,
          closedIssueCount: 0,
          releases: [],
        },
      ],
    })

    expect(snapshot.summary.repositoryCount).toBe(2)
    expect(snapshot.summary.averageScore).toBe(65)

    const filtered = filterSnapshotForActiveRepos(
      snapshot,
      new Set(['repo-active'])
    )

    expect(filtered.repositories).toHaveLength(1)
    expect(filtered.repositories[0].repositoryId).toBe('repo-active')
    expect(filtered.summary.repositoryCount).toBe(1)
    expect(filtered.summary.averageScore).toBe(90)
    expect(filtered.summary.openItemCount).toBe(0)
    expect(JSON.stringify(filtered)).not.toContain('harbor/secret-api')
  })
})
