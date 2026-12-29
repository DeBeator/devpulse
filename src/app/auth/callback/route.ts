import { createClient } from '@/lib/supabase/server'
import { sanitizeRedirectPath } from '@/lib/auth/redirect'
import { GITHUB_USER_TOKEN_COOKIE } from '@/lib/github/user-installations'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = sanitizeRedirectPath(searchParams.get('next'), '/dashboard')

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error && data.session) {
      const user = data.session.user

      if (user) {
        const githubId = user.user_metadata?.provider_id
          ? parseInt(user.user_metadata.provider_id, 10)
          : user.user_metadata?.sub
            ? parseInt(user.user_metadata.sub, 10)
            : null

        if (githubId && !Number.isNaN(githubId)) {
          // Do not store user OAuth tokens in the database.
          await supabase.from('github_accounts').upsert(
            {
              user_id: user.id,
              github_id: githubId,
              github_login: user.user_metadata?.user_name ?? '',
              github_name: user.user_metadata?.full_name ?? null,
              github_avatar_url: user.user_metadata?.avatar_url ?? null,
              github_email: user.email ?? null,
            },
            { onConflict: 'github_id' }
          )
        }
      }

      const response = NextResponse.redirect(`${origin}${next}`)

      // Store the short-lived GitHub user token ONLY in an httpOnly cookie
      // so installation callback and connect can verify GET /user/installations.
      if (data.session.provider_token) {
        response.cookies.set(
          GITHUB_USER_TOKEN_COOKIE,
          data.session.provider_token,
          {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 60 * 60, // 1 hour
          }
        )
      }

      return response
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`)
}
