import { randomBytes } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import { guardRepositoryAccess } from '@/lib/github/require-repo-access'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const supabase = await createClient()

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: repo } = await supabase
      .from('repositories')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!repo) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    const { data: reports, error } = await supabase
      .from('client_reports')
      .select('id, token, title, expires_at, revoked_at, created_at')
      .eq('repository_id', id)
      .is('revoked_at', null)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ reports: reports ?? [] })
  } catch (error) {
    console.error('Failed to list client reports:', error)
    return NextResponse.json({ error: 'Failed to list reports' }, { status: 500 })
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const supabase = await createClient()

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: repo } = await supabase
      .from('repositories')
      .select('id, github_id, full_name, installation_id, access_verified_at, access_revoked')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!repo) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    // Force a live GitHub access re-check before issuing a shareable client report
    const denied = await guardRepositoryAccess(request, supabase, repo, { force: true })
    if (denied) return denied

    const body = (await request.json().catch(() => ({}))) as {
      expires_in_days?: number
      title?: string
    }
    let defaultDays = 14
    if (!body.expires_in_days) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('default_report_expiry_days')
        .eq('id', user.id)
        .maybeSingle()
      if (profile?.default_report_expiry_days) {
        defaultDays = profile.default_report_expiry_days
      }
    }
    const days = Math.min(
      90,
      Math.max(1, Number(body.expires_in_days) || defaultDays)
    )
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
    const token = randomBytes(32).toString('base64url')

    const { data: report, error } = await supabase
      .from('client_reports')
      .insert({
        repository_id: id,
        created_by: user.id,
        token,
        title: body.title?.slice(0, 120) || `${repo.full_name} maintenance report`,
        expires_at: expiresAt,
      })
      .select('id, token, title, expires_at, revoked_at, created_at')
      .single()

    if (error || !report) {
      return NextResponse.json(
        { error: error?.message ?? 'Failed to create report link' },
        { status: 500 }
      )
    }

    return NextResponse.json({ report }, { status: 201 })
  } catch (error) {
    console.error('Failed to create client report:', error)
    return NextResponse.json({ error: 'Failed to create report' }, { status: 500 })
  }
}
