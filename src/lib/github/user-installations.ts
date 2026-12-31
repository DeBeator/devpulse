import type { NextRequest } from 'next/server'
import type { InstallationRepoItem } from './app'
import {
  GITHUB_USER_REFRESH_COOKIE,
  GITHUB_USER_TOKEN_COOKIE,
  readGitHubAccessTokenFromCookies,
} from './token-cookie'

export { GITHUB_USER_TOKEN_COOKIE, GITHUB_USER_REFRESH_COOKIE }

export interface VerifiedUserInstallation {
  id: number
  account_login: string
  account_type: string
  suspended: boolean
}

export type UserInstallationsListResult =
  | { ok: true; installations: VerifiedUserInstallation[] }
  | { ok: false; expired: boolean; status: number }

export type UserInstallationReposResult =
  | { ok: true; repositories: InstallationRepoItem[] }
  | { ok: false; expired: boolean; rateLimited: boolean; status: number }

interface GitHubUserInstallationsResponse {
  installations?: Array<{
    id: number
    account?: {
      login?: string
      name?: string
      type?: string
    } | null
    suspended_at?: string | null
  }>
}

interface GitHubUserInstallationReposResponse {
  repositories?: Array<{
    id: number
    name: string
    full_name: string
    description: string | null
    private: boolean
    html_url: string
    default_branch: string
    language: string | null
    stargazers_count: number
    forks_count: number
    open_issues_count: number
    updated_at: string | null
  }>
}

/**
 * Retrieve the signed-in user's short-lived GitHub user-to-server token.
 * Always prefers the decrypted, user-bound access token cookie over a
 * potentially stale Supabase `session.provider_token`.
 */
export function getGitHubUserToken(
  request: NextRequest,
  userId: string,
  sessionProviderToken?: string | null
): string | null {
  return readGitHubAccessTokenFromCookies(
    request.cookies,
    userId,
    sessionProviderToken
  )
}

/**
 * Lists all GitHub App installations accessible to the signed-in user
 * using GET /user/installations with the USER token.
 */
export async function listUserInstallations(
  userToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<UserInstallationsListResult> {
  if (!userToken) {
    return { ok: false, expired: true, status: 401 }
  }

  const installations: VerifiedUserInstallation[] = []

  for (let page = 1; page <= 10; page++) {
    const res = await fetchImpl(
      `https://api.github.com/user/installations?per_page=100&page=${page}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${userToken}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'DevPulse/1.0',
        },
        cache: 'no-store',
      }
    )

    if (res.status === 401) {
      return { ok: false, expired: true, status: 401 }
    }
    if (!res.ok) {
      return { ok: false, expired: false, status: res.status }
    }

    const data = (await res.json()) as GitHubUserInstallationsResponse
    const items = Array.isArray(data.installations) ? data.installations : []

    for (const inst of items) {
      installations.push({
        id: inst.id,
        account_login: inst.account?.login ?? inst.account?.name ?? 'unknown',
        account_type: inst.account?.type ?? 'User',
        suspended: Boolean(inst.suspended_at),
      })
    }

    if (items.length < 100) break
  }

  return { ok: true, installations }
}

/**
 * Confirms the signed-in GitHub user can access `installationId` by calling
 * GitHub's `GET /user/installations` with the user's own GitHub token.
 * Returns installation metadata if accessible, or `null` otherwise.
 */
export async function verifyUserCanAccessInstallation(
  userToken: string,
  installationId: number,
  fetchImpl: typeof fetch = fetch
): Promise<VerifiedUserInstallation | null> {
  if (!userToken || !Number.isInteger(installationId) || installationId <= 0) {
    return null
  }

  const list = await listUserInstallations(userToken, fetchImpl)
  if (!list.ok) return null
  return list.installations.find((inst) => inst.id === installationId) ?? null
}

/**
 * Lists repositories accessible to THIS specific user inside an installation
 * using GET /user/installations/{installation_id}/repositories with the USER token.
 * Never uses the installation token so users only see repos GitHub grants them.
 */
export async function listUserInstallationRepositories(
  userToken: string,
  installationId: number,
  fetchImpl: typeof fetch = fetch
): Promise<UserInstallationReposResult> {
  if (!userToken) {
    return { ok: false, expired: true, rateLimited: false, status: 401 }
  }
  if (!Number.isInteger(installationId) || installationId <= 0) {
    return { ok: false, expired: false, rateLimited: false, status: 400 }
  }

  const repositories: InstallationRepoItem[] = []

  for (let page = 1; page <= 10; page++) {
    const res = await fetchImpl(
      `https://api.github.com/user/installations/${installationId}/repositories?per_page=100&page=${page}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${userToken}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'DevPulse/1.0',
        },
        cache: 'no-store',
      }
    )

    if (res.status === 401) {
      return { ok: false, expired: true, rateLimited: false, status: 401 }
    }
    if (!res.ok) {
      const remaining = res.headers.get('x-ratelimit-remaining')
      const retryAfter = res.headers.get('retry-after')
      let msg = ''
      try {
        const errBody = (await res.json()) as { message?: string }
        msg = errBody?.message ?? ''
      } catch {
        // ignore non-json body
      }
      const isRateLimited =
        res.status === 429 ||
        (res.status === 403 &&
          (remaining === '0' ||
            Boolean(retryAfter) ||
            /rate limit|secondary rate|abuse/i.test(msg)))
      return {
        ok: false,
        expired: false,
        rateLimited: isRateLimited,
        status: res.status,
      }
    }

    const data = (await res.json()) as GitHubUserInstallationReposResponse
    const items = Array.isArray(data.repositories) ? data.repositories : []

    for (const repo of items) {
      repositories.push({
        id: repo.id,
        installation_id: installationId,
        name: repo.name,
        full_name: repo.full_name,
        description: repo.description ?? null,
        private: repo.private,
        html_url: repo.html_url,
        default_branch: repo.default_branch,
        language: repo.language ?? null,
        stargazers_count: repo.stargazers_count,
        forks_count: repo.forks_count,
        open_issues_count: repo.open_issues_count,
        updated_at: repo.updated_at ?? null,
      })
    }

    if (items.length < 100) break
  }

  return { ok: true, repositories }
}
