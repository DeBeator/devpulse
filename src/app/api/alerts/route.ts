import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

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

    const [alertsRes, reposRes] = await Promise.all([
      supabase
        .from('alerts')
        .select('id, repository_id, finding_id, severity, title, body, read_at, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(25),
      supabase
        .from('repositories')
        .select('id, full_name, access_revoked')
        .eq('user_id', user.id),
    ])

    if (alertsRes.error) {
      // Gracefully handle before migration 015 is applied
      if (alertsRes.error.code === '42P01') {
        return NextResponse.json({ alerts: [], unread_count: 0 })
      }
      return NextResponse.json(
        { error: alertsRes.error.message },
        { status: 500 }
      )
    }

    const activeRepoIds = new Set(
      (reposRes.data ?? [])
        .filter((r) => !r.access_revoked)
        .map((r) => r.id)
    )

    const alerts = (alertsRes.data ?? []).filter((a) =>
      activeRepoIds.has(a.repository_id)
    )
    const unreadCount = alerts.filter((a) => !a.read_at).length

    return NextResponse.json({
      alerts,
      unread_count: unreadCount,
    })
  } catch (error) {
    console.error('Failed to list alerts:', error)
    return NextResponse.json({ error: 'Failed to list alerts' }, { status: 500 })
  }
}
