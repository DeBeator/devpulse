import { Octokit } from '@octokit/rest'

export interface SyncCommit {
  sha: string
  message: string
  author_name: string | null
  author_email: string | null
  author_github_login: string | null
  additions: number
  deletions: number
  committed_at: string
}

export interface SyncPullRequest {
  github_id: number
  number: number
  title: string
  state: 'open' | 'closed'
  merged: boolean
  draft: boolean
  author_github_login: string | null
  additions: number
  deletions: number
  changed_files: number
  review_comments: number
  opened_at: string
  merged_at: string | null
  closed_at: string | null
}

export interface SyncIssue {
  github_id: number
  number: number
  title: string
  state: 'open' | 'closed'
  author_github_login: string | null
  labels: string[]
  opened_at: string
  closed_at: string | null
}

export interface SyncRelease {
  github_id: number
  tag_name: string
  name: string | null
  prerelease: boolean
  draft: boolean
  published_at: string | null
}

export interface SyncContributor {
  github_login: string
  github_id: number | null
  avatar_url: string | null
  contributions: number
}

const DEFAULT_MAX_PAGES = 5
const GRAPHQL_PR_PAGE_SIZE = 40
const REST_PR_HYDRATE_LIMIT = 20
const REST_PR_HYDRATE_CONCURRENCY = 5

function logSyncFallback(
  entity: 'commits' | 'pull_requests',
  owner: string,
  repo: string,
  durationMs: number,
  err: unknown
) {
  const e = err as { status?: number; name?: string } | null
  console.info(
    JSON.stringify({
      event: 'github_sync_graphql_fallback_rest',
      entity,
      repository: `${owner}/${repo}`,
      durationMs,
      status: typeof e?.status === 'number' ? e.status : null,
      errorType: typeof e?.name === 'string' ? e.name : 'unknown',
    })
  )
}

export async function checkHasReadme(
  octokit: Octokit,
  owner: string,
  repo: string
): Promise<boolean> {
  try {
    await octokit.repos.getReadme({ owner, repo })
    return true
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status
    if (status === 404) return false
    throw err
  }
}

interface GraphQLCommitNode {
  oid: string
  messageHeadline: string
  committedDate: string
  additions: number
  deletions: number
  author?: {
    name?: string | null
    email?: string | null
    user?: { login?: string | null } | null
  } | null
}

interface GraphQLCommitsResponse {
  repository: {
    defaultBranchRef?: {
      target?: {
        history?: {
          pageInfo: { hasNextPage: boolean; endCursor: string | null }
          nodes: GraphQLCommitNode[]
        }
      } | null
    } | null
  } | null
}

/**
 * Sync commits using GitHub GraphQL API to retrieve additions/deletions in bulk
 * (1 request per 100 commits instead of 1 request per commit), with a REST fallback.
 */
export async function syncCommits(
  octokit: Octokit,
  owner: string,
  repo: string,
  since?: string,
  maxPages = DEFAULT_MAX_PAGES
): Promise<SyncCommit[]> {
  const gqlStartedAt = Date.now()
  try {
    const commits: SyncCommit[] = []
    let cursor: string | null = null
    let pages = 0

    while (pages < maxPages) {
      const response: GraphQLCommitsResponse = await octokit.graphql(
        `
        query ($owner: String!, $repo: String!, $since: GitTimestamp, $cursor: String) {
          repository(owner: $owner, name: $repo) {
            defaultBranchRef {
              target {
                ... on Commit {
                  history(first: 100, since: $since, after: $cursor) {
                    pageInfo {
                      hasNextPage
                      endCursor
                    }
                    nodes {
                      oid
                      messageHeadline
                      committedDate
                      additions
                      deletions
                      author {
                        name
                        email
                        user {
                          login
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
        `,
        {
          owner,
          repo,
          since: since ?? null,
          cursor,
        }
      )

      const history = response.repository?.defaultBranchRef?.target?.history
      if (!history || history.nodes.length === 0) break

      for (const node of history.nodes) {
        commits.push({
          sha: node.oid,
          message: node.messageHeadline ?? '',
          author_name: node.author?.name ?? null,
          author_email: node.author?.email ?? null,
          author_github_login: node.author?.user?.login ?? null,
          additions: node.additions ?? 0,
          deletions: node.deletions ?? 0,
          committed_at: node.committedDate,
        })
      }

      if (!history.pageInfo.hasNextPage || !history.pageInfo.endCursor) break
      cursor = history.pageInfo.endCursor
      pages++
    }

    return commits
  } catch (err) {
    logSyncFallback('commits', owner, repo, Date.now() - gqlStartedAt, err)
    // Fallback to REST listCommits (no N+1 getCommit per commit)
    const commits: SyncCommit[] = []
    let page = 1

    while (page <= maxPages) {
      const { data } = await octokit.repos.listCommits({
        owner,
        repo,
        per_page: 100,
        page,
        since,
      })

      if (data.length === 0) break

      for (const commit of data) {
        commits.push({
          sha: commit.sha,
          message: commit.commit.message.split('\n')[0],
          author_name: commit.commit.author?.name ?? null,
          author_email: commit.commit.author?.email ?? null,
          author_github_login: commit.author?.login ?? null,
          additions: 0,
          deletions: 0,
          committed_at: commit.commit.author?.date ?? new Date().toISOString(),
        })
      }

      if (data.length < 100) break
      page++
    }

    return commits
  }
}

