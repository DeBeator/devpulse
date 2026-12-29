import { differenceInDays, parseISO } from 'date-fns'

export const SCORE_WEIGHTS = {
  activity: 0.20,
  pull_requests: 0.20,
  issues: 0.15,
  security: 0.20,
  releases: 0.10,
  contributors: 0.10,
  documentation: 0.05,
} as const

export interface CommitData {
  committed_at: string
  additions: number
  deletions: number
}

export interface PullRequestData {
  state: 'open' | 'closed'
  merged: boolean
  opened_at: string
  merged_at: string | null
  closed_at: string | null
  review_comments: number
}

export interface IssueData {
  state: 'open' | 'closed'
  opened_at: string
  closed_at: string | null
}

export interface ReleaseData {
  published_at: string | null
  prerelease: boolean
}

export interface ContributorData {
  contributions: number
}

export interface SecurityFindingInput {
  severity: 'critical' | 'high' | 'medium' | 'low' | string
}

export interface ScoreFactor {
  label: string
  impact: 'positive' | 'negative' | 'neutral'
  detail: string
  category?: keyof typeof SCORE_WEIGHTS
}

export interface CategoryScore {
  score: number
  factors: ScoreFactor[]
}

export interface HealthScoreResult {
  overall: number
  activity: number
  pull_requests: number
  issues: number
  security: number | null
  security_scanned: boolean
  releases: number
  contributors: number
  documentation: number
  factors: ScoreFactor[]
}

// =====================
// ACTIVITY SCORE (20%)
// =====================
export function scoreActivity(commits: CommitData[], now = new Date()): CategoryScore {
  const factors: ScoreFactor[] = []

  if (commits.length === 0) {
    return {
      score: 0,
      factors: [
        {
          label: 'No commits',
          impact: 'negative',
          detail: 'No commits found in the last 90 days.',
          category: 'activity',
        },
      ],
    }
  }

  const last30 = commits.filter(
    (c) => differenceInDays(now, parseISO(c.committed_at)) <= 30
  )
  const last7 = commits.filter(
    (c) => differenceInDays(now, parseISO(c.committed_at)) <= 7
  )

  const sorted = [...commits].sort(
    (a, b) => parseISO(b.committed_at).getTime() - parseISO(a.committed_at).getTime()
  )
  const daysSinceLastCommit = Math.max(
    0,
    differenceInDays(now, parseISO(sorted[0].committed_at))
  )

  let score = 100

  if (last30.length >= 20) {
    factors.push({
      label: 'High commit frequency',
      impact: 'positive',
      detail: `${last30.length} commits in the last 30 days.`,
      category: 'activity',
    })
  } else if (last30.length >= 10) {
    factors.push({
      label: 'Moderate commit frequency',
      impact: 'neutral',
      detail: `${last30.length} commits in the last 30 days.`,
      category: 'activity',
    })
    score -= 10
  } else if (last30.length >= 1) {
    factors.push({
      label: 'Low commit frequency',
      impact: 'negative',
      detail: `Only ${last30.length} commit${last30.length === 1 ? '' : 's'} in the last 30 days.`,
      category: 'activity',
    })
    score -= 30
  } else {
    factors.push({
      label: 'No recent commits',
      impact: 'negative',
      detail: 'No commits in the last 30 days.',
      category: 'activity',
    })
    score -= 50
  }

  if (daysSinceLastCommit <= 3) {
    factors.push({
      label: 'Recently active',
      impact: 'positive',
      detail: `Last commit was ${daysSinceLastCommit} day${daysSinceLastCommit === 1 ? '' : 's'} ago.`,
      category: 'activity',
    })
  } else if (daysSinceLastCommit <= 14) {
    factors.push({
      label: 'Moderately active',
      impact: 'neutral',
      detail: `Last commit was ${daysSinceLastCommit} days ago.`,
      category: 'activity',
    })
  } else if (daysSinceLastCommit <= 30) {
    score -= 15
    factors.push({
      label: 'Low recent activity',
      impact: 'negative',
      detail: `Last commit was ${daysSinceLastCommit} days ago.`,
      category: 'activity',
    })
  } else {
    score -= 30
    factors.push({
      label: 'Inactive repository',
      impact: 'negative',
      detail: `Last commit was ${daysSinceLastCommit} days ago.`,
      category: 'activity',
    })
  }

  if (last7.length >= 3) {
    factors.push({
      label: 'Active this week',
      impact: 'positive',
      detail: `${last7.length} commits in the last 7 days.`,
      category: 'activity',
    })
  }

  return { score: Math.max(0, Math.min(100, score)), factors }
}

