import { createClient } from '@/lib/supabase/server'
import { GITHUB_USER_TOKEN_COOKIE } from '@/lib/github/user-installations'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  await supabase.auth.signOut()
  const response = NextResponse.redirect(new URL('/login', request.url), {
    status: 303,
  })
  response.cookies.delete(GITHUB_USER_TOKEN_COOKIE)
  return response
}
