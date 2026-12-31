import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { getGitHubUserToken } from './user-installations'
import {
  clearGitHubTokenCookies,
  tryRefreshRequestGitHubToken,
} from './token-cookie'
import { enforceUserRepoAccess, type RepoAccessRecord } from './repo-access'

/**
 * Re-checks user access to a connected repository before returning its data
 * or creating a client report. Returns a 401/403 NextResponse if denied,
 * or `null` if access is allowed.
 */
export async function guardRepositoryAccess(
  request: NextRequest,
  supabase: SupabaseClient,
  repository: RepoAccessRecord,
  options?: { force?: boolean }
): Promise<NextResponse | null> {
  const [userRes, sessionRes] = await Promise.all([
    supabase.auth.getUser(),
    supabase.auth.getSession(),
  ])
  const userId = userRes.data.user?.id
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let userToken = getGitHubUserToken(
    request,
    userId,
    sessionRes.data.session?.provider_token
  )

  const serviceClient = createServiceClient()
  let check = await enforceUserRepoAccess(
    serviceClient,
    repository,
    userToken,
    { force: options?.force }
  )

  if (!check.allowed && check.reason === 'token_expired') {
    const refreshed = await tryRefreshRequestGitHubToken(request, userId)
    if (refreshed) {
      userToken = refreshed.accessToken
      check = await enforceUserRepoAccess(
        serviceClient,
        repository,
        userToken,
        { force: options?.force }
      )
    }
  }

  if (!check.allowed) {
    if (check.reason === 'token_expired') {
      const res = NextResponse.json(
        {
          error: 'Your GitHub session expired. Sign in again.',
          reauth_required: true,
        },
        { status: 401 }
      )
      clearGitHubTokenCookies(res)
      return res
    }
    if (check.reason === 'revoked') {
      return NextResponse.json(
        { error: 'GitHub access to this repository has been revoked.' },
        { status: 403 }
      )
    }
    return NextResponse.json(
      {
        error: 'Reinstall the DevPulse GitHub App to continue.',
        needs_reinstall: true,
      },
      { status: 403 }
    )
  }

  return null
}