// =====================
// PULL REQUEST SCORE (20%)
// =====================
export function scorePullRequests(prs: PullRequestData[], now = new Date()): CategoryScore {
  const factors: ScoreFactor[] = []

  if (prs.length === 0) {
    return {
      score: 50,
      factors: [
        {
          label: 'No pull requests',
          impact: 'neutral',
          detail: 'No pull requests found.',
          category: 'pull_requests',
        },
      ],
    }
  }

  let score = 100
  const openPRs = prs.filter((pr) => pr.state === 'open')
  const mergedPRs = prs.filter((pr) => pr.merged)

  const stalePRs = openPRs.filter(
    (pr) => differenceInDays(now, parseISO(pr.opened_at)) > 14
  )

  if (stalePRs.length === 0 && openPRs.length > 0) {
    factors.push({
      label: 'No stale PRs',
      impact: 'positive',
      detail: 'All open PRs are recent.',
      category: 'pull_requests',
    })
  } else if (stalePRs.length > 0) {
    const penalty = Math.min(40, stalePRs.length * 10)
    score -= penalty
    factors.push({
      label: `${stalePRs.length} stale PR${stalePRs.length > 1 ? 's' : ''}`,
      impact: 'negative',
      detail: `${stalePRs.length} PR${stalePRs.length > 1 ? 's have' : ' has'} been open for more than 14 days.`,
      category: 'pull_requests',
    })
  }

  if (mergedPRs.length > 0) {
    const mergeRate = mergedPRs.length / prs.length
    if (mergeRate >= 0.7) {
      factors.push({
        label: 'Healthy merge rate',
        impact: 'positive',
        detail: `${Math.round(mergeRate * 100)}% of PRs have been merged.`,
        category: 'pull_requests',
      })
    } else if (mergeRate >= 0.4) {
      factors.push({
        label: 'Moderate merge rate',
        impact: 'neutral',
        detail: `${Math.round(mergeRate * 100)}% of PRs have been merged.`,
        category: 'pull_requests',
      })
      score -= 10
    } else {
      factors.push({
        label: 'Low merge rate',
        impact: 'negative',
        detail: `Only ${Math.round(mergeRate * 100)}% of PRs have been merged.`,
        category: 'pull_requests',
      })
      score -= 20
    }
  }

  const mergedWithTime = mergedPRs.filter((pr) => pr.merged_at)
  if (mergedWithTime.length > 0) {
    const avgMergeHours =
      mergedWithTime.reduce((sum, pr) => {
        const hours =
          (parseISO(pr.merged_at!).getTime() - parseISO(pr.opened_at).getTime()) /
          (1000 * 60 * 60)
        return sum + Math.max(0, hours)
      }, 0) / mergedWithTime.length

    if (avgMergeHours <= 24) {
      factors.push({
        label: 'Fast merge time',
        impact: 'positive',
        detail: `Average merge time is ${Math.round(avgMergeHours)} hours.`,
        category: 'pull_requests',
      })
    } else if (avgMergeHours <= 72) {
      factors.push({
        label: 'Moderate merge time',
        impact: 'neutral',
        detail: `Average merge time is ${Math.round(avgMergeHours)} hours.`,
        category: 'pull_requests',
      })
    } else {
      score -= 15
      factors.push({
        label: 'Slow merge time',
        impact: 'negative',
        detail: `Average merge time is ${Math.round(avgMergeHours / 24)} days.`,
        category: 'pull_requests',
      })
    }
  }

  return { score: Math.max(0, Math.min(100, score)), factors }
}

// =====================
// ISSUE SCORE (15%)
// =====================
export function scoreIssues(issues: IssueData[], now = new Date()): CategoryScore {
  const factors: ScoreFactor[] = []

  if (issues.length === 0) {
    return {
      score: 70,
      factors: [
        {
          label: 'No issues',
          impact: 'neutral',
          detail: 'No issues found.',
          category: 'issues',
        },
      ],
    }
  }

  let score = 100
  const openIssues = issues.filter((i) => i.state === 'open')
  const closedIssues = issues.filter((i) => i.state === 'closed')

  const resolutionRate = closedIssues.length / issues.length
  if (resolutionRate >= 0.7) {
    factors.push({
      label: 'Good issue resolution',
      impact: 'positive',
      detail: `${Math.round(resolutionRate * 100)}% of issues resolved.`,
      category: 'issues',
    })
  } else if (resolutionRate >= 0.4) {
    score -= 10
    factors.push({
      label: 'Moderate issue resolution',
      impact: 'neutral',
      detail: `${Math.round(resolutionRate * 100)}% of issues resolved.`,
      category: 'issues',
    })
  } else {
    score -= 25
    factors.push({
      label: 'Low issue resolution rate',
      impact: 'negative',
      detail: `Only ${Math.round(resolutionRate * 100)}% of issues resolved.`,
      category: 'issues',
    })
  }

  const staleIssues = openIssues.filter(
    (i) => differenceInDays(now, parseISO(i.opened_at)) > 30
  )

  if (staleIssues.length > 0) {
    const penalty = Math.min(30, staleIssues.length * 5)
    score -= penalty
    factors.push({
      label: `${staleIssues.length} stale issue${staleIssues.length > 1 ? 's' : ''}`,
      impact: 'negative',
      detail: `${staleIssues.length} issue${staleIssues.length > 1 ? 's have' : ' has'} been open for more than 30 days.`,
      category: 'issues',
    })
  } else if (openIssues.length > 0) {
    factors.push({
      label: 'No stale issues',
      impact: 'positive',
      detail: 'All open issues are recent.',
      category: 'issues',
    })
  }

  return { score: Math.max(0, Math.min(100, score)), factors }
}

