import type { NextRequest } from 'next/server'

export const GITHUB_USER_TOKEN_COOKIE = 'devpulse_gh_user_token'

export interface VerifiedUserInstallation {
  id: number
  account_login: string
  account_type: string
  suspended: boolean
}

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

/**
 * Retrieve the signed-in user's short-lived GitHub user-to-server token
 * from the Supabase session or the httpOnly cookie set during OAuth callback.
 */
export function getGitHubUserToken(
  request: NextRequest,
  sessionProviderToken?: string | null
): string | null {
  if (sessionProviderToken && sessionProviderToken.trim()) {
    return sessionProviderToken.trim()
  }
  const cookieToken = request.cookies.get(GITHUB_USER_TOKEN_COOKIE)?.value
  if (cookieToken && cookieToken.trim()) {
    return cookieToken.trim()
  }
  return null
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

    if (!res.ok) {
      return null
    }

    const data = (await res.json()) as GitHubUserInstallationsResponse
    const items = Array.isArray(data.installations) ? data.installations : []

    const match = items.find((inst) => inst.id === installationId)
    if (match) {
      return {
        id: match.id,
        account_login: match.account?.login ?? match.account?.name ?? 'unknown',
        account_type: match.account?.type ?? 'User',
        suspended: Boolean(match.suspended_at),
      }
    }

    if (items.length < 100) break
  }

  return null
}
