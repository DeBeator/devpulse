import { createClient } from '@/lib/supabase/server'
import { sanitizeRedirectPath } from '@/lib/auth/redirect'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  const { origin, searchParams } = new URL(request.url)
  const next = sanitizeRedirectPath(searchParams.get('next'), '/dashboard')
  const supabase = await createClient()

  // Sign-in uses the GitHub App's client credentials (configured in Supabase)
  // with read-only identity/email scopes only — repository access comes from
  // short-lived GitHub App installation tokens.
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      scopes: 'read:user user:email',
    },
  })

  if (error || !data.url) {
    return NextResponse.redirect(`${origin}/login?error=oauth_failed`)
  }

  return NextResponse.redirect(data.url)
}