// =====================
// RELEASE SCORE (10%)
// =====================
export function scoreReleases(releases: ReleaseData[], now = new Date()): CategoryScore {
  const factors: ScoreFactor[] = []

  const publishedReleases = releases.filter(
    (r) => r.published_at && !r.prerelease
  )

  if (publishedReleases.length === 0) {
    return {
      score: 40,
      factors: [
        {
          label: 'No releases',
          impact: 'negative',
          detail: 'No published releases found.',
          category: 'releases',
        },
      ],
    }
  }

  let score = 100

  const sorted = [...publishedReleases].sort(
    (a, b) =>
      parseISO(b.published_at!).getTime() - parseISO(a.published_at!).getTime()
  )

  const daysSinceLastRelease = Math.max(
    0,
    differenceInDays(now, parseISO(sorted[0].published_at!))
  )

  if (daysSinceLastRelease <= 30) {
    factors.push({
      label: 'Recent release',
      impact: 'positive',
      detail: `Last release was ${daysSinceLastRelease} days ago.`,
      category: 'releases',
    })
  } else if (daysSinceLastRelease <= 90) {
    score -= 20
    factors.push({
      label: 'Release overdue',
      impact: 'neutral',
      detail: `Last release was ${daysSinceLastRelease} days ago.`,
      category: 'releases',
    })
  } else {
    score -= 40
    factors.push({
      label: 'No recent release',
      impact: 'negative',
      detail: `Last release was ${daysSinceLastRelease} days ago.`,
      category: 'releases',
    })
  }

  if (publishedReleases.length >= 3) {
    factors.push({
      label: 'Consistent releases',
      impact: 'positive',
      detail: `${publishedReleases.length} releases published.`,
      category: 'releases',
    })
  }

  return { score: Math.max(0, Math.min(100, score)), factors }
}

// =====================
// CONTRIBUTOR SCORE (10%)
// =====================
export function scoreContributors(contributors: ContributorData[]): CategoryScore {
  const factors: ScoreFactor[] = []

  if (contributors.length === 0) {
    return {
      score: 30,
      factors: [
        {
          label: 'No contributors',
          impact: 'negative',
          detail: 'No contributors found.',
          category: 'contributors',
        },
      ],
    }
  }

  let score = 100

  if (contributors.length >= 5) {
    factors.push({
      label: 'Healthy contributor count',
      impact: 'positive',
      detail: `${contributors.length} contributors.`,
      category: 'contributors',
    })
  } else if (contributors.length >= 2) {
    score -= 10
    factors.push({
      label: 'Small contributor base',
      impact: 'neutral',
      detail: `${contributors.length} contributors.`,
      category: 'contributors',
    })
  } else {
    score -= 30
    factors.push({
      label: 'Single contributor',
      impact: 'negative',
      detail: 'Only 1 contributor. Bus factor risk.',
      category: 'contributors',
    })
  }

  const total = contributors.reduce((sum, c) => sum + c.contributions, 0)
  const topContributor = Math.max(...contributors.map((c) => c.contributions))
  const topShare = total > 0 ? topContributor / total : 0

  if (topShare > 0.9 && contributors.length > 1) {
    score -= 15
    factors.push({
      label: 'Uneven contributions',
      impact: 'negative',
      detail: `Top contributor accounts for ${Math.round(topShare * 100)}% of commits.`,
      category: 'contributors',
    })
  }

  return { score: Math.max(0, Math.min(100, score)), factors }
}

