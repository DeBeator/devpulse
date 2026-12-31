import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isGitHubAppConfigured } from '@/lib/github/app'
import {
  getGitHubUserToken,
  verifyUserCanAccessInstallation,
} from '@/lib/github/user-installations'
import {
  setGitHubTokenCookies,
  tryRefreshRequestGitHubToken,
} from '@/lib/github/token-cookie'
import { NextRequest, NextResponse } from 'next/server'

/**
 * GitHub App Setup URL callback:
 * Verifies the signed-in user can actually access `installation_id` via
 * GitHub's GET /user/installations using their GitHub user token before
 * linking the installation via the service role.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const installationIdParam = searchParams.get('installation_id')
  const installationId = installationIdParam ? Number(installationIdParam) : NaN

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    const loginUrl = new URL('/login', origin)
    loginUrl.searchParams.set(
      'next',
      `/api/github/installations/callback${request.nextUrl.search}`
    )
    return NextResponse.redirect(loginUrl)
  }

  if (!Number.isInteger(installationId) || installationId <= 0) {
    return NextResponse.redirect(`${origin}/repositories?error=missing_installation`)
  }

  if (!isGitHubAppConfigured()) {
    return NextResponse.redirect(`${origin}/repositories?error=app_not_configured`)
  }

  const {
    data: { session },
  } = await supabase.auth.getSession()
  let userToken = getGitHubUserToken(request, user.id, session?.provider_token)
  let refreshedTokens = null

  if (!userToken) {
    refreshedTokens = await tryRefreshRequestGitHubToken(request, user.id)
    userToken = refreshedTokens?.accessToken ?? null
  }

  if (!userToken) {
    // Re-authenticate with GitHub to obtain a fresh user token for GET /user/installations
    const reauthUrl = new URL('/auth/login', origin)
    reauthUrl.searchParams.set(
      'next',
      `/api/github/installations/callback${request.nextUrl.search}`
    )
    return NextResponse.redirect(reauthUrl)
  }

  try {
    const verified = await verifyUserCanAccessInstallation(
      userToken,
      installationId
    )

    if (!verified) {
      return NextResponse.redirect(
        `${origin}/repositories?error=unauthorized_installation`
      )
    }

    const serviceClient = createServiceClient()
    const { error: upsertErr } = await serviceClient
      .from('github_installations')
      .upsert(
        {
          user_id: user.id,
          installation_id: verified.id,
          account_login: verified.account_login,
          account_type: verified.account_type,
          suspended: verified.suspended,
        },
        { onConflict: 'user_id,installation_id' }
      )

    if (upsertErr) {
      console.error('Failed to save installation:', upsertErr)
      return NextResponse.redirect(
        `${origin}/repositories?error=save_installation_failed`
      )
    }

    const redirectRes = NextResponse.redirect(`${origin}/repositories?installed=1`)
    if (refreshedTokens) {
      setGitHubTokenCookies(redirectRes, user.id, {
        accessToken: refreshedTokens.accessToken,
        accessTtlSeconds: refreshedTokens.accessExpiresIn,
        refreshToken: refreshedTokens.refreshToken,
        refreshTtlSeconds: refreshedTokens.refreshExpiresIn,
      })
    }
    return redirectRes
  } catch (err) {
    console.error('Installation verification failed:', err)
    return NextResponse.redirect(`${origin}/repositories?error=invalid_installation`)
  }
}
