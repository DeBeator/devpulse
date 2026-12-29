import type { Octokit } from '@octokit/rest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { listUserInstallationRepositories } from './user-installations'

const ACCESS_RECHECK_INTERVAL_MS = 15 * 60 * 1000 // 15 minutes

export type RepoAccessCheckResult =
  | { allowed: true }
  | { allowed: false; reason: 'revoked' | 'token_expired' | 'reinstall_required' }

export type CollaboratorAccessOutcome = 'granted' | 'revoked' | 'retry'

export interface RepoAccessRecord {
  id: string
  github_id: number
  installation_id: number | null
  access_verified_at?: string | null
  access_revoked?: boolean | null
}

/**
 * Returns true if a GitHub HTTP error is a rate limit (429, or 403 with
 * rate-limit headers/message) or a 5xx server error. Callers must NEVER
 * revoke repository access on these transient errors.
 */
export function isRateLimitOrServerError(
  status: number | undefined,
  headers?: Record<string, string | number | undefined>,
  message?: string
): boolean {
  if (!status) return true
  if (status === 429 || status >= 500) return true
  if (status === 403) {
    const normalizedHeaders: Record<string, string> = {}
    if (headers) {
      for (const [k, v] of Object.entries(headers)) {
        if (v !== undefined) normalizedHeaders[k.toLowerCase()] = String(v)
      }
    }
    if (normalizedHeaders['x-ratelimit-remaining'] === '0') return true
    if (normalizedHeaders['retry-after']) return true
    if (message && /rate limit|secondary rate|abuse/i.test(message)) return true
  }
  return false
}

/**
 * Resolves the current GitHub username (login) from a numeric GitHub user ID
 * via GET /user/{account_id} so renamed accounts or stale logins cannot bypass
 * collaborator permission checks.
 */
export async function resolveGitHubLoginById(
  octokit: Pick<Octokit, 'request'>,
  githubId: number
): Promise<{ ok: true; login: string } | { ok: false; retry: boolean }> {
  if (!Number.isInteger(githubId) || githubId <= 0) {
    return { ok: false, retry: false }
  }

  try {
    const { data } = await octokit.request('GET /user/{account_id}', {
      account_id: githubId,
    })
    const login = (data as { login?: string } | null)?.login
    if (login && typeof login === 'string') {
      return { ok: true, login }
    }
    return { ok: false, retry: false }
  } catch (err: unknown) {
    const e = err as {
      status?: number
      message?: string
      response?: {
        headers?: Record<string, string | number | undefined>
        data?: { message?: string }
      }
    }
    const status = e?.status
    const message = e?.response?.data?.message ?? e?.message ?? ''
    if (isRateLimitOrServerError(status, e?.response?.headers, message)) {
      return { ok: false, retry: true }
    }
    if (status === 404) {
      return { ok: false, retry: false }
    }
    return { ok: false, retry: true }
  }
}

/**
 * Resolves the connecting user's current GitHub username from their numeric
 * GitHub ID (source of truth), then verifies collaborator permission on
 * `owner/repo` using the installation token.
 */
export async function verifyUserIdCollaboratorPermission(
  octokit: Pick<Octokit, 'repos' | 'request'>,
  owner: string,
  repo: string,
  githubId: number
): Promise<CollaboratorAccessOutcome> {
  const resolved = await resolveGitHubLoginById(octokit, githubId)
  if (!resolved.ok) {
    return resolved.retry ? 'retry' : 'revoked'
  }
  return verifyCollaboratorPermissionWithInstallation(
    octokit,
    owner,
    repo,
    resolved.login
  )
}

/**
 * Uses the GitHub App installation token to verify that the connecting user
 * (`username`) still has collaborator permission on `owner/repo` via:
 *   GET /repos/{owner}/{repo}/collaborators/{username}/permission
 *
 * Returns:
 * - `'granted'` if the user has read/triage/write/maintain/admin permission
 * - `'revoked'` if the user has `'none'` permission or was removed (404 / non-rate-limit 403 / 401)
 * - `'retry'` on rate limits (429 / 403 rate-limit) or 5xx — never revoke!
 */
