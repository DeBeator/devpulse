import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { randomBytes } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import {
  filterSnapshotForActiveRepos,
  type MonthlyClientReportSnapshot,
} from '@/lib/reports/monthly-client-report'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; reportId: string }> }
) {
  try {
    const { id: clientId, reportId } = await params
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const serviceClient = createServiceClient()
    const [clientRes, reportRes] = await Promise.all([
      serviceClient
        .from('clients')
        .select('id, name')
        .eq('id', clientId)
        .eq('user_id', user.id)
        .maybeSingle(),
      serviceClient
        .from('monthly_client_reports')
        .select('id, status, period_month, maintainer_note, snapshot_json')
        .eq('id', reportId)
        .eq('client_id', clientId)
        .eq('user_id', user.id)
        .maybeSingle(),
    ])

    if (clientRes.error || reportRes.error) {
      return NextResponse.json(
        { error: (clientRes.error ?? reportRes.error)?.message },
        { status: 500 }
      )
    }

    if (!clientRes.data || !reportRes.data) {
      return NextResponse.json({ error: 'Report not found' }, { status: 404 })
    }

    if (reportRes.data.status !== 'draft') {
      return NextResponse.json(
        { error: 'Only draft reports can be approved' },
        { status: 400 }
      )
    }

    if (!reportRes.data.snapshot_json) {
      return NextResponse.json(
        { error: 'Draft has no saved preview snapshot. Save or refresh the draft before approving.' },
        { status: 400 }
      )
    }

    const body = (await request.json().catch(() => ({}))) as {
      expires_in_days?: number
      maintainer_note?: string
    }

    const { data: ownerProfile } = await serviceClient
      .from('profiles')
      .select('default_report_expiry_days, business_name, business_logo_data_url')
      .eq('id', user.id)
      .maybeSingle()

    const defaultDays = ownerProfile?.default_report_expiry_days ?? 30
    const days = Math.min(
      Math.max(Number(body.expires_in_days) || defaultDays, 1),
      90
    )
    const now = new Date()
    const expiresAt = new Date(
      now.getTime() + days * 24 * 60 * 60 * 1000
    ).toISOString()
    const approvedAt = now.toISOString()
    const token = randomBytes(32).toString('hex')
    const finalNote =
      typeof body.maintainer_note === 'string'
        ? body.maintainer_note.trim().slice(0, 2000)
        : reportRes.data.maintainer_note

    // Approve the EXACT previewed snapshot saved on the draft (never silently re-query new metrics),
    // while still verifying none of its repositories have been revoked.
    const savedSnapshot = reportRes.data.snapshot_json as MonthlyClientReportSnapshot
    const snapshotRepoIds = savedSnapshot.repositories.map((r) => r.repositoryId)

    let activeRepoIds = new Set<string>()
    if (snapshotRepoIds.length > 0) {
      const { data: activeRepos, error: activeReposErr } = await serviceClient
        .from('repositories')
        .select('id')
        .eq('user_id', user.id)
        .in('id', snapshotRepoIds)
        .eq('access_revoked', false)
        .not('installation_id', 'is', null)

      if (activeReposErr) {
        return NextResponse.json(
          { error: `Failed to verify repository access: ${activeReposErr.message}` },
          { status: 500 }
        )
      }

      activeRepoIds = new Set((activeRepos ?? []).map((r) => r.id))
    }

    const finalSnapshot = filterSnapshotForActiveRepos(
      {
        ...savedSnapshot,
        clientName: clientRes.data.name,
        maintainerNote: finalNote,
        expiresAt,
        branding:
          ownerProfile?.business_name || ownerProfile?.business_logo_data_url
            ? {
                businessName: ownerProfile?.business_name ?? null,
                businessLogoDataUrl: ownerProfile?.business_logo_data_url ?? null,
              }
            : savedSnapshot.branding,
      },
      activeRepoIds
    )

    const { data: approved, error } = await serviceClient
      .from('monthly_client_reports')
      .update({
        status: 'approved',
        maintainer_note: finalNote,
        snapshot_json: finalSnapshot,
        token,
        approved_at: approvedAt,
        expires_at: expiresAt,
        updated_at: approvedAt,
      })
      .eq('id', reportId)
      .eq('client_id', clientId)
      .eq('user_id', user.id)
      .select(
        'id, period_month, status, maintainer_note, snapshot_json, token, approved_at, expires_at, revoked_at, created_at, updated_at'
      )
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      report: approved,
      share_path: `/report/client/${token}`,
    })
  } catch (error) {
    console.error('Approve client report error:', error)
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to approve report',
      },
      { status: 500 }
    )
  }
}