interface GraphQLPRNode {
  databaseId: number | null
  number: number
  title: string
  state: 'OPEN' | 'CLOSED' | 'MERGED'
  isDraft: boolean
  additions: number
  deletions: number
  changedFiles: number
  createdAt: string
  mergedAt: string | null
  closedAt: string | null
  author?: { login?: string | null } | null
  reviews?: {
    totalCount: number
    nodes?: Array<{ state: string }>
  } | null
  reviewThreads?: {
    totalCount: number
  } | null
}

interface GraphQLPRsResponse {
  repository: {
    pullRequests?: {
      pageInfo: { hasNextPage: boolean; endCursor: string | null }
      nodes: GraphQLPRNode[]
    } | null
  } | null
}

/**
 * Sync pull requests with real additions, deletions, changed_files, and review counts.
 * Counts formal reviews (including approvals with zero comments) as reviewed.
 */
export async function syncPullRequests(
  octokit: Octokit,
  owner: string,
  repo: string,
  maxPages = DEFAULT_MAX_PAGES,
  pageSize = GRAPHQL_PR_PAGE_SIZE
): Promise<SyncPullRequest[]> {
  const gqlStartedAt = Date.now()
  const safePageSize = Math.min(100, Math.max(10, pageSize))
  try {
    const prs: SyncPullRequest[] = []
    let cursor: string | null = null
    let pages = 0

    while (pages < maxPages) {
      const response: GraphQLPRsResponse = await octokit.graphql(
        `
        query ($owner: String!, $repo: String!, $cursor: String, $first: Int!) {
          repository(owner: $owner, name: $repo) {
            pullRequests(
              first: $first
              after: $cursor
              orderBy: { field: UPDATED_AT, direction: DESC }
            ) {
              pageInfo {
                hasNextPage
                endCursor
              }
              nodes {
                databaseId
                number
                title
                state
                isDraft
                additions
                deletions
                changedFiles
                createdAt
                mergedAt
                closedAt
                author {
                  login
                }
                reviews(first: 20) {
                  totalCount
                  nodes {
                    state
                  }
                }
                reviewThreads {
                  totalCount
                }
              }
            }
          }
        }
        `,
        { owner, repo, cursor, first: safePageSize }
      )

      const prConn = response.repository?.pullRequests
      if (!prConn || prConn.nodes.length === 0) break

      for (const node of prConn.nodes) {
        if (!node.databaseId) continue
        const formalReviews = (node.reviews?.nodes ?? []).filter(
          (r) =>
            r.state === 'APPROVED' ||
            r.state === 'CHANGES_REQUESTED' ||
            r.state === 'COMMENTED'
        ).length
        const threadCount = node.reviewThreads?.totalCount ?? 0
        // Count approvals with no comments as reviewed (>= 1)
        const reviewActivityCount = Math.max(
          formalReviews,
          node.reviews?.totalCount ?? 0,
          threadCount
        )

        prs.push({
          github_id: node.databaseId,
          number: node.number,
          title: node.title,
          state: node.state === 'OPEN' ? 'open' : 'closed',
          merged: node.state === 'MERGED' || node.mergedAt !== null,
          draft: node.isDraft,
          author_github_login: node.author?.login ?? null,
          additions: node.additions ?? 0,
          deletions: node.deletions ?? 0,
          changed_files: node.changedFiles ?? 0,
          review_comments: reviewActivityCount,
          opened_at: node.createdAt,
          merged_at: node.mergedAt ?? null,
          closed_at: node.closedAt ?? null,
        })
      }

      if (!prConn.pageInfo.hasNextPage || !prConn.pageInfo.endCursor) break
      cursor = prConn.pageInfo.endCursor
      pages++
    }

    return prs
  } catch (err) {
    logSyncFallback('pull_requests', owner, repo, Date.now() - gqlStartedAt, err)
    // REST fallback: list PRs + hydrate detail & reviews in bounded parallel batches
    const rawPrs: Array<{
      id: number
      number: number
      title: string
      state: string
      merged_at: string | null
      draft?: boolean
      user?: { login?: string } | null
      created_at: string
      closed_at: string | null
    }> = []
    let page = 1

    while (page <= maxPages) {
      const { data } = await octokit.pulls.list({
        owner,
        repo,
        state: 'all',
        per_page: 50,
        page,
        sort: 'updated',
        direction: 'desc',
      })

      if (data.length === 0) break
      rawPrs.push(...data)
      if (data.length < 50) break
      page++
    }

    const hydrated = new Map<
      number,
      { additions: number; deletions: number; changedFiles: number; reviewCount: number }
    >()
    const toHydrate = rawPrs.slice(0, REST_PR_HYDRATE_LIMIT)

    for (let i = 0; i < toHydrate.length; i += REST_PR_HYDRATE_CONCURRENCY) {
      const batch = toHydrate.slice(i, i + REST_PR_HYDRATE_CONCURRENCY)
      await Promise.all(
        batch.map(async (pr) => {
          try {
            const [detailRes, reviewsRes] = await Promise.all([
              octokit.pulls.get({ owner, repo, pull_number: pr.number }),
              octokit.pulls.listReviews({
                owner,
                repo,
                pull_number: pr.number,
                per_page: 20,
              }),
            ])
            const formalReviews = reviewsRes.data.filter(
              (r) =>
                r.state === 'APPROVED' ||
                r.state === 'CHANGES_REQUESTED' ||
                r.state === 'COMMENTED'
            ).length
            hydrated.set(pr.number, {
              additions: detailRes.data.additions ?? 0,
              deletions: detailRes.data.deletions ?? 0,
              changedFiles: detailRes.data.changed_files ?? 0,
              reviewCount: Math.max(
                formalReviews,
                detailRes.data.review_comments ?? 0
              ),
            })
          } catch {
            // continue with zeros if rate-limited
          }
        })
      )
    }

    return rawPrs.map((pr) => {
      const h = hydrated.get(pr.number)
      return {
        github_id: pr.id,
        number: pr.number,
        title: pr.title,
        state: pr.state === 'open' ? 'open' : 'closed',
        merged: pr.merged_at !== null,
        draft: pr.draft ?? false,
        author_github_login: pr.user?.login ?? null,
        additions: h?.additions ?? 0,
        deletions: h?.deletions ?? 0,
        changed_files: h?.changedFiles ?? 0,
        review_comments: h?.reviewCount ?? 0,
        opened_at: pr.created_at,
        merged_at: pr.merged_at ?? null,
        closed_at: pr.closed_at ?? null,
      }
    })
  }
}