export async function verifyCollaboratorPermissionWithInstallation(
  octokit: Pick<Octokit, 'repos'>,
  owner: string,
  repo: string,
  username: string
): Promise<CollaboratorAccessOutcome> {
  if (!owner || !repo || !username) {
    return 'revoked'
  }

  try {
    const { data } = await octokit.repos.getCollaboratorPermissionLevel({
      owner,
      repo,
      username,
    })

    const perm = (data?.permission ?? '').toLowerCase()
    if (
      perm === 'admin' ||
      perm === 'maintain' ||
      perm === 'write' ||
      perm === 'triage' ||
      perm === 'read'
    ) {
      return 'granted'
    }
    return 'revoked'
  } catch (err: unknown) {
    const e = err as {
      status?: number
      message?: string
      response?: {
        headers?: Record<string, string | number | undefined>
        data?: { message?: string }
      }
    }
    const status = e?.status
    const message = e?.response?.data?.message ?? e?.message ?? ''
    if (isRateLimitOrServerError(status, e?.response?.headers, message)) {
      return 'retry'
    }
    if (status === 401 || status === 403 || status === 404) {
      return 'revoked'
    }
    return 'retry'
  }
}

/**
 * Re-checks that the signed-in user still has GitHub access to a connected
 * repository via GET /user/installations/{installation_id}/repositories.
 *
 * - If access is revoked, marks `repositories.access_revoked = true` and revokes
 *   any active shareable client reports for that repository.
 * - Never revokes on rate limits (429 / 403 rate-limit) or 5xx; retries later.
 * - If the user's GitHub token is missing or expired (401), returns `token_expired`
 *   so the caller can prompt "Sign in again".
 */
export async function enforceUserRepoAccess(
  serviceClient: SupabaseClient,
  repo: RepoAccessRecord,
  userToken: string | null,
  options?: { force?: boolean; fetchImpl?: typeof fetch }
): Promise<RepoAccessCheckResult> {
  if (repo.access_revoked) {
    return { allowed: false, reason: 'revoked' }
  }

  if (!repo.installation_id) {
    return { allowed: false, reason: 'reinstall_required' }
  }

  const lastVerifiedMs = repo.access_verified_at
    ? new Date(repo.access_verified_at).getTime()
    : 0
  const isFresh =
    !options?.force &&
    lastVerifiedMs > 0 &&
    Date.now() - lastVerifiedMs < ACCESS_RECHECK_INTERVAL_MS

  if (isFresh) {
    return { allowed: true }
  }

  if (!userToken) {
    return { allowed: false, reason: 'token_expired' }
  }

  const reposRes = await listUserInstallationRepositories(
    userToken,
    repo.installation_id,
    options?.fetchImpl
  )

  if (!reposRes.ok) {
    if (reposRes.expired) {
      return { allowed: false, reason: 'token_expired' }
    }
    // Never revoke on rate limits (429 / 403 rate-limit) or 5xx — retry later
    if (reposRes.rateLimited || reposRes.status >= 500) {
      return { allowed: true }
    }
    // Non-rate-limit 403 / 404 on user/installations/{id}/repositories means access revoked
    if (reposRes.status === 403 || reposRes.status === 404) {
      await revokeRepoAccess(serviceClient, repo.id)
      return { allowed: false, reason: 'revoked' }
    }
    return { allowed: true }
  }

  const hasAccess = reposRes.repositories.some((r) => r.id === repo.github_id)
  if (!hasAccess) {
    await revokeRepoAccess(serviceClient, repo.id)
    return { allowed: false, reason: 'revoked' }
  }

  await serviceClient
    .from('repositories')
    .update({
      access_verified_at: new Date().toISOString(),
      access_revoked: false,
    })
    .eq('id', repo.id)

  return { allowed: true }
}

export async function revokeRepoAccess(
  serviceClient: SupabaseClient,
  repositoryId: string
): Promise<void> {
  const now = new Date().toISOString()
  await Promise.all([
    serviceClient
      .from('repositories')
      .update({
        access_revoked: true,
        sync_status: 'error',
        sync_error: 'GitHub access to this repository was revoked.',
      })
      .eq('id', repositoryId),
    serviceClient
      .from('client_reports')
      .update({ revoked_at: now })
      .eq('repository_id', repositoryId)
      .is('revoked_at', null),
  ])
}
