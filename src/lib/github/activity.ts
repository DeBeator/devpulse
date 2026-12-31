export type ContributionLevel =
  | 'NONE'
  | 'FIRST_QUARTILE'
  | 'SECOND_QUARTILE'
  | 'THIRD_QUARTILE'
  | 'FOURTH_QUARTILE'

export interface ContributionDay {
  date: string
  count: number
  level: ContributionLevel
}

export interface ContributionWeek {
  days: ContributionDay[]
}

export interface GitHubActivitySummary {
  login: string | null
  from: string
  to: string
  totalContributions: number
  commits: number
  pullRequests: number
  reviews: number
  issues: number
  restrictedContributions: number
  weeks: ContributionWeek[]
}

export type FetchActivityResult =
  | { ok: true; activity: GitHubActivitySummary }
  | { ok: false; expired: boolean; status: number; message: string }

const ACTIVITY_CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes
const activityCache = new Map<
  string,
  { expiresAt: number; activity: GitHubActivitySummary }
>()

export function clearActivityCache(): void {
  activityCache.clear()
}

export function getCachedUserActivity(
  userId: string,
  nowMs: number = Date.now()
): GitHubActivitySummary | null {
  const entry = activityCache.get(userId)
  if (!entry) return null
  if (entry.expiresAt <= nowMs) {
    activityCache.delete(userId)
    return null
  }
  return entry.activity
}

export function setCachedUserActivity(
  userId: string,
  activity: GitHubActivitySummary,
  nowMs: number = Date.now()
): void {
  // Bound cache size in long-lived processes
  if (activityCache.size > 500) {
    const oldestKey = activityCache.keys().next().value
    if (oldestKey) activityCache.delete(oldestKey)
  }
  activityCache.set(userId, {
    expiresAt: nowMs + ACTIVITY_CACHE_TTL_MS,
    activity,
  })
}

const CONTRIBUTIONS_QUERY = `
  query ViewerContributions($from: DateTime!, $to: DateTime!) {
    viewer {
      login
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        totalPullRequestContributions
        totalPullRequestReviewContributions
        totalIssueContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
    }
  }
`

interface GraphQLContributionsResponse {
  data?: {
    viewer?: {
      login?: string
      contributionsCollection?: {
        totalCommitContributions?: number
        totalPullRequestContributions?: number
        totalPullRequestReviewContributions?: number
        totalIssueContributions?: number
        restrictedContributionsCount?: number
        contributionCalendar?: {
          totalContributions?: number
          weeks?: Array<{
            contributionDays?: Array<{
              date: string
              contributionCount: number
              contributionLevel: ContributionLevel
            }>
          }>
        }
      }
    }
  }
  errors?: Array<{ message?: string; type?: string }>
}

/**
 * Fetches the signed-in user's last 12 months of GitHub contribution activity
 * via GraphQL `contributionsCollection` using their user-to-server token.
 * Private to the owner; never persisted to the database or exposed in reports.
 */
export async function fetchGitHubUserActivity(
  userToken: string,
  options?: { now?: Date; fetchImpl?: typeof fetch }
): Promise<FetchActivityResult> {
  if (!userToken || !userToken.trim()) {
    return {
      ok: false,
      expired: true,
      status: 401,
      message: 'Your GitHub session expired. Sign in again.',
    }
  }

  const now = options?.now ?? new Date()
  const fromDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
  const from = fromDate.toISOString()
  const to = now.toISOString()
  const fetchImpl = options?.fetchImpl ?? fetch

  try {
    const res = await fetchImpl('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userToken.trim()}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'DevPulse/1.0',
      },
      body: JSON.stringify({
        query: CONTRIBUTIONS_QUERY,
        variables: { from, to },
      }),
      cache: 'no-store',
    })

    if (res.status === 401) {
      return {
        ok: false,
        expired: true,
        status: 401,
        message: 'Your GitHub session expired. Sign in again.',
      }
    }

    if (!res.ok) {
      return {
        ok: false,
        expired: false,
        status: res.status,
        message: 'Could not load GitHub contribution activity right now.',
      }
    }

    const payload = (await res.json()) as GraphQLContributionsResponse
    if (Array.isArray(payload.errors) && payload.errors.length > 0) {
      const authErr = payload.errors.some((e) =>
        /unauthorized|bad credentials|requires authentication/i.test(
          `${e.type ?? ''} ${e.message ?? ''}`
        )
      )
      return {
        ok: false,
        expired: authErr,
        status: authErr ? 401 : 502,
        message: authErr
          ? 'Your GitHub session expired. Sign in again.'
          : 'GitHub could not return contribution activity right now.',
      }
    }

    const viewer = payload.data?.viewer
    const col = viewer?.contributionsCollection
    const cal = col?.contributionCalendar

    if (!viewer || !col || !cal) {
      return {
        ok: false,
        expired: false,
        status: 502,
        message: 'Unexpected response from GitHub contribution API.',
      }
    }

    const weeks: ContributionWeek[] = (cal.weeks ?? []).map((w) => ({
      days: (w.contributionDays ?? []).map((d) => ({
        date: d.date,
        count: Number(d.contributionCount) || 0,
        level: d.contributionLevel ?? 'NONE',
      })),
    }))

    return {
      ok: true,
      activity: {
        login: viewer.login ?? null,
        from,
        to,
        totalContributions: Number(cal.totalContributions) || 0,
        commits: Number(col.totalCommitContributions) || 0,
        pullRequests: Number(col.totalPullRequestContributions) || 0,
        reviews: Number(col.totalPullRequestReviewContributions) || 0,
        issues: Number(col.totalIssueContributions) || 0,
        restrictedContributions: Number(col.restrictedContributionsCount) || 0,
        weeks,
      },
    }
  } catch {
    return {
      ok: false,
      expired: false,
      status: 502,
      message: 'Network error while loading GitHub contribution activity.',
    }
  }
}
