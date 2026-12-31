import { createClient } from '@/lib/supabase/server'
import { clearGitHubTokenCookies } from '@/lib/github/token-cookie'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  await supabase.auth.signOut()
  const response = NextResponse.redirect(new URL('/login', request.url), {
    status: 303,
  })
  clearGitHubTokenCookies(response)
  return response
}
