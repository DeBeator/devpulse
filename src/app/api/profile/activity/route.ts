import { createClient } from '@/lib/supabase/server'
import { getGitHubUserToken } from '@/lib/github/user-installations'
import {
  setGitHubTokenCookies,
  tryRefreshRequestGitHubToken,
  type RefreshedGitHubTokens,
} from '@/lib/github/token-cookie'
import {
  fetchGitHubUserActivity,
  getCachedUserActivity,
  setCachedUserActivity,
} from '@/lib/github/activity'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const skipCache = request.nextUrl.searchParams.get('refresh') === '1'
    if (!skipCache) {
      const cached = getCachedUserActivity(user.id)
      if (cached) {
        return NextResponse.json(
          { activity: cached, cached: true },
          { headers: { 'Cache-Control': 'private, max-age=300' } }
        )
      }
    }

    const {
      data: { session },
    } = await supabase.auth.getSession()

    let userToken = getGitHubUserToken(request, user.id, session?.provider_token)
    let refreshedTokens: RefreshedGitHubTokens | null = null

    if (!userToken) {
      refreshedTokens = await tryRefreshRequestGitHubToken(request, user.id)
      userToken = refreshedTokens?.accessToken ?? null
    }

    if (!userToken) {
      return NextResponse.json(
        {
          error: 'Your GitHub session expired. Sign in again.',
          reauth_required: true,
        },
        { status: 401 }
      )
    }

    let result = await fetchGitHubUserActivity(userToken)
    if (!result.ok && result.expired && !refreshedTokens) {
      refreshedTokens = await tryRefreshRequestGitHubToken(request, user.id)
      if (refreshedTokens) {
        userToken = refreshedTokens.accessToken
        result = await fetchGitHubUserActivity(userToken)
      }
    }

    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.message,
          reauth_required: result.expired,
        },
        { status: result.expired ? 401 : result.status >= 400 ? result.status : 502 }
      )
    }

    setCachedUserActivity(user.id, result.activity)

    const response = NextResponse.json(
      { activity: result.activity, cached: false },
      { headers: { 'Cache-Control': 'private, max-age=300' } }
    )

    if (refreshedTokens) {
      setGitHubTokenCookies(response, user.id, {
        accessToken: refreshedTokens.accessToken,
        accessTtlSeconds: refreshedTokens.accessExpiresIn,
        refreshToken: refreshedTokens.refreshToken,
        refreshTtlSeconds: refreshedTokens.refreshExpiresIn,
      })
    }

    return response
  } catch (error) {
    console.error('Failed to load GitHub activity:', error)
    return NextResponse.json(
      { error: 'Failed to load GitHub activity' },
      { status: 500 }
    )
  }
}
