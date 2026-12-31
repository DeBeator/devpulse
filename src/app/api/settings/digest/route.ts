import { randomBytes } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isEmailDigestEnabled } from '@/lib/email/digest-flag'
import { NextRequest, NextResponse } from 'next/server'

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('weekly_digest_enabled, email')
    .eq('id', user.id)
    .maybeSingle()

  return NextResponse.json({
    feature_enabled: isEmailDigestEnabled(),
    weekly_digest_enabled: Boolean(profile?.weekly_digest_enabled),
    email: profile?.email ?? user.email ?? '',
    email_configured: Boolean(process.env.RESEND_API_KEY),
  })
}

export async function PATCH(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = (await request.json()) as { enabled?: boolean }
  const enabled = Boolean(body.enabled)

  if (enabled && !isEmailDigestEnabled()) {
    return NextResponse.json(
      { error: 'Weekly email digest is not enabled yet.' },
      { status: 403 }
    )
  }

  const serviceClient = createServiceClient()
  const { data: existing } = await serviceClient
    .from('profiles')
    .select('digest_unsubscribe_token')
    .eq('id', user.id)
    .maybeSingle()

  const token =
    existing?.digest_unsubscribe_token || randomBytes(24).toString('base64url')

  const { error } = await serviceClient
    .from('profiles')
    .update({
      weekly_digest_enabled: enabled,
      digest_unsubscribe_token: token,
    })
    .eq('id', user.id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ weekly_digest_enabled: enabled })
}
