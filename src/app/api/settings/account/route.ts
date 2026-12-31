import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getGitHubAppInstallUrl } from '@/lib/github/app'
import { isEmailDigestEnabled } from '@/lib/email/digest-flag'
import {
  sanitizeBusinessName,
  sanitizeReportExpiryDays,
} from '@/lib/branding/logo'
import { NextRequest, NextResponse } from 'next/server'

export async function GET() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const [profileRes, ghAccountRes, installationsRes] = await Promise.all([
      supabase
        .from('profiles')
        .select(
          'id, email, full_name, avatar_url, created_at, weekly_digest_enabled, default_report_expiry_days, business_name, business_logo_data_url'
        )
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('github_accounts')
        .select('github_id, github_login')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('github_installations')
        .select('installation_id, account_login, account_type, suspended')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
    ])

    const queryErr = profileRes.error ?? ghAccountRes.error ?? installationsRes.error
    if (queryErr) {
      return NextResponse.json(
        { error: `Failed to load profile data: ${queryErr.message}` },
        { status: 500 }
      )
    }

    const installations = installationsRes.data ?? []
    let githubAccessUrl =
      getGitHubAppInstallUrl() ?? 'https://github.com/settings/installations'

    if (installations.length === 1) {
      const inst = installations[0]
      if (inst.account_type === 'Organization' && inst.account_login) {
        githubAccessUrl = `https://github.com/organizations/${encodeURIComponent(inst.account_login)}/settings/installations/${inst.installation_id}`
      } else {
        githubAccessUrl = `https://github.com/settings/installations/${inst.installation_id}`
      }
    } else if (installations.length > 1) {
      githubAccessUrl = 'https://github.com/settings/installations'
    }

    const profile = profileRes.data
    return NextResponse.json({
      profile: {
        email: profile?.email ?? user.email ?? '',
        full_name:
          profile?.full_name ??
          (user.user_metadata?.full_name as string | undefined) ??
          null,
        avatar_url:
          profile?.avatar_url ??
          (user.user_metadata?.avatar_url as string | undefined) ??
          null,
        created_at: profile?.created_at ?? user.created_at ?? null,
        github_login: ghAccountRes.data?.github_login ?? null,
        github_id: ghAccountRes.data?.github_id ?? null,
      },
      github: {
        installations,
        manage_url: githubAccessUrl,
        install_url: getGitHubAppInstallUrl(),
      },
      preferences: {
        default_report_expiry_days: profile?.default_report_expiry_days ?? 14,
        business_name: profile?.business_name ?? null,
        business_logo_data_url: profile?.business_logo_data_url ?? null,
      },
      digest: {
        feature_enabled: isEmailDigestEnabled(),
        weekly_digest_enabled: Boolean(profile?.weekly_digest_enabled),
        email_configured: Boolean(process.env.RESEND_API_KEY),
      },
    })
  } catch (error) {
    console.error('Failed to load account settings:', error)
    return NextResponse.json(
      { error: 'Failed to load account settings' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = (await request.json().catch(() => null)) as {
      default_report_expiry_days?: unknown
      business_name?: unknown
    } | null

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }

    const updates: Record<string, unknown> = {}

    if ('default_report_expiry_days' in body) {
      const days = sanitizeReportExpiryDays(body.default_report_expiry_days)
      if (days === null) {
        return NextResponse.json(
          { error: 'Report link expiry must be a whole number between 1 and 90 days.' },
          { status: 400 }
        )
      }
      updates.default_report_expiry_days = days
    }

    if ('business_name' in body) {
      if (body.business_name !== null && typeof body.business_name !== 'string') {
        return NextResponse.json(
          { error: 'Business name must be a string or null.' },
          { status: 400 }
        )
      }
      updates.business_name = sanitizeBusinessName(body.business_name)
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No valid fields provided to update.' },
        { status: 400 }
      )
    }

    const serviceClient = createServiceClient()
    const { data: updated, error } = await serviceClient
      .from('profiles')
      .update(updates)
      .eq('id', user.id)
      .select('default_report_expiry_days, business_name, business_logo_data_url')
      .single()

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? 'Failed to save account settings' },
        { status: 500 }
      )
    }

    return NextResponse.json({ preferences: updated })
  } catch (error) {
    console.error('Failed to update account settings:', error)
    return NextResponse.json(
      { error: 'Failed to update account settings' },
      { status: 500 }
    )
  }
}
