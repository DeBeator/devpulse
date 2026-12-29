import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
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
        // Use the verified GitHub identity from Supabase Auth identities,
        // NOT editable user_metadata.
        const ghIdentity = user.identities?.find((i) => i.provider === 'github')
        const identityData = (ghIdentity?.identity_data ?? {}) as Record<
          string,
          unknown
        >

        const rawId =
          ghIdentity?.id ??
          identityData.provider_id ??
          identityData.sub ??
          null
        const githubId =
          typeof rawId === 'number'
            ? rawId
            : typeof rawId === 'string'
              ? parseInt(rawId, 10)
              : NaN

        if (ghIdentity && Number.isInteger(githubId) && githubId > 0) {
          const githubLogin =
            (typeof identityData.user_name === 'string' && identityData.user_name) ||
            (typeof identityData.preferred_username === 'string' &&
              identityData.preferred_username) ||
            ''
          const githubName =
            typeof identityData.full_name === 'string'
              ? identityData.full_name
              : typeof identityData.name === 'string'
                ? identityData.name
                : null
          const githubAvatar =
            typeof identityData.avatar_url === 'string'
              ? identityData.avatar_url
              : null
          const githubEmail =
            typeof identityData.email === 'string'
              ? identityData.email
              : user.email ?? null

          // Write github_accounts via service_role (browser writes are revoked)
          const serviceClient = createServiceClient()
          await serviceClient.from('github_accounts').upsert(
            {
              user_id: user.id,
              github_id: githubId,
              github_login: githubLogin,
              github_name: githubName,
              github_avatar_url: githubAvatar,
              github_email: githubEmail,
            },
            { onConflict: 'github_id' }
          )
        }
      }

      const response = NextResponse.redirect(`${origin}${next}`)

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