// =====================
// SECURITY SCORE (20%)
// =====================
export function scoreSecurity(findings: SecurityFindingInput[]): CategoryScore {
  const criticalCount = findings.filter((f) => f.severity === 'critical').length
  const highCount = findings.filter((f) => f.severity === 'high').length
  const mediumCount = findings.filter((f) => f.severity === 'medium').length
  const lowCount = findings.filter((f) => f.severity === 'low').length

  let score = 100
  score -= criticalCount * 25
  score -= highCount * 15
  score -= mediumCount * 5
  score -= lowCount * 2
  score = Math.max(0, Math.min(100, score))

  const factors: ScoreFactor[] = []
  if (findings.length === 0) {
    factors.push({
      label: 'No exposed secrets detected',
      impact: 'positive',
      detail: 'Latest completed security scan found no open findings.',
      category: 'security',
    })
  } else {
    const parts: string[] = []
    if (criticalCount > 0) parts.push(`${criticalCount} critical`)
    if (highCount > 0) parts.push(`${highCount} high`)
    if (mediumCount > 0) parts.push(`${mediumCount} medium`)
    if (lowCount > 0) parts.push(`${lowCount} low`)
    factors.push({
      label: `${findings.length} open security finding${findings.length === 1 ? '' : 's'}`,
      impact: 'negative',
      detail: `Detected ${parts.join(', ')} severity finding${findings.length === 1 ? '' : 's'}.`,
      category: 'security',
    })
  }

  return { score, factors }
}

// =====================
// DOCUMENTATION SCORE (5%)
// =====================
export function scoreDocumentation(hasReadme: boolean): CategoryScore {
  if (hasReadme) {
    return {
      score: 80,
      factors: [
        {
          label: 'README present',
          impact: 'positive',
          detail: 'Repository has a README file.',
          category: 'documentation',
        },
      ],
    }
  }
  return {
    score: 20,
    factors: [
      {
        label: 'No README',
        impact: 'negative',
        detail: 'Repository is missing a README file.',
        category: 'documentation',
      },
    ],
  }
}

// =====================
// OVERALL SCORE
// =====================
export function calculateHealthScore(params: {
  commits: CommitData[]
  pullRequests: PullRequestData[]
  issues: IssueData[]
  releases: ReleaseData[]
  contributors: ContributorData[]
  hasReadme: boolean
  /**
   * Pass the open findings from the latest completed scan, or `null`/`undefined`
   * if no completed security scan exists yet. When unscanned, Security is omitted
   * and the remaining categories are reweighted proportionally to sum to 100%.
   */
  securityFindings?: SecurityFindingInput[] | null
  now?: Date
}): HealthScoreResult {
  const now = params.now ?? new Date()
  const activityResult = scoreActivity(params.commits, now)
  const prResult = scorePullRequests(params.pullRequests, now)
  const issueResult = scoreIssues(params.issues, now)
  const releaseResult = scoreReleases(params.releases, now)
  const contributorResult = scoreContributors(params.contributors)
  const docResult = scoreDocumentation(params.hasReadme)

  const hasScan = params.securityFindings !== null && params.securityFindings !== undefined
  const securityResult = hasScan ? scoreSecurity(params.securityFindings!) : null

  const securityFactors: ScoreFactor[] = securityResult
    ? securityResult.factors
    : [
        {
          label: 'Not scanned',
          impact: 'neutral',
          detail:
            'No completed security scan yet. Other categories are reweighted until a scan completes.',
          category: 'security',
        },
      ]

  const baseWeightedSum =
    activityResult.score * SCORE_WEIGHTS.activity +
    prResult.score * SCORE_WEIGHTS.pull_requests +
    issueResult.score * SCORE_WEIGHTS.issues +
    releaseResult.score * SCORE_WEIGHTS.releases +
    contributorResult.score * SCORE_WEIGHTS.contributors +
    docResult.score * SCORE_WEIGHTS.documentation

  const overall = securityResult
    ? Math.round(baseWeightedSum + securityResult.score * SCORE_WEIGHTS.security)
    : Math.round(baseWeightedSum / (1 - SCORE_WEIGHTS.security))

  const allFactors: ScoreFactor[] = [
    ...activityResult.factors,
    ...prResult.factors,
    ...issueResult.factors,
    ...securityFactors,
    ...releaseResult.factors,
    ...contributorResult.factors,
    ...docResult.factors,
  ]

  return {
    overall: Math.max(0, Math.min(100, overall)),
    activity: activityResult.score,
    pull_requests: prResult.score,
    issues: issueResult.score,
    security: securityResult ? securityResult.score : null,
    security_scanned: hasScan,
    releases: releaseResult.score,
    contributors: contributorResult.score,
    documentation: docResult.score,
    factors: allFactors,
  }
}
