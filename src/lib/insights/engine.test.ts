import { describe, it, expect } from 'vitest'
import { generateInsights } from './engine'

function daysAgo(days: number): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString()
}

describe('insights engine', () => {
  it('flags critical inactivity when there are no commits in 90 days', () => {
    const insights = generateInsights({
      commits: [],
      pullRequests: [],
      issues: [],
      releases: [],
      contributors: [],
    })

    expect(
      insights.some(
        (i) => i.severity === 'critical' && i.title.includes('No commits in the last 90 days')
      )
    ).toBe(true)
  })

  it('treats PRs with approvals/reviews (review_comments > 0) as reviewed', () => {
    const insights = generateInsights({
      commits: [{ committed_at: daysAgo(1), additions: 10, deletions: 2 }],
      pullRequests: [
        {
          state: 'open',
          merged: false,
          opened_at: daysAgo(2),
          merged_at: null,
          closed_at: null,
          review_comments: 1, // e.g., an approval with 0 inline comments
        },
      ],
      issues: [],
      releases: [],
      contributors: [{ contributions: 10, github_login: 'alice' }],
    })

    expect(insights.some((i) => i.title.includes('without reviews'))).toBe(false)
  })

  it('flags open PRs with zero reviews and stale PRs', () => {
    const insights = generateInsights({
      commits: [{ committed_at: daysAgo(1), additions: 10, deletions: 2 }],
      pullRequests: [
        {
          state: 'open',
          merged: false,
          opened_at: daysAgo(20),
          merged_at: null,
          closed_at: null,
          review_comments: 0,
        },
        {
          state: 'open',
          merged: false,
          opened_at: daysAgo(25),
          merged_at: null,
          closed_at: null,
          review_comments: 0,
        },
        {
          state: 'open',
          merged: false,
          opened_at: daysAgo(30),
          merged_at: null,
          closed_at: null,
          review_comments: 0,
        },
      ],
      issues: [],
      releases: [],
      contributors: [
        { contributions: 50, github_login: 'alice' },
        { contributions: 50, github_login: 'bob' },
      ],
    })

    expect(insights.some((i) => i.severity === 'warning' && i.title.includes('3 stale pull requests'))).toBe(true)
    expect(insights.some((i) => i.title.includes('3 open PRs without reviews'))).toBe(true)
  })
})
