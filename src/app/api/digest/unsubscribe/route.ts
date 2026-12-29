import { createServiceClient } from '@/lib/supabase/service'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token')
  if (!token) {
    return new NextResponse('Missing unsubscribe token.', { status: 400 })
  }

  try {
    const supabase = createServiceClient()
    const { data, error } = await supabase
      .from('profiles')
      .update({ weekly_digest_enabled: false })
      .eq('digest_unsubscribe_token', token)
      .select('id')
      .maybeSingle()

    if (error || !data) {
      return new NextResponse('Invalid or expired unsubscribe link.', { status: 404 })
    }

    return new NextResponse(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Unsubscribed — DevPulse</title></head><body style="font-family:system-ui,sans-serif;max-width:480px;margin:64px auto;padding:0 20px;color:#14202B;background:#FAFBFC;"><h1 style="font-size:20px;">Unsubscribed from weekly digest</h1><p style="font-size:14px;color:#52606D;">You will no longer receive weekly DevPulse email summaries. You can re-enable them any time in Settings.</p></body></html>`,
      {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }
    )
  } catch (err) {
    console.error('Unsubscribe failed:', err)
    return new NextResponse('Failed to process unsubscribe.', { status: 500 })
  }
}
