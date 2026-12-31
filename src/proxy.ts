import { createServerClient } from '@supabase/ssr'
import { NextRequest, NextResponse } from 'next/server'
import { sanitizeRedirectPath } from '@/lib/auth/redirect'
import {
  buildTokenCookieOptions,
  GITHUB_USER_REFRESH_COOKIE,
  GITHUB_USER_TOKEN_COOKIE,
  isTokenRecordExpiring,
  openGitHubTokenCookie,
  refreshGitHubUserToken,
  sealGitHubTokenCookie,
} from '@/lib/github/token-cookie'

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })
  const pendingSupabaseCookies: Array<{
    name: string
    value: string
    options?: Record<string, unknown>
  }> = []

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseKey) {
    return supabaseResponse
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        pendingSupabaseCookies.length = 0
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value)
          pendingSupabaseCookies.push({ name, value, options })
        })
        supabaseResponse = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        )
      },
    },
  })

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const pathname = request.nextUrl.pathname
  const isLoginPage = pathname === '/login'
  const isProtected =
    pathname.startsWith('/dashboard') || pathname.startsWith('/repositories')

  if (isProtected && !user) {
    const loginUrl = new URL('/login', request.url)
    const nextPath = `${pathname}${request.nextUrl.search}`
    loginUrl.searchParams.set('next', nextPath)
    return NextResponse.redirect(loginUrl)
  }

  if (isLoginPage && user) {
    const safeNext = sanitizeRedirectPath(
      request.nextUrl.searchParams.get('next'),
      '/dashboard'
    )
    return NextResponse.redirect(new URL(safeNext, request.url))
  }

  // Server Components cannot set cookies, so proactively refresh expiring/missing
  // GitHub user tokens here before rendering protected pages or running API routes.
  if (user && (isProtected || pathname.startsWith('/api/'))) {
    const accessRecord = openGitHubTokenCookie(
      request.cookies.get(GITHUB_USER_TOKEN_COOKIE)?.value,
      user.id,
      'access'
    )

    if (isTokenRecordExpiring(accessRecord)) {
      const refreshRecord = openGitHubTokenCookie(
        request.cookies.get(GITHUB_USER_REFRESH_COOKIE)?.value,
        user.id,
        'refresh'
      )

      if (refreshRecord && refreshRecord.exp > Date.now()) {
        const refreshed = await refreshGitHubUserToken(refreshRecord.token)
        if (refreshed.ok) {
          const newAccessCookie = sealGitHubTokenCookie(
            user.id,
            refreshed.tokens.accessToken,
            'access',
            refreshed.tokens.accessExpiresIn
          )
          const newRefreshCookie = sealGitHubTokenCookie(
            user.id,
            refreshed.tokens.refreshToken,
            'refresh',
            refreshed.tokens.refreshExpiresIn
          )

          if (newAccessCookie) {
            request.cookies.set(GITHUB_USER_TOKEN_COOKIE, newAccessCookie)
          }
          if (newRefreshCookie) {
            request.cookies.set(GITHUB_USER_REFRESH_COOKIE, newRefreshCookie)
          }

          supabaseResponse = NextResponse.next({ request })
          for (const c of pendingSupabaseCookies) {
            supabaseResponse.cookies.set(c.name, c.value, c.options)
          }
          if (newAccessCookie) {
            supabaseResponse.cookies.set(
              GITHUB_USER_TOKEN_COOKIE,
              newAccessCookie,
              buildTokenCookieOptions(refreshed.tokens.accessExpiresIn)
            )
          }
          if (newRefreshCookie) {
            supabaseResponse.cookies.set(
              GITHUB_USER_REFRESH_COOKIE,
              newRefreshCookie,
              buildTokenCookieOptions(refreshed.tokens.refreshExpiresIn)
            )
          }
        }
        // If refresh fails (e.g. a concurrent request already rotated the
        // single-use refresh token), do NOT clear cookies here — otherwise the
        // losing request would wipe out the winner's freshly issued cookies.
        // Downstream pages/APIs will prompt for sign-in only if no usable token remains.
      }
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!api/webhooks|api/cron|api/jobs|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4)$).*)',
  ],
}
