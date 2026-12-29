import type { SupabaseClient } from '@supabase/supabase-js'
import { listUserInstallationRepositories } from './user-installations'

const ACCESS_RECHECK_INTERVAL_MS = 15 * 60 * 1000 // 15 minutes

export type RepoAccessCheckResult =
  | { allowed: true }
  | { allowed: false; reason: 'revoked' | 'token_expired' | 'reinstall_required' }

export interface RepoAccessRecord {
  id: string
  github_id: number
  installation_id: number | null
  access_verified_at?: string | null
  access_revoked?: boolean | null
}

/**
 * Re-checks that the signed-in user still has GitHub access to a connected
 * repository via GET /user/installations/{installation_id}/repositories.
 *
 * - If access is revoked, marks `repositories.access_revoked = true` and revokes
 *   any active shareable client reports for that repository.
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
    // 403 / 404 on user/installations/{id}/repositories means user no longer has access
    if (reposRes.status === 403 || reposRes.status === 404) {
      await revokeRepoAccess(serviceClient, repo.id)
      return { allowed: false, reason: 'revoked' }
    }
    // Transient GitHub 5xx: fail closed if never verified, otherwise allow cached
    return lastVerifiedMs > 0 ? { allowed: true } : { allowed: false, reason: 'revoked' }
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