export async function syncIssues(
  octokit: Octokit,
  owner: string,
  repo: string,
  since?: string,
  maxPages = DEFAULT_MAX_PAGES
): Promise<SyncIssue[]> {
  const issues: SyncIssue[] = []
  let page = 1

  while (page <= maxPages) {
    const { data } = await octokit.issues.listForRepo({
      owner,
      repo,
      state: 'all',
      per_page: 100,
      page,
      sort: 'updated',
      direction: 'desc',
      since,
    })

    if (data.length === 0) break

    const realIssues = data.filter((issue) => !issue.pull_request)

    issues.push(
      ...realIssues.map((issue) => ({
        github_id: issue.id,
        number: issue.number,
        title: issue.title,
        state: (issue.state === 'open' ? 'open' : 'closed') as 'open' | 'closed',
        author_github_login: issue.user?.login ?? null,
        labels: issue.labels.map((l) =>
          typeof l === 'string' ? l : l.name ?? ''
        ),
        opened_at: issue.created_at,
        closed_at: issue.closed_at ?? null,
      }))
    )

    if (data.length < 100) break
    page++
  }

  return issues
}

export async function syncReleases(
  octokit: Octokit,
  owner: string,
  repo: string,
  maxPages = DEFAULT_MAX_PAGES
): Promise<SyncRelease[]> {
  const releases: SyncRelease[] = []
  let page = 1

  while (page <= maxPages) {
    const { data } = await octokit.repos.listReleases({
      owner,
      repo,
      per_page: 100,
      page,
    })

    if (data.length === 0) break

    releases.push(
      ...data.map((release) => ({
        github_id: release.id,
        tag_name: release.tag_name,
        name: release.name ?? null,
        prerelease: release.prerelease,
        draft: release.draft,
        published_at: release.published_at ?? null,
      }))
    )

    if (data.length < 100) break
    page++
  }

  return releases
}

export async function syncContributors(
  octokit: Octokit,
  owner: string,
  repo: string
): Promise<SyncContributor[]> {
  try {
    const { data } = await octokit.repos.listContributors({
      owner,
      repo,
      per_page: 100,
    })

    return data.map((contributor) => ({
      github_login: contributor.login ?? 'unknown',
      github_id: contributor.id ?? null,
      avatar_url: contributor.avatar_url ?? null,
      contributions: contributor.contributions,
    }))
  } catch {
    return []
  }
}
