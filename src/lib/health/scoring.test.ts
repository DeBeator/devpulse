import { describe, it, expect } from 'vitest'
import {
  SCORE_WEIGHTS,
  calculateHealthScore,
  scoreSecurity,
  scoreContributors,
  scoreDocumentation,
} from './scoring'

const NOW = new Date('2026-12-29T12:00:00Z')

function daysAgo(days: number): string {
  const d = new Date(NOW)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString()
}

describe('health scoring', () => {
  it('weights sum to 1.0', () => {
    const total = Object.values(SCORE_WEIGHTS).reduce((a, b) => a + b, 0)
    expect(total).toBeCloseTo(1.0, 5)
  })

  it('reweights other categories when no security scan exists instead of inventing 50', () => {
    const commits = Array.from({ length: 25 }, (_, i) => ({
      committed_at: daysAgo(i % 10),
      additions: 10,
      deletions: 2,
    }))
    const pullRequests = [
      {
        state: 'closed' as const,
        merged: true,
        opened_at: daysAgo(5),
        merged_at: daysAgo(4),
        closed_at: daysAgo(4),
        review_comments: 2,
      },
    ]
    const issues = [
      { state: 'closed' as const, opened_at: daysAgo(10), closed_at: daysAgo(8) },
    ]
    const releases = [{ published_at: daysAgo(5), prerelease: false }]
    const contributors = Array.from({ length: 5 }, () => ({ contributions: 10 }))

    const unscanned = calculateHealthScore({
      commits,
      pullRequests,
      issues,
      releases,
      contributors,
      hasReadme: true,
      securityFindings: null,
      now: NOW,
    })

    expect(unscanned.security).toBeNull()
    expect(unscanned.security_scanned).toBe(false)
    expect(unscanned.factors.some((f) => f.label === 'Not scanned')).toBe(true)

    // With all 6 non-security categories at 100 (except docs at 80):
    // weighted = 100*(0.2+0.2+0.15+0.1+0.1) + 80*0.05 = 75 + 4 = 79
    // reweighted = round(79 / 0.8) = 99
    expect(unscanned.overall).toBe(99)
  })

  it('uses real security findings when a completed scan exists', () => {
    const clean = scoreSecurity([])
    expect(clean.score).toBe(100)

    const withFindings = scoreSecurity([
      { severity: 'critical' },
      { severity: 'high' },
      { severity: 'medium' },
      { severity: 'low' },
    ])
    // 100 - 25 - 15 - 5 - 2 = 53
    expect(withFindings.score).toBe(53)
  })

  it('penalizes missing README', () => {
    expect(scoreDocumentation(true).score).toBe(80)
    expect(scoreDocumentation(false).score).toBe(20)
  })

  it('handles zero-contribution contributors without NaN', () => {
    const res = scoreContributors([{ contributions: 0 }, { contributions: 0 }])
    expect(Number.isNaN(res.score)).toBe(false)
    expect(res.score).toBe(90)
  })
})
