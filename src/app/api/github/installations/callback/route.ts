import { createClient } from '@/lib/supabase/server'
import { createAppOctokit, isGitHubAppConfigured } from '@/lib/github/app'
import { NextRequest, NextResponse } from 'next/server'

/**
 * GitHub App Setup URL callback:
 * After a user installs the GitHub App on their account or organization,
 * GitHub redirects here with ?installation_id=...&setup_action=install.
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

  if (!installationId || Number.isNaN(installationId)) {
    return NextResponse.redirect(`${origin}/repositories?error=missing_installation`)
  }

  if (!isGitHubAppConfigured()) {
    return NextResponse.redirect(`${origin}/repositories?error=app_not_configured`)
  }

  try {
    const appOctokit = createAppOctokit()
    const { data: installation } = await appOctokit.apps.getInstallation({
      installation_id: installationId,
    })

    const account = installation.account as
      | { login?: string; name?: string; type?: string }
      | null
      | undefined
    const accountLogin = account?.login ?? account?.name ?? 'unknown'
    const accountType = account?.type ?? 'User'

    const { error: upsertErr } = await supabase
      .from('github_installations')
      .upsert(
        {
          user_id: user.id,
          installation_id: installationId,
          account_login: accountLogin,
          account_type: accountType,
          suspended: Boolean(installation.suspended_at),
        },
        { onConflict: 'user_id,installation_id' }
      )

    if (upsertErr) {
      console.error('Failed to save installation:', upsertErr)
      return NextResponse.redirect(`${origin}/repositories?error=save_installation_failed`)
    }

    return NextResponse.redirect(`${origin}/repositories?installed=1`)
  } catch (err) {
    console.error('Installation verification failed:', err)
    return NextResponse.redirect(`${origin}/repositories?error=invalid_installation`)
  }
}
