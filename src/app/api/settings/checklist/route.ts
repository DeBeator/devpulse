import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      dismissed?: boolean
    }
    const dismissed = body.dismissed !== false
    const dismissedAt = dismissed ? new Date().toISOString() : null

    const serviceClient = createServiceClient()
    const { error } = await serviceClient
      .from('profiles')
      .update({ checklist_dismissed_at: dismissedAt })
      .eq('id', user.id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ checklist_dismissed_at: dismissedAt })
  } catch (error) {
    console.error('Checklist preference error:', error)
    return NextResponse.json(
      { error: 'Failed to update checklist preference' },
      { status: 500 }
    )
  }
}
